import type { ModelPrice, ModelTier } from './models.ts';

// Standard published USD rates, used only when the provider catalog omits pricing.
const published: Record<string, Record<string, { tier: ModelTier; price: ModelPrice }>> = {
  openai: {
    'gpt-5-mini': { tier: 'billable', price: { input: .25, output: 2 } },
    'gpt-5.4-mini': { tier: 'billable', price: { input: .75, output: 4.5 } },
    'gpt-5.4': { tier: 'billable', price: { input: 2.5, output: 15 } },
    'gpt-image-2.5-flare': { tier: 'billable', price: { input: 5, imageOutput: 30 } },
    'gpt-image-2.5-sunburst': { tier: 'billable', price: { input: 5, imageOutput: 30 } },
    'gpt-image-2.6-flare': { tier: 'billable', price: { input: 5, imageOutput: 30 } },
    'gpt-image-2.6-sunburst': { tier: 'billable', price: { input: 5, imageOutput: 30 } }
  },
  anthropic: {
    'claude-sonnet-5-5': { tier: 'billable', price: { input: 2, output: 10 } },
    'claude-opus-5-5': { tier: 'billable', price: { input: 4, output: 20 } }
  },
  openrouter: {
    'bytedance-seed/seedream-4.5': { tier: 'billable', price: { perImage: .04 } },
    'openai/gpt-image-2.6-flare': { tier: 'billable', price: { input: 5, imageOutput: 30 } }
  },
  gemini: {
    'gemini-4-hydrogen': { tier: 'free', price: { input: 1.5, output: 7.5 } },
    'gemini-4-neon': { tier: 'billable', price: { input: 3, output: 15 } },
    'gemini-4-carbon': { tier: 'billable', price: { input: 4, output: 20 } },
    'gemini-nano-banana-2.1': { tier: 'billable', price: { input: 1.5, output: 7.5, imageOutput: 30 } },
    'gemini-3.1-flash-image': { tier: 'billable', price: { input: .5, output: 3, imageOutput: 60 } }
  }
};

export function publishedModelRate(provider: string, model: string) {
  const rates = Object.hasOwn(published, provider) ? published[provider] : undefined;
  return rates && Object.hasOwn(rates, model) ? rates[model] : undefined;
}
