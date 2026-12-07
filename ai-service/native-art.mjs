import { ActivityError, providerError, responseDiagnostic } from './errors.mjs';
import { postModel, tokenUsage } from './model-request.mjs';
import { loadOtariImageRoutes } from './catalog.mjs';
import { isOtariCatalogId, modelIdPattern } from './contracts/models.ts';

function otariRequestId(response) {
  const id = response.headers.get('Otari-Request-ID') ?? '';
  return /^[a-z0-9_-]{6,80}$/i.test(id) ? id : undefined;
}

function otariProvider(response, failure = false) {
  const name = (failure ? response.headers.get('Otari-Error-Provider') : null) ?? response.headers.get('Otari-Provider') ?? '';
  return /^[a-z0-9][a-z0-9_-]{0,63}$/i.test(name) ? name : undefined;
}

class OtariImageRouteError extends ActivityError {
  constructor(status, message, upstream) {
    super(status, message);
    this.upstream = upstream;
  }
}

async function otariImageError(response, provider, prompt) {
  const result = await response.json().catch(() => null);
  const raw = [result?.detail, result?.detail?.message, result?.error?.message, result?.error]
    .find((value) => typeof value === 'string');
  const detail = raw?.replaceAll(provider.key, '[redacted]').replaceAll(prompt, '[worksheet prompt]')
    .replace(/https?:\/\/\S+/gi, '[redacted URL]')
    .replace(/\b(?:sk-|otari[_-])[\w-]{12,}/gi, '[redacted credential]')
    .replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g, ' ').trim().slice(0, 320);
  const requestId = otariRequestId(response);
  const reference = requestId ? ` Otari request ID ${requestId}.` : '';
  const unsupported = /(?:doesn['’]t|does not) support image generation/i.test(detail ?? '');
  const upstream = otariProvider(response, true);
  const route = upstream ? ` (upstream ${upstream})` : '';
  const hint = {
    401: 'Check the Otari API key.',
    402: 'Check the Otari workspace balance and budget.',
    403: 'Check that the Otari key has inference:run and access to this model.',
    404: 'Reload the Otari model catalog and choose the exact model ID.',
    421: 'The Otari key belongs to a different region. Set AI_OTARI_BASE_URL to the matching API base URL.',
    424: 'Check the upstream provider credentials and model configuration in Otari.',
    429: 'Wait for the Otari or upstream rate limit to reset.'
  }[response.status] ?? (unsupported
    ? 'The provider Otari routed this request to cannot generate images. Choose an image-capable Otari route or another model.'
    : 'Check the image route for this model in the Otari catalog.');
  const status = [400, 401, 402, 403, 404, 422, 429].includes(response.status) ? response.status : 502;
  const message = `Otari image generation failed for ${provider.model} (HTTP ${response.status})${route}. ${detail ? `${detail} ` : ''}${hint}${reference}`;
  if (unsupported && status === 400) return new OtariImageRouteError(status, message, upstream);
  return new ActivityError(status, message);
}

function embeddedImage(data) {
  if (typeof data !== 'string' || data.length > 12_000_000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) return null;
  const signature = Buffer.from(data.slice(0, 24), 'base64');
  if (signature.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return `data:image/png;base64,${data}`;
  if (signature[0] === 255 && signature[1] === 216 && signature[2] === 255) return `data:image/jpeg;base64,${data}`;
  if (signature.toString('ascii', 0, 4) === 'RIFF' && signature.toString('ascii', 8, 12) === 'WEBP') {
    return `data:image/webp;base64,${data}`;
  }
  return null;
}

function geminiImage(result, log) {
  const modelOutputs = Array.isArray(result?.steps) ? result.steps.filter((step) => step?.type === 'model_output') : [];
  const outputs = modelOutputs.flatMap((step) => Array.isArray(step.content) ? step.content : []);
  if (Array.isArray(result?.outputs)) outputs.push(...result.outputs);
  const candidates = outputs.filter((part) => part?.type === 'image');
  if (result?.output_image) candidates.push(result.output_image);
  const images = candidates.map((part) => part.data).filter((data) => typeof data === 'string' && data.length > 0);
  let image;
  for (const data of images.toReversed()) {
    image = embeddedImage(data);
    if (image) break;
  }
  const status = ['completed', 'failed', 'cancelled', 'incomplete', 'in_progress', 'requires_action'].find((value) => value === result?.status);
  const textParts = outputs.filter((part) => part?.type === 'text').length;
  log?.('gemini.output', {
    status, modelOutputSteps: modelOutputs.length, legacyOutputs: Array.isArray(result?.outputs) ? result.outputs.length : 0,
    textParts, imageParts: candidates.length, inlineImageChars: images.map((data) => data.length),
    imageFormat: image?.slice(5, image.indexOf(';')), usage: tokenUsage(result)
  });
  if (image) return image;
  if (images.some((data) => data.length > 12_000_000)) {
    throw new ActivityError(502, 'Gemini returned an image that exceeds the worksheet size limit. Choose a smaller image output.');
  }
  if (candidates.length) throw new ActivityError(502, 'Gemini returned an image without usable inline PNG, JPEG or WebP data.');
  if (status && status !== 'completed') throw new ActivityError(502, `Gemini ended with status ${status.replaceAll('_', ' ')} and returned no worksheet image.`);
  if (textParts) {
    throw new ActivityError(502, 'Gemini returned text only. Choose a Gemini image model, such as Nano Banana, or switch the worksheet output to Line art from text.');
  }
  throw new ActivityError(502, 'Gemini returned no worksheet image. Check the selected model’s image output support.');
}

async function generateOnRoute(provider, prompt, signal, review, log) {
  const { id, url, key, model, label } = provider;
  let endpoint = `${url}/images/generations`;
  let body = { model, prompt, n: 1, response_format: 'b64_json' };
  if (id === 'gemini') {
    endpoint = `${url.replace(/\/openai$/, '')}/interactions`;
    body = {
      model: model.replace(/^models\//, ''), input: [{ type: 'text', text: prompt }], store: false,
      response_format: { type: 'image', aspect_ratio: '2:3' }
    };
  } else if (id === 'openrouter') {
    endpoint = `${url}/images`;
    body = { model, prompt, response_format: 'b64_json' };
  } else if (id === 'grok') {
    body.aspect_ratio = '2:3';
  } else if (id === 'together') {
    body = { model, prompt, n: 1, width: 768, height: 1152, output_format: 'jpeg', disable_safety_checker: false };
  } else if (id === 'otari' && /(?:^|[/:])(?:gpt-image-|chatgpt-image-)/i.test(model)) {
    // Otari forwards image parameters upstream. GPT Image always returns b64_json.
    body = { model, prompt, n: 1, size: '1024x1536', output_format: 'png' };
  }
  const auth = id === 'gemini' ? { 'x-goog-api-key': key, 'Api-Revision': '2026-05-20' } : { Authorization: `Bearer ${key}` };
  const request = await postModel(provider, endpoint, body, { headers: auth, signal, task: 'image', review });
  const { response } = request;
  log?.('image.response', { httpStatus: response.status, ...(id === 'otari' && { upstream: otariProvider(response, !response.ok), requestId: otariRequestId(response) }) });
  if (!response.ok) {
    if (id === 'otari') throw await otariImageError(response, provider, prompt);
    throw providerError(provider, response.status, 'native image generation', await responseDiagnostic(response));
  }
  const result = await request.json().catch(() => {
    signal.throwIfAborted();
    throw new ActivityError(502, `${label} returned an unreadable image response.`);
  });
  const image = id === 'gemini' ? geminiImage(result, log) : embeddedImage(result?.data?.[0]?.b64_json);
  if (!image) throw new ActivityError(502, `${label} did not return an inline PNG, JPEG or WebP worksheet.`);
  const upstream = id === 'otari' ? otariProvider(response) : undefined;
  const routedModel = response.headers.get('Otari-Model');
  const selector = upstream && routedModel ? `${upstream}:${routedModel}` : id === 'otari' && model.includes(':') ? model : '';
  return {
    src: image,
    ...(modelIdPattern.test(selector) && { otariRoute: { model, selector, requestId: otariRequestId(response) } })
  };
}

export async function generateNative(provider, prompt, signal, review, log) {
  try {
    return await generateOnRoute(provider, prompt, signal, review, log);
  } catch (error) {
    if (!(error instanceof OtariImageRouteError) || !isOtariCatalogId(provider.model)) throw error;
    const routes = await loadOtariImageRoutes(provider, provider.model, signal);
    const candidate = routes.selectors.find((selector) => selector.split(':')[0] !== error.upstream);
    if (!candidate) throw error;
    if (!review) {
      throw new ActivityError(error.status, `${error.message} The Otari catalog lists ${candidate} as an image route.`);
    }
    review.notice(`${error.message} Review the new request to try ${candidate} with the same Otari key.`);
    return generateOnRoute({ ...provider, model: candidate }, prompt, signal, review, log);
  }
}
