import { planningProviders } from './contracts/models.ts';
import { ActivityError, providerError, responseDiagnostic } from './errors.mjs';
import { geminiChat } from './gemini.mjs';
import { postModel } from './model-request.mjs';

const endpoints = {
  gemini: 'https://generativelanguage.googleapis.com/v1beta',
  anthropic: 'https://api.anthropic.com/v1',
  otari: 'https://api.otari.ai/api/v1',
  openrouter: 'https://openrouter.ai/api/v1',
  grok: 'https://api.x.ai/v1',
  mistral: 'https://api.mistral.ai/v1',
  groq: 'https://api.groq.com/openai/v1',
  deepseek: 'https://api.deepseek.com',
  together: 'https://api.together.xyz/v1',
  fireworks: 'https://api.fireworks.ai/inference/v1'
};

export function providerCredential(config, id, suppliedKey) {
  const provider = planningProviders.find((entry) => entry.id === id);
  if (!provider) throw new ActivityError(400, 'Choose a valid AI provider.');
  const configured = config.planning[id];
  const url = id === 'openai' ? config.providerUrl : configured?.url || endpoints[id];
  if (!url) {
    throw new ActivityError(503, 'Configure AI_COMPATIBLE_BASE_URL on the AI service to enable this gateway.');
  }
  const key = suppliedKey || (id === 'openai' ? config.apiKey : configured?.key);
  if (!key) throw new ActivityError(400, `Enter a ${provider.label} credential or configure its server default.`);
  return { ...provider, url, key, defaultModel: configured?.model || (id === 'openai' ? config.chatModel : provider.models[0]) };
}

export async function chat(provider, system, brief, signal, task, review) {
  if (provider.id === 'gemini') return geminiChat(provider, system, brief, signal, task, review);

  const request = await postModel(provider, `${provider.url}/chat/completions`, {
    model: provider.model,
    messages: [{ role: 'system', content: system }, { role: 'user', content: JSON.stringify(brief) }]
  }, {
    headers: { Authorization: `Bearer ${provider.key}` }, signal, task, review
  });
  const { response } = request;
  if (!response.ok) throw providerError(provider, response.status, 'worksheet text generation', await responseDiagnostic(response));
  const result = await request.json();
  const content = result?.choices?.[0]?.message?.content;
  const text = Array.isArray(content) ? content.filter((part) => ['text', 'output_text'].includes(part?.type) && typeof part.text === 'string')
    .map((part) => part.text).join('') : content;
  request.output(text);
  return text;
}

export function validatePlan(direction, provider) {
  const text = typeof direction === 'string' ? direction.trim() : '';
  if (/^UNSUITABLE[.!]?$/i.test(text)) {
    throw new ActivityError(422, 'Choose a different subject or instructions for a children’s worksheet.');
  }
  if (!text || text.length > 1500) {
    throw new ActivityError(502, `${provider.label} returned an invalid worksheet plan. Try again.`);
  }
  return text;
}
