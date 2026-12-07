import type { Worksheet } from '../../ai-service/contracts/colouring';
import type { MathProblem } from '../../ai-service/contracts/math';
import { isNeighborPuzzle, type NeighborAttempt } from '../../ai-service/contracts/number-neighbors';
import type { CatalogModel, ModelCatalog, OtariImageRoutes } from '../../ai-service/contracts/models';
import type { RequestReviewEvent } from '../../ai-service/contracts/request-review';

async function postAi(path: string, body: object, apiKey: string, signal: AbortSignal) {
  const base = (import.meta.env.VITE_AI_API_URL ?? '').replace(/\/+$/, '');
  const headers = new Headers({ 'Content-Type': 'application/json' });
  if (apiKey.trim()) headers.set('Authorization', `Bearer ${apiKey.trim()}`);
  try {
    return await fetch(`${base}/api/colouring/${path}`, {
      method: 'POST',
      headers,
      signal,
      redirect: 'error',
      body: JSON.stringify(body)
    });
  } catch {
    throw new Error('Cannot reach the AI service. Check your connection and try again.');
  }
}

async function readAiJson(response: Response) {
  const payload = response.headers.get('Content-Type')?.includes('application/json') ? await response.json() : null;
  if (!response.ok || !payload) {
    throw new Error(payload?.error || 'The AI service is unavailable. Check that the AI server is running.');
  }
  return payload;
}

async function aiRequest(path: string, body: object, apiKey: string, signal: AbortSignal) {
  return readAiJson(await postAi(path, body, apiKey, signal));
}

function worksheets(images: Worksheet[]) {
  const valid = (image: Worksheet) => (image?.type === 'full' || image?.type === 'half') &&
    typeof image.src === 'string' && /^data:image\/(png|jpeg|webp|svg\+xml);base64,/.test(image.src);
  if (!Array.isArray(images) || !images.length || !images.every(valid)) {
    throw new Error('The AI service returned an invalid worksheet.');
  }
  return images;
}

async function reviewActivity(body: object, apiKey: string, signal: AbortSignal, onEvent: (event: RequestReviewEvent) => void) {
  const response = await postAi('review', body, apiKey, signal);
  if (!response.ok) await readAiJson(response);
  if (!response.body || !response.headers.get('Content-Type')?.includes('application/x-ndjson')) {
    throw new Error('Request review is unavailable. Make sure the updated AI service is running.');
  }
  const decoder = new TextDecoder();
  const reader = response.body.getReader();
  let pending = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      const lines = (pending + decoder.decode(value, { stream: true })).split('\n');
      pending = lines.pop() ?? '';
      for (const line of lines) {
        if (!line) continue;
        const event = JSON.parse(line) as RequestReviewEvent;
        if (event.type === 'error') throw new Error(event.error);
        if (event.type === 'result' || event.type === 'math-result') return event;
        onEvent(event);
      }
    }
    throw new Error('The AI service ended the review before the worksheets were ready.');
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

export async function reviewWorksheets(values: Record<string, string>, apiKey: string, signal: AbortSignal,
  onEvent: (event: RequestReviewEvent) => void): Promise<Worksheet[]> {
  const result = await reviewActivity({ ...values, age: Number(values.age), count: Number(values.count) }, apiKey, signal, onEvent);
  return worksheets(result.type === 'result' ? result.images : []);
}

export async function reviewMathWorksheet(values: Record<string, string>, apiKey: string, signal: AbortSignal,
  onEvent: (event: RequestReviewEvent) => void): Promise<MathProblem[]> {
  const { provider, model, engine, topic, problemCount, max } = values;
  const result = await reviewActivity({ activity: 'math', provider, model, engine, topic, count: Number(problemCount), max: Number(max) }, apiKey, signal, onEvent);
  if (result.type !== 'math-result' || !Array.isArray(result.questions) || !result.questions.length) {
    throw new Error('The AI service returned an invalid math worksheet.');
  }
  return result.questions;
}

export async function approveRequest(session: string, step: number, signal: AbortSignal) {
  await aiRequest('approve', { session, step }, '', signal);
}

export async function verifyCatalog(provider: string, apiKey: string, signal: AbortSignal): Promise<ModelCatalog> {
  const payload = await aiRequest('models', { provider }, apiKey, signal);
  if (typeof payload.verified !== 'boolean' || !Array.isArray(payload.models)) {
    throw new Error('The AI service returned an invalid model catalog.');
  }
  return payload;
}

export async function lookupImagePrice(model: string, apiKey: string, signal: AbortSignal): Promise<CatalogModel> {
  return aiRequest('models', { provider: 'openrouter', model }, apiKey, signal);
}

export async function lookupOtariImageRoutes(model: string, apiKey: string, signal: AbortSignal): Promise<OtariImageRoutes> {
  return aiRequest('models', { provider: 'otari', model }, apiKey, signal);
}

export async function chooseNeighborPuzzle(settings: { provider: string; model: string }, attempts: NeighborAttempt[],
  apiKey: string, signal: AbortSignal) {
  const { provider, model } = settings;
  const payload = await aiRequest('number-neighbors', { provider, model, attempts }, apiKey, signal);
  if (!isNeighborPuzzle(payload.puzzle)) throw new Error('The tutor did not return a valid puzzle.');
  return payload.puzzle;
}
