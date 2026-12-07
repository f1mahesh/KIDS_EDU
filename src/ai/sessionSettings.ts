import { useState } from 'react';
import { looksLikeImageModel } from '../../ai-service/contracts/models';

const prefix = 'playspark.ai.';

export function useSessionSetting(name: string, initial: string) {
  const [value, setValue] = useState(() => {
    try { return sessionStorage.getItem(prefix + name) ?? initial; }
    catch { return initial; }
  });
  function update(next: string) {
    setValue(next);
    try {
      if (next === initial) sessionStorage.removeItem(prefix + name);
      else sessionStorage.setItem(prefix + name, next);
    } catch { /* Keep the setting in memory when storage is unavailable. */ }
  }
  return [value, update] as const;
}

export function clearProviderSettings() {
  for (const name of ['key', 'model', 'modelKind', 'manualModel', 'output']) {
    try { sessionStorage.removeItem(prefix + name); }
    catch { /* Provider controls will remount with their initial settings. */ }
  }
}

export function readAiSettings(form: HTMLFormElement | null, textOnly = false) {
  const data = form && new FormData(form);
  const get = (name: string) => String(data?.get(name) ?? '');
  const model = get('model');
  const output = get('output');
  return {
    apiKey: get('apiKey').trim(),
    values: {
      provider: get('provider'),
      engine: get('engine'),
      model: textOnly && (output === 'image' || looksLikeImageModel(model)) ? '' : model,
      output: textOnly ? 'text' : output,
      otariRoute: textOnly ? '' : get('otariRoute')
    }
  };
}
