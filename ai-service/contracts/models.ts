export const planningProviders = [
  { id: 'openai', label: 'OpenAI', models: ['gpt-5-mini', 'gpt-5.4-mini', 'gpt-5.4'] },
  { id: 'gemini', label: 'Google Gemini', models: ['gemini-4-hydrogen', 'gemini-4-neon', 'gemini-4-carbon'] },
  { id: 'anthropic', label: 'Anthropic Claude', models: ['claude-sonnet-5-5', 'claude-opus-5-5'] },
  { id: 'otari', label: 'Mozilla.ai Otari', models: ['openai/gpt-5-mini', 'openai/gpt-4o'] },
  { id: 'openrouter', label: 'OpenRouter', models: ['openai/gpt-5-mini', 'openai/gpt-5.4-mini'] },
  { id: 'grok', label: 'xAI Grok', models: ['grok-4.7'] },
  { id: 'mistral', label: 'Mistral AI', models: ['mistral-small-latest', 'mistral-large-latest'] },
  { id: 'groq', label: 'Groq', models: ['openai/gpt-oss-20b', 'openai/gpt-oss-120b'] },
  { id: 'deepseek', label: 'DeepSeek', models: ['deepseek-flash', 'deepseek-v4-pro'] },
  { id: 'together', label: 'Together AI', models: ['Qwen/Qwen3.5-9B'] },
  { id: 'fireworks', label: 'Fireworks AI', models: ['accounts/fireworks/models/gpt-oss-120b'] },
  { id: 'compatible', label: 'Custom OpenAI-compatible gateway', models: [] }
] as const;

export const imageModels = ['gpt-image-2.6-flare', 'gpt-image-2.6-sunburst', 'gpt-image-2.5-flare', 'gpt-image-2.5-sunburst', 'gpt-image-2'] as const;
export const modelIdPattern = /^[A-Za-z0-9][\w.\/:@+\-]{0,159}$/;

export type PlanningProviderId = typeof planningProviders[number]['id'];
export type ModelTier = 'free' | 'billable' | 'unknown';
export type ModelKind = 'text' | 'image' | 'other';
export type ModelPrice = { input?: number; output?: number; imageOutput?: number; perImage?: number };
export type CatalogModel = { id: string; tier: ModelTier; kind: ModelKind; price?: ModelPrice };
export type ModelCatalog = { models: CatalogModel[]; verified: boolean };
export type OtariImageRoutes = { availability: 'available' | 'unavailable' | 'unknown'; needsPinnedRoute: boolean; selectors: string[] };

export function isOtariCatalogId(model: string) {
  return modelIdPattern.test(model) && model.includes('/') &&
    model.split('/').every((segment) => /^[a-z0-9][a-z0-9._@+-]*$/i.test(segment));
}

export const nativeImageModels: Partial<Record<PlanningProviderId, readonly string[]>> = {
  openai: imageModels,
  gemini: ['gemini-nano-banana-2.1', 'gemini-3.1-flash-image'],
  grok: ['grok-imagine-image-2.0'],
  otari: [],
  openrouter: [],
  together: ['black-forest-labs/FLUX.1-schnell'],
  compatible: []
};

export function looksLikeImageModel(model: string) {
  return /(^|[/:_.-])(image|imagen\d*|imagine|nano-banana|flux|seedream|recraft|ideogram|dall-e)([/:_.-]|$)/i.test(model);
}
