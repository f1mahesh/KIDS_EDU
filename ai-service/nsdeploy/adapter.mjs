import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ActivityError, providerError } from '../errors.mjs';

export async function runWorksheetNetwork(config, network, provider, brief, relayManager, signal, review) {
  if (!config.nsdeployRuntime) {
    throw new ActivityError(503, 'nsDeploy is unavailable. Set AI_NSDEPLOY_RUNTIME on the AI service to enable it.');
  }

  let Engine;
  try {
    ({ Engine } = await import(pathToFileURL(resolve(config.nsdeployRuntime)).href));
    if (typeof Engine !== 'function') throw new Error();
  } catch {
    throw new ActivityError(503, 'The nsDeploy runtime could not load. Check AI_NSDEPLOY_RUNTIME.');
  }

  const { url, tools, task } = network;
  const relay = provider.id === 'gemini' || review
    ? relayManager.open(new URL(url).origin, provider, signal, review, tools, task) : null;
  try {
    const engine = new Engine({
      originUrl: url,
      routerOverride: relay?.url ?? provider.url,
      modelOverride: provider.model,
      byokKey: relay?.token ?? provider.key
    });
    return await engine.run(JSON.stringify(brief));
  } catch (error) {
    const relayError = relay?.error();
    if (relayError) throw relayError;
    const status = /\bHTTP (\d{3})\b/.exec(error?.message)?.[1];
    throw providerError(provider, Number(status), task === 'math' ? 'nsDeploy math worksheet generation' : 'nsDeploy worksheet planning', error?.message);
  } finally {
    relay?.close();
  }
}
