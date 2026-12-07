import { imageModels, isOtariCatalogId, looksLikeImageModel, modelIdPattern } from './contracts/models.ts';
import { publishedModelRate } from './contracts/model-rates.ts';
import { ActivityError } from './errors.mjs';

const otherModel = /(^|[/:_.-])(embeddings?|embed|speech|tts|stt|whisper|audio|realtime|moderations?|rerank(er)?|video|transcrib(e|er|ers)|transcription|sora)([/:_.-]|$)/i;

function amount(value, scale = 1) {
  if (typeof value !== 'number' && !(typeof value === 'string' && value.trim())) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed * scale : undefined;
}

function modelPricing(provider, row, id, kind) {
  const published = publishedModelRate(provider, id);
  if (provider === 'otari' && ['dynamic', 'none'].includes(row.pricing_source)) return { tier: 'unknown' };
  const rates = row.pricing ?? {};
  let input;
  let output;
  let imageOutput;
  if (provider === 'openrouter') {
    input = amount(rates.prompt, 1_000_000);
    output = amount(rates.completion, 1_000_000);
    if (kind === 'image') {
      imageOutput = amount(rates.image_output, 1_000_000);
    }
  } else if (provider === 'grok') {
    // xAI reports cents per 100 million tokens.
    input = amount(row.prompt_text_token_price, 1 / 10_000);
    output = amount(row.completion_text_token_price, 1 / 10_000);
  } else if (provider === 'otari' && (!rates.unit || ['token', 'tokens'].includes(rates.unit))) {
    input = amount(rates.input_price_per_million ?? rates.rates?.text?.input);
    output = amount(rates.output_price_per_million ?? rates.rates?.text?.output);
  }
  const price = Object.fromEntries(Object.entries({ input, output, imageOutput }).filter(([, value]) => value !== undefined));
  if (Object.keys(price).length) {
    const billable = Object.values(price).some((value) => value > 0) || amount(rates.request) > 0;
    const free = provider === 'openrouter' && !billable &&
      (id.endsWith(':free') || (kind === 'text' && input === 0 && output === 0));
    return { tier: billable ? 'billable' : free ? 'free' : 'unknown', price };
  }
  if (provider === 'openrouter' && id.endsWith(':free')) return { tier: 'free' };
  return published ?? { tier: provider === 'openai' && imageModels.includes(id) ? 'billable' : 'unknown' };
}

async function catalogRequest(provider, path, signal) {
  const headers = provider.id === 'anthropic'
    ? { 'x-api-key': provider.key, 'anthropic-version': '2023-06-01' }
    : provider.id === 'gemini' ? { 'x-goog-api-key': provider.key } : { Authorization: `Bearer ${provider.key}` };
  const response = await fetch(`${provider.url}/${path}`, { headers, signal, redirect: 'error' });
  if (response.status === 421 && provider.id === 'otari') {
    throw new ActivityError(400, 'The Otari key belongs to a different region. Set AI_OTARI_BASE_URL to the matching API base URL.');
  }
  if (response.status === 401 || response.status === 403) {
    throw new ActivityError(403, `${provider.label} rejected the credential or denied access to its model catalog.`);
  }
  if (response.status === 429) throw new ActivityError(429, `${provider.label} is rate-limiting catalog requests. Try again later.`);
  if (!response.ok) throw new ActivityError(502, `${provider.label} could not load its model catalog.`);
  return response.json();
}

function entries(result) {
  const rows = Array.isArray(result) ? result : result?.data ?? result?.models;
  return Array.isArray(rows) ? rows : null;
}

export async function loadCatalog(provider, signal) {
  if (provider.id === 'openrouter') await catalogRequest(provider, 'key', signal);
  const path = provider.id === 'anthropic' ? 'models?limit=100' : 'models';
  const imagePath = { openrouter: 'images/models', grok: 'image-generation-models' }[provider.id];
  const [result, imageResult] = await Promise.all([
    catalogRequest(provider, path, signal),
    imagePath ? catalogRequest(provider, imagePath, signal).catch(() => null) : null
  ]);
  const rows = entries(result);
  if (!rows) throw new ActivityError(502, `${provider.label} returned an invalid model catalog.`);
  const byId = new Map();
  const add = (row, forceImage = false) => {
    const rawId = row?.id ?? row?.name;
    const id = provider.id === 'gemini' && typeof rawId === 'string' ? rawId.replace(/^models\//, '') : rawId;
    if (typeof id !== 'string' || !modelIdPattern.test(id)) return;
    const routes = provider.id === 'otari' && Array.isArray(row.endpoints) ? row.endpoints : [];
    const hasImageRoute = routes.some((route) => typeof route === 'string' && route.endsWith('/images/generations'));
    const hasTextRoute = routes.some((route) => typeof route === 'string' && route.endsWith('/chat/completions'));
    const output = [row.architecture?.output_modalities, row.output_modalities, row.modalities?.output]
      .find(Array.isArray) ?? [];
    const other = otherModel.test(id) || otherModel.test(row.kind ?? row.type ?? '') ||
      (output.length > 0 && !output.some((modality) => modality === 'text' || modality === 'image'));
    const image = forceImage || hasImageRoute || (!hasTextRoute && !other &&
      (looksLikeImageModel(id) || output.includes('image') || ['image', 'image_generation'].includes(row.type)));
    const text = !other && row.supports_chat !== false &&
      (!Array.isArray(row.supportedGenerationMethods) || row.supportedGenerationMethods.includes('generateContent'));
    const kind = image ? 'image' : text ? 'text' : 'other';
    const previous = byId.get(id);
    const pricing = modelPricing(provider.id, row, id, kind);
    byId.set(id, { id, kind, ...(pricing.tier === 'unknown' && previous?.price
      ? { tier: previous.tier, price: previous.price } : pricing) });
  };
  rows.forEach((row) => add(row));
  (entries(imageResult) ?? []).forEach((row) => add(row, true));
  const models = [...byId.values()].sort((left, right) =>
    Number(left.kind === 'other') - Number(right.kind === 'other') || left.id.localeCompare(right.id)).slice(0, 750);
  return { models, verified: provider.id !== 'compatible' };
}

export async function loadOpenRouterImagePrice(provider, model, signal) {
  const segments = typeof model === 'string' && modelIdPattern.test(model) ? model.split('/') : [];
  if (segments.length !== 2 || segments.some((segment) => !/^[a-z\d][a-z\d._:+-]*$/i.test(segment))) {
    throw new ActivityError(400, 'Choose an OpenRouter image model from the catalog.');
  }
  const result = await catalogRequest(provider, `images/models/${segments.map(encodeURIComponent).join('/')}/endpoints`, signal);
  const endpoints = result?.endpoints;
  const price = {};
  const dimensions = [
    ['input', 'input_text', 'token', 1_000_000],
    ['output', 'output_text', 'token', 1_000_000],
    ['imageOutput', 'output_image', 'token', 1_000_000],
    ['perImage', 'output_image', 'image', 1]
  ];
  if (Array.isArray(endpoints) && endpoints.length) {
    for (const [field, kind, unit, scale] of dimensions) {
      const prices = endpoints.map((endpoint) => {
        const matches = Array.isArray(endpoint?.pricing)
          ? endpoint.pricing.filter((rate) => rate?.billable === kind && rate.unit === unit) : [];
        return matches.length === 1 && !matches[0].conditions ? amount(matches[0].cost_usd, scale) : undefined;
      });
      if (prices[0] !== undefined && prices.every((value) => value === prices[0])) price[field] = prices[0];
    }
  }
  const billable = Object.values(price).some((value) => value > 0);
  return { id: model, kind: 'image', tier: billable ? 'billable' : model.endsWith(':free') ? 'free' : 'unknown',
    ...(Object.keys(price).length && { price }) };
}

export async function loadOtariImageRoutes(provider, model, signal) {
  const unknown = { availability: 'unknown', needsPinnedRoute: false, selectors: [] };
  if (typeof model !== 'string' || !isOtariCatalogId(model)) return unknown;
  const path = model.split('/').map(encodeURIComponent).join('/');
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(5000)]);
  let response;
  try {
    response = await fetch(`${provider.url}/catalog/models/${path}`, {
      headers: { Authorization: `Bearer ${provider.key}` }, signal: deadline, redirect: 'error'
    });
  } catch {
    signal.throwIfAborted();
    return unknown;
  }
  if (!response.ok) {
    await response.body?.cancel();
    return unknown;
  }
  const result = await response.json().catch(() => null);
  if (!Array.isArray(result?.offerings) || !result.offerings.length) return unknown;
  const offerings = result.offerings.map((offering) => {
    const routes = offering?.endpoints;
    // The DashScope adapter accepts image input through chat, but implements no Images API.
    if (offering?.provider_type === 'dashscope') return { available: false };
    if (!Array.isArray(routes) || !routes.length) return { available: undefined };
    return {
      available: routes.some((route) => route === '/images/generations'),
      selector: offering.selector
    };
  });
  const selectors = [...new Set(offerings.filter(({ available, selector }) =>
    available && typeof selector === 'string' && selector.includes(':') && modelIdPattern.test(selector))
    .map(({ selector }) => selector))];
  if (selectors.length) {
    return { availability: 'available', needsPinnedRoute: offerings.some(({ available }) => available !== true), selectors };
  }
  return offerings.every(({ available }) => available === false)
    ? { availability: 'unavailable', needsPinnedRoute: false, selectors } : unknown;
}
