import { ActivityError, providerError, responseDiagnostic } from './errors.mjs';
import { postModel, tokenUsage } from './model-request.mjs';

export async function geminiContent(provider, request, signal, task, review) {
  const url = provider.url.replace(/\/openai$/, '');
  const name = provider.model.replace(/^models\//, '');
  const model = encodeURIComponent(name);
  if (/^gemma-/i.test(name) && request.systemInstruction) {
    const { systemInstruction, contents, ...options } = request;
    const [first, ...remaining] = contents;
    const parts = [...systemInstruction.parts, ...first.parts];
    request = { ...options, contents: [{ ...first, parts }, ...remaining] };
  }
  const modelRequest = await postModel(provider, `${url}/models/${model}:generateContent`, request, {
    headers: { 'x-goog-api-key': provider.key }, signal, task, review
  });
  const { response } = modelRequest;
  provider.log?.('gemini.text_response', { task, httpStatus: response.status });
  if (!response.ok) throw providerError(provider, response.status, 'worksheet text generation', await responseDiagnostic(response));

  const result = await modelRequest.json();
  const candidate = result?.candidates?.[0];
  const parts = Array.isArray(candidate?.content?.parts) ? candidate.content.parts : [];
  const text = geminiText(parts);
  const reason = ['STOP', 'MAX_TOKENS', 'SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'SPII', 'RECITATION', 'MALFORMED_FUNCTION_CALL', 'OTHER']
    .find((option) => option === candidate?.finishReason);
  provider.log?.('gemini.text_output', { task, finishReason: reason, visibleTextChars: text.length,
    thoughtParts: parts.filter((part) => part?.thought === true).length, usage: tokenUsage(result) });
  if (['drawing', 'review', 'math', 'math-draft'].includes(task)) modelRequest.output(text);
  if (result?.promptFeedback?.blockReason || ['SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'SPII'].includes(candidate?.finishReason)) {
    throw new ActivityError(422, `${provider.label} blocked the worksheet request. Try a different subject.`);
  }
  if (candidate?.finishReason === 'MAX_TOKENS') {
    throw new ActivityError(422, `${provider.model} reached its output limit. Try a simpler worksheet or a model with a larger output limit.`);
  }
  if (candidate?.finishReason === 'MALFORMED_FUNCTION_CALL') {
    throw providerError(provider, undefined, 'worksheet planning', 'function call');
  }
  if (!parts.length) {
    throw new ActivityError(502, `${provider.label} returned no worksheet text or function call for ${provider.model}.`);
  }
  return parts;
}

export function geminiText(parts) {
  return parts.filter((part) => !part?.thought && typeof part?.text === 'string').map((part) => part.text).join('');
}

export async function geminiChat(provider, system, brief, signal, task, review) {
  const request = {
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: 'user', parts: [{ text: JSON.stringify(brief) }] }]
  };
  const text = geminiText(await geminiContent(provider, request, signal, task, review));
  if (!text.trim()) throw new ActivityError(502, `${provider.label} returned no visible text for the worksheet. Try a different model.`);
  return text;
}
