import { ActivityError } from './errors.mjs';
import { postModel } from './model-request.mjs';

const png = /^iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/;

export function openAiClient(config, key, signal, review) {
  async function post(path, body, task) {
    const request = await postModel({ label: 'OpenAI' }, `${config.providerUrl}/${path}`, body, {
      headers: { Authorization: `Bearer ${key}` }, signal, task, review
    });
    const { response } = request;
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new ActivityError(403, 'OpenAI declined the API key or model access. Check the key and project permissions.');
      }
      if (response.status === 429) {
        throw new ActivityError(429, 'OpenAI reported a usage limit. Check your API credits or try again later.');
      }
      throw new ActivityError(502, 'OpenAI could not complete the request. Check the configured models or try again.');
    }
    return request.json();
  }

  return {
    async moderate(input) {
      const result = await post('moderations', { model: config.moderationModel, input }, 'moderation');
      const flagged = result?.results?.[0]?.flagged;
      if (typeof flagged !== 'boolean') throw new ActivityError(502, 'OpenAI could not check the activity for suitability.');
      return flagged;
    },
    async generate(prompt, count) {
      const result = await post('images/generations', {
        model: config.imageModel,
        prompt,
        n: count,
        size: '1024x1536',
        quality: 'medium',
        background: 'opaque',
        moderation: 'auto',
        output_format: 'png'
      }, 'image');
      if (!Array.isArray(result?.data) || result.data.length !== count || result.data.some((item) =>
        typeof item?.b64_json !== 'string' || item.b64_json.length > 12_000_000 || !png.test(item.b64_json))) {
        throw new ActivityError(502, 'OpenAI returned an incomplete or invalid set of pictures.');
      }
      return result.data.map(({ b64_json }) => `data:image/png;base64,${b64_json}`);
    }
  };
}
