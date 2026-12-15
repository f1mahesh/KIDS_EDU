import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { Worksheet } from '../../ai-service/contracts/colouring';
import type { MathProblem } from '../../ai-service/contracts/math';
import type { RequestReviewEvent } from '../../ai-service/contracts/request-review';
import { DynamicForm } from './DynamicForm';
import { InventorLab } from './InventorLab';
import { colouringFields } from './activities/colouring';
import { mathFields } from './activities/math';
import { approveRequest, reviewMathWorksheet, reviewWorksheets } from './client';
import { MathWorksheet } from './MathWorksheet';
import { ModelSettings } from './ModelSettings';
import { NumberNeighbors } from './NumberNeighbors';
import { RequestReview, type ReviewState } from './RequestReview';
import { WorksheetMaker } from './WorksheetMaker';
import { StoryStudio } from './StoryStudio';
import { readAiSettings } from './sessionSettings';
import './studio.css';

const tabs = [
  { id: 'image', label: 'Image generation' },
  { id: 'math', label: 'Math worksheet' },
  { id: 'neighbors', label: 'Number Neighbors' }
] as const;
type StudioTab = typeof tabs[number]['id'];

const embeddedTabs = [
  { id: 'embedded', label: 'Kids’ Worksheet Maker' },
  { id: 'inventor', label: 'STEM Inventor Lab' },
  { id: 'stories', label: 'Story Studio' }
] as const;
type EmbeddedTab = typeof embeddedTabs[number]['id'];

function navigateTabs<T extends string>(event: KeyboardEvent<HTMLDivElement>, options: readonly { id: T }[],
  selected: T, select: (id: T) => void) {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
  event.preventDefault();
  const current = options.findIndex(({ id }) => id === selected);
  const index = event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1
    : (current + (event.key === 'ArrowRight' ? 1 : -1) + options.length) % options.length;
  const next = options[index].id;
  select(next);
  event.currentTarget.querySelector<HTMLButtonElement>(`#ai-${next}-tab`)?.focus();
}

export function AiStudio() {
  const [service, setService] = useState<'byok' | 'embedded'>('embedded');
  const [embeddedTab, setEmbeddedTab] = useState<EmbeddedTab>('embedded');
  const [tab, setTab] = useState<StudioTab>('image');
  const [runTab, setRunTab] = useState<StudioTab>('image');
  const [images, setImages] = useState<Worksheet[]>([]);
  const [questions, setQuestions] = useState<MathProblem[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [imageStatus, setImageStatus] = useState<Record<number, 'ready' | 'failed'>>({});
  const [batch, setBatch] = useState(0);
  const [review, setReview] = useState<ReviewState>();
  const [approving, setApproving] = useState<number | null>(null);
  const pending = useRef<AbortController>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const settingsForm = useRef<HTMLFormElement>(null);
  const settingsPanel = useRef<HTMLDetailsElement>(null);

  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  useEffect(() => () => pending.current?.abort(), []);
  const readyImages = Object.values(imageStatus).filter((status) => status === 'ready').length;
  const isMath = tab === 'math';
  const visibleReview = tab === runTab ? review : undefined;
  const visibleError = tab === runTab ? error : '';

  async function generate(values: Record<string, string>) {
    if (pending.current) return;
    setRunTab(tab);
    if (!isMath && !values.objects.trim()) {
      setError('Enter at least one thing to include in the picture.');
      return;
    }
    const settings = readAiSettings(settingsForm.current, isMath);
    const modelControl = settingsForm.current?.querySelector<HTMLInputElement>('[name="customModelId"]');
    const validation = isMath ? (settings.values.model || !modelControl?.value ? modelControl : null) : settingsForm.current;
    if (validation && !validation.checkValidity()) {
      if (settingsPanel.current) settingsPanel.current.open = true;
      validation.reportValidity();
      return;
    }
    const controller = new AbortController();
    pending.current = controller;
    setError('');
    setBusy(true);
    setReview(undefined);
    setApproving(null);
    try {
      Object.assign(values, settings.values);
      const { apiKey } = settings;
      const onEvent = (event: RequestReviewEvent) => {
        if (controller.signal.aborted) return;
        if (event.type === 'template') setReview({ session: event.session, templates: event.templates, steps: [], notices: [] });
        if (event.type === 'request') {
          setReview((previous) => previous && { ...previous, steps: [...previous.steps, { ...event.request, state: 'waiting' }] });
        }
        if (event.type === 'usage') {
          setReview((previous) => previous && { ...previous, steps: previous.steps.map((step) =>
            step.step === event.step ? { ...step, state: 'finished', usage: event.usage } : step) });
        }
        if (event.type === 'output') {
          setReview((previous) => previous && { ...previous, steps: previous.steps.map((step) =>
            step.step === event.step ? { ...step, output: { text: event.text, truncated: event.truncated } } : step) });
        }
        if (event.type === 'notice') {
          setReview((previous) => previous && { ...previous, notices: [...previous.notices, event.message] });
        }
      };
      if (isMath) {
        const result = await reviewMathWorksheet(values, apiKey, controller.signal, onEvent);
        if (!controller.signal.aborted) setQuestions(result);
        return;
      }
      const worksheets = await reviewWorksheets(values, apiKey, controller.signal, onEvent);
      if (controller.signal.aborted) return;
      setImageStatus({});
      setBatch((number) => number + 1);
      setImages(worksheets);
      if (import.meta.env.DEV) console.info('[PlaySpark AI] Worksheets received', { count: worksheets.length });
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'Could not generate the worksheet.');
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        if (!controller.signal.aborted) setBusy(false);
      }
    }
  }

  async function approve(step: number) {
    const controller = pending.current;
    if (!review || !controller || approving !== null) return;
    setApproving(step);
    setError('');
    try {
      await approveRequest(review.session, step, controller.signal);
      if (controller.signal.aborted) return;
      setReview((previous) => previous && { ...previous, steps: previous.steps.map((request) =>
        request.step === step && request.state === 'waiting' ? { ...request, state: 'sent' } : request) });
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'Could not approve the request.');
    } finally {
      if (!controller.signal.aborted || pending.current === controller) setApproving(null);
    }
  }

  function cancel() {
    pending.current?.abort();
    pending.current = null;
    setBusy(false);
    setApproving(null);
  }

  return <section className="ai-studio" aria-labelledby="ai-heading">
    <div className="ai-intro">
      <h1 id="ai-heading" className="ps-room-title" ref={heading} tabIndex={-1}>Ask AI</h1>
      <fieldset className="ai-service-picker">
        <legend>Which AI service would you like to use?</legend>
        <label>
          <input type="radio" name="ai-service" value="byok" checked={service === 'byok'} onChange={() => setService('byok')} />
          BYOK
        </label>
        <label>
          <input type="radio" name="ai-service" value="embedded" checked={service === 'embedded'} onChange={() => setService('embedded')} />
          Embedded AI
        </label>
      </fieldset>
    </div>
    {service === 'embedded' && <div>
      <div className="ai-tabs" role="tablist" aria-label="Embedded AI activities"
        onKeyDown={(event) => navigateTabs(event, embeddedTabs, embeddedTab, setEmbeddedTab)}>
        {embeddedTabs.map(({ id, label }) => <button key={id} id={`ai-${id}-tab`} className="ai-tab" type="button" role="tab"
          aria-selected={id === embeddedTab} aria-controls={`ai-${id}-panel`} tabIndex={id === embeddedTab ? 0 : -1}
          onClick={() => setEmbeddedTab(id)}>{label}</button>)}
      </div>
      <div id="ai-embedded-panel" role="tabpanel" aria-labelledby="ai-embedded-tab" hidden={embeddedTab !== 'embedded'}>
        {/* <iframe src="https://kids-worksheet-maker-sahu.vivaciousmatch.chatgpt.site"
          title="Kids’ Worksheet Maker" style={{ width: '100%', height: '60rem', border: 0 }} /> */}
        <WorksheetMaker />
      </div>
      <div id="ai-inventor-panel" role="tabpanel" aria-labelledby="ai-inventor-tab" hidden={embeddedTab !== 'inventor'}>
        <InventorLab />
      </div>
      <div id="ai-stories-panel" role="tabpanel" aria-labelledby="ai-stories-tab" hidden={embeddedTab !== 'stories'}>
        <StoryStudio />
      </div>
    </div>}
    <div className="ai-byok" hidden={service !== 'byok'}>
      <div className="ai-intro">
        <details className="ai-card ai-shared-settings" ref={settingsPanel}>
          <summary>Shared AI settings · Bring your own key</summary>
          <p className="ai-privacy">One key for all BYOK activities. It stays in this browser tab until you close it or clear the key.</p>
          <form ref={settingsForm} onSubmit={(event) => event.preventDefault()}>
            <fieldset className="ai-fields" disabled={busy} aria-label="Shared AI settings">
              <ModelSettings lastOtariRoute={[...images].reverse().find((image) => image.otariRoute)?.otariRoute} />
            </fieldset>
          </form>
        </details>
        <div className="ai-tabs" role="tablist" aria-label="BYOK activities"
          onKeyDown={(event) => { if (!busy) navigateTabs(event, tabs, tab, setTab); }}>
          {tabs.map(({ id, label }) => <button key={id} id={`ai-${id}-tab`} className="ai-tab" type="button" role="tab"
            aria-selected={id === tab} aria-controls={`ai-${id}-panel`} tabIndex={id === tab ? 0 : -1}
            disabled={busy && id !== tab} onClick={() => setTab(id)}>{label}</button>)}
        </div>
      </div>
      <div id="ai-neighbors-panel" role="tabpanel" aria-labelledby="ai-neighbors-tab" tabIndex={0} hidden={tab !== 'neighbors'}>
        <NumberNeighbors settingsForm={settingsForm} />
      </div>
      {tabs.filter(({ id }) => id !== 'neighbors' && id !== tab).map(({ id }) =>
        <div key={id} id={`ai-${id}-panel`} role="tabpanel" aria-labelledby={`ai-${id}-tab`} hidden />)}
      {tab !== 'neighbors' && <div id={`ai-${tab}-panel`} role="tabpanel" aria-labelledby={`ai-${tab}-tab`} tabIndex={0}>
        <p className="ai-image-intro">{isMath ? 'Try a text model with a sample set of printable arithmetic problems.'
          : 'Make a printable colouring page or an unfinished picture for your child to complete.'}</p>
        <div className="ai-card">
          <h2>{isMath ? 'Sample math worksheet' : 'Colouring & drawing'}</h2>
          <DynamicForm key={tab} fields={isMath ? mathFields : colouringFields} busy={busy}
            submitLabel={isMath ? 'Review math worksheet request' : 'Review worksheet requests'} onSubmit={generate} />
          {!isMath && <p className="ai-privacy">Use subjects and drawing ideas. Keep names and other personal details out of the form.</p>}
          <div className="ai-progress">
            <span role="status">{busy ? 'Review the next request, or wait for the approved request to finish.'
              : isMath ? questions.length > 0 && 'Math worksheet ready.' : readyImages > 0 && `${readyImages} pictures ready.`}</span>
            {busy && <button className="ps-listen" type="button" onClick={cancel}>Cancel</button>}
          </div>
          {!visibleReview && visibleError && <p className="ai-error" role="alert">{visibleError}</p>}
        </div>

        {visibleReview && <RequestReview review={visibleReview} busy={busy} approving={approving} onApprove={approve} />}
        {visibleReview && visibleError && <p className="ai-error" role="alert">{visibleError}</p>}

        {isMath && questions.length > 0 && <MathWorksheet questions={questions} />}
        {!isMath && images.length > 0 && <section className="ai-results" aria-labelledby="ai-results-heading">
          <div className="ai-results-bar">
            <h2 id="ai-results-heading">Your worksheets</h2>
            <button type="button" className="ps-listen" disabled={readyImages !== images.length} onClick={() => window.print()}>Print A4</button>
          </div>
          <div className="ai-images" key={batch}>
            {images.map((image, index) => {
              const label = image.type === 'full' ? 'Colour the picture' : 'Complete the drawing';
              const format = image.src.startsWith('data:image/svg') ? 'svg' : image.src.split(/[\/;]/, 2)[1];
              return <figure className="ai-sheet" key={index}>
                {imageStatus[index] === 'failed'
                  ? <p className="ai-error" role="alert">The browser could not display worksheet {index + 1}.</p>
                  : <img src={image.src} alt={`${label}, worksheet ${index + 1}`} width="1024" height="1536"
                    onLoad={() => setImageStatus((previous) => ({ ...previous, [index]: 'ready' }))}
                    onError={() => {
                      console.warn('[PlaySpark AI] Worksheet display failed', { worksheet: index + 1, format });
                      setImageStatus((previous) => ({ ...previous, [index]: 'failed' }));
                    }} />}
                <figcaption>
                  <span>{label}</span>
                  <a className="ps-listen" href={image.src} download={`playspark-${image.type}-${index + 1}.${format}`}>Save {format.toUpperCase()}</a>
                  {image.otariRoute && <small className="ai-route-note">
                    Otari route · {image.otariRoute.selector}
                    {image.otariRoute.requestId && <> · Request ID {image.otariRoute.requestId}</>}
                  </small>}
                </figcaption>
              </figure>;
            })}
          </div>
        </section>}
      </div>}
    </div>
  </section>;
}
