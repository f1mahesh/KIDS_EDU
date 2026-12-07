import { useEffect, useId, useRef, useState } from 'react';
import { aiEngines, type OtariImageRoute } from '../../ai-service/contracts/colouring';
import { isOtariCatalogId, looksLikeImageModel, modelIdPattern, nativeImageModels, planningProviders, type CatalogModel, type ModelCatalog, type ModelKind, type OtariImageRoutes } from '../../ai-service/contracts/models';
import { publishedModelRate } from '../../ai-service/contracts/model-rates';
import { lookupImagePrice, lookupOtariImageRoutes, verifyCatalog } from './client';
import { clearProviderSettings, useSessionSetting } from './sessionSettings';

const tiers = [
  { id: 'free', label: 'Free tier available' },
  { id: 'billable', label: 'Billable' },
  { id: 'unknown', label: 'Pricing unavailable' }
] as const;
const customModel = '__custom__';
const modelKinds = { all: 'All', text: 'Text', image: 'Image', other: 'Other' };
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 6 });

function priceLabel(model: CatalogModel) {
  const { input, output, imageOutput, perImage } = model.price ?? {};
  const parts = [
    input === undefined ? '' : `${usd.format(input)} in`,
    output === undefined ? '' : `${usd.format(output)} out`,
    imageOutput === undefined ? '' : `${usd.format(imageOutput)} image out`
  ].filter(Boolean);
  const tokens = parts.length ? `${parts.join(' / ')} per 1M tokens` : '';
  const flat = perImage === undefined ? '' : `${usd.format(perImage)} per image`;
  const price = [tokens, flat].filter(Boolean).join(' · ');
  return price && model.tier === 'free' && [input, output, imageOutput, perImage].some((value) => (value ?? 0) > 0)
    ? `${price} on paid tier` : price;
}

function ProviderModels({ provider, engine, lastOtariRoute }: {
  provider: typeof planningProviders[number];
  engine: string;
  lastOtariRoute?: OtariImageRoute;
}) {
  const id = useId();
  const [key, setKey] = useSessionSetting('key', '');
  const [selected, setSelected] = useSessionSetting('model', '');
  const [selectedKind, setSelectedKind] = useSessionSetting('modelKind', '');
  const [filter, setFilter] = useState<ModelKind | 'all'>('all');
  const [manualModel, setManualModel] = useSessionSetting('manualModel', '');
  const [manualOutput, setManualOutput] = useSessionSetting('output', 'auto');
  const [catalog, setCatalog] = useState<ModelCatalog>();
  const [imagePrices, setImagePrices] = useState(new Map<string, CatalogModel>());
  const [checkedRoutes, setCheckedRoutes] = useState<{ model: string; routes: OtariImageRoutes }>();
  const [routeChoice, setRouteChoice] = useState<{ model: string; selector: string }>();
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef<AbortController>(null);
  const checkedKey = useRef<string | null>(null);
  const nativeSuggestions = nativeImageModels[provider.id];
  const suggestions: CatalogModel[] = [
    ...provider.models.map((model) => ({ id: model, kind: 'text' as const, tier: 'unknown' as const, ...publishedModelRate(provider.id, model) })),
    ...(nativeSuggestions ?? []).map((model) => ({ id: model, kind: 'image' as const, tier: 'unknown' as const, ...publishedModelRate(provider.id, model) }))
  ];
  const models = (catalog?.models ?? suggestions).map((model) => imagePrices.get(model.id) ?? model);
  const chosen = models.find((model) => model.id === selected);
  const shown = filter === 'all' ? models : models.filter(({ kind }) => kind === filter);
  const canGenerate = (model: CatalogModel) => model.kind === 'text' || (model.kind === 'image' && nativeSuggestions !== undefined);
  const selectedModel = selected === customModel ? manualModel.trim() : selected;
  const kind = chosen?.kind ?? selectedKind;
  const output = selected === customModel ? manualOutput : kind === 'text' || kind === 'image' ? kind : 'auto';
  const otariImageModel = provider.id === 'otari' && isOtariCatalogId(selectedModel) &&
    (output === 'image' || (output === 'auto' && looksLikeImageModel(selectedModel))) ? selectedModel : '';
  const routes = checkedRoutes?.model === otariImageModel ? checkedRoutes?.routes : undefined;
  const lastWorkingSelector = lastOtariRoute?.model === otariImageModel ? lastOtariRoute.selector : '';
  const selectors = [...new Set([lastWorkingSelector, ...(routes?.selectors ?? [])].filter(Boolean))];
  const needsPinnedRoute = routes?.needsPinnedRoute || routes?.availability === 'unavailable';
  const pinnedRoute = routeChoice?.model === otariImageModel && selectors.includes(routeChoice.selector)
    ? routeChoice.selector : '';

  useEffect(() => () => pending.current?.abort(), []);

  const requiresImagePrice = provider.id === 'openrouter' && chosen?.kind === 'image' && !imagePrices.has(selected) && !chosen.price;
  useEffect(() => {
    if (!requiresImagePrice) return;
    const controller = new AbortController();
    void lookupImagePrice(selected, key, controller.signal).then((result) => {
      if (!controller.signal.aborted) setImagePrices((previous) => new Map(previous).set(selected, result));
    }).catch(() => {});
    return () => controller.abort();
  }, [requiresImagePrice, selected, key]);

  useEffect(() => {
    if (!otariImageModel) return;
    const controller = new AbortController();
    // Wait for a manually entered ID to settle before checking the catalog.
    const timer = setTimeout(() => {
      void lookupOtariImageRoutes(otariImageModel, key, controller.signal).then((result) => {
        if (!controller.signal.aborted) setCheckedRoutes({ model: otariImageModel, routes: result });
      }).catch(() => {});
    }, 300);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [otariImageModel, key]);

  function changeKey(value: string) {
    pending.current?.abort();
    pending.current = null;
    checkedKey.current = null;
    setKey(value);
    setCatalog(undefined);
    setImagePrices(new Map());
    setCheckedRoutes(undefined);
    setRouteChoice(undefined);
    setError('');
    setChecking(false);
  }

  async function verify() {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    checkedKey.current = key.trim();
    setChecking(true);
    setError('');
    try {
      const result = await verifyCatalog(provider.id, key, controller.signal);
      if (!controller.signal.aborted) {
        setCatalog(result);
      }
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'Could not verify the key.');
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        setChecking(false);
      }
    }
  }

  return <div className="ai-provider-settings">
    <div>
      <label htmlFor={`${id}-key`}>{provider.label} API key</label>
      <input id={`${id}-key`} name="apiKey" type="password" autoComplete="off" spellCheck={false} value={key}
        onChange={(event) => changeKey(event.target.value)} maxLength={512}
        onBlur={() => { if (key.trim() && key.trim() !== checkedKey.current) void verify(); }}
        onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); void verify(); } }} />
      <button type="button" className="ps-listen ai-verify" onClick={verify} disabled={checking}>
        {checking ? 'Checking…' : 'Verify key & load models'}
      </button>
      {key && <button type="button" className="ps-listen ai-verify" onClick={() => changeKey('')}>Clear key</button>}
      {catalog && <p role="status">
        {catalog.verified ? 'Credential accepted by the catalog.' : 'Catalog loaded. This gateway may allow public catalog access.'}
        {' '}{catalog.models.length} models listed. Account access and quota may vary.
      </p>}
      {error && <p className="ai-error" role="alert">{error}</p>}
    </div>
    <div>
      <label htmlFor={`${id}-model`}>Model</label>
      <div className="ai-model-filters" role="group" aria-label="Filter models by type" aria-controls={`${id}-model`}>
        {(Object.keys(modelKinds) as (keyof typeof modelKinds)[]).map((kind) =>
          <button key={kind} type="button" aria-pressed={filter === kind} onClick={() => setFilter(kind)}>
            {modelKinds[kind]}
          </button>
        )}
      </div>
      <select id={`${id}-model`} value={selected} onChange={(event) => {
        const model = event.target.value;
        setSelected(model);
        setSelectedKind(models.find(({ id }) => id === model)?.kind ?? '');
      }}>
        <option value="">Studio default</option>
        {selected && selected !== customModel && !chosen && <option value={selected}>{selected} (not listed)</option>}
        {chosen && filter !== 'all' && chosen.kind !== filter &&
          <option value={selected}>{selected} (current selection)</option>}
        {tiers.map(({ id: tier, label }) => {
          const group = shown.filter((model) => model.tier === tier);
          return group.length > 0 && <optgroup key={tier} label={label}>
            {group.map((model) => <option key={model.id} value={model.id} disabled={!canGenerate(model)}>
              {[model.id, modelKinds[model.kind], priceLabel(model)].filter(Boolean).join(' · ')}
            </option>)}
          </optgroup>;
        })}
        <option value={customModel}>Enter a model ID</option>
      </select>
      {filter !== 'all' && <p role="status">{shown.length === 0
        ? `No ${modelKinds[filter].toLowerCase()} models listed.${catalog ? '' : ' Verify the key to load the provider catalog.'}`
        : filter === 'other' ? 'Other models are listed for reference. Choose a text or image model to generate a worksheet.'
          : filter === 'image' && !nativeSuggestions ? 'This provider’s image models are listed for reference.'
          : `${shown.length} ${modelKinds[filter].toLowerCase()} ${shown.length === 1 ? 'model' : 'models'} listed.`}</p>}
      <input type="hidden" name="model" value={selectedModel} />
      <input type="hidden" name="otariRoute" value={pinnedRoute} />
      <input type="hidden" name="output" value={pinnedRoute ? 'image' : output} />
      {selected === customModel && <>
        <label htmlFor={`${id}-manual`}>Model ID</label>
        <input id={`${id}-manual`} name="customModelId" value={manualModel} onChange={(event) => setManualModel(event.target.value)}
          required maxLength={160} pattern={modelIdPattern.source} />
        {nativeSuggestions && <>
          <label htmlFor={`${id}-output`}>Worksheet output</label>
          <select id={`${id}-output`} value={manualOutput} onChange={(event) => setManualOutput(event.target.value)}>
            <option value="auto">Detect from model ID</option>
            <option value="text">Line art from text</option>
            <option value="image">Native image</option>
          </select>
        </>}
      </>}
      {routes?.availability === 'unavailable' && !selectors.length && <p role="status">
        Your Otari catalog lists no image-capable route for this model. Choose another model.
      </p>}
      {selectors.length > 0 && <>
        <label htmlFor={`${id}-otari-route`}>Otari image route</label>
        <select id={`${id}-otari-route`} value={pinnedRoute} required={needsPinnedRoute}
          onChange={(event) => setRouteChoice({ model: otariImageModel, selector: event.target.value })}>
          <option value="" disabled={needsPinnedRoute}>
            {needsPinnedRoute ? 'Choose an image-capable route' : 'Let Otari choose'}
          </option>
          {selectors.map((selector) => <option value={selector} key={selector}>
            {selector}{selector === lastWorkingSelector ? ' (last successful route)' : ''}
          </option>)}
        </select>
      </>}
      <p>{pinnedRoute ? 'Check the Otari catalog for this route’s pricing.' : chosen
        ? priceLabel(chosen) || 'Token rates unavailable.' : 'Prices are in USD. Some image models charge per image.'}</p>
      <p>{output === 'image' || looksLikeImageModel(selectedModel) || (!selected && provider.id === 'openai')
        ? 'Math activities use the provider’s default text model with this selection.'
        : selected ? 'Math activities and colouring line art use this text model.' : 'Activities use the provider’s configured defaults.'}
        {engine === 'nsdeploy' && ' For worksheets, nsDeploy needs a text model with function calling.'}
      </p>
    </div>
  </div>;
}

export function ModelSettings({ lastOtariRoute }: { lastOtariRoute?: OtariImageRoute }) {
  const [engine, setEngine] = useSessionSetting('engine', 'direct');
  const [providerId, setProvider] = useSessionSetting('provider', 'openai');
  const id = useId();
  const provider = planningProviders.find((entry) => entry.id === providerId) ?? planningProviders[0];

  return <div className="ai-full">
    <div className="ai-engine-settings">
      <div>
        <label htmlFor={`${id}-engine`}>Generation engine</label>
        <select id={`${id}-engine`} name="engine" value={engine} onChange={(event) => setEngine(event.target.value)}>
          {aiEngines.map(({ value, label }) => <option key={value} value={value}>{value === 'direct' ? 'Direct API' : label}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor={`${id}-provider`}>AI provider</label>
        <select id={`${id}-provider`} name="provider" value={providerId}
          onChange={(event) => { clearProviderSettings(); setProvider(event.target.value); }}>
          {planningProviders.map(({ id: value, label }) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>
    </div>
    <div className="ai-key">
      <ProviderModels key={providerId} provider={provider} engine={engine} lastOtariRoute={lastOtariRoute} />
      <p>Catalog checks send no generation requests. Generation may incur charges. Worksheets can use the provider’s configured default when the key is blank.</p>
    </div>
  </div>;
}
