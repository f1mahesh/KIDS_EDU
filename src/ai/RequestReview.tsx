import type { ModelRequest, ModelTask, TokenUsage } from '../../ai-service/contracts/request-review';

export type ReviewStep = ModelRequest & {
  state: 'waiting' | 'sent' | 'finished';
  usage?: TokenUsage | null;
  output?: { text: string; truncated: boolean };
};
export type ReviewState = { session: string; templates: { title: string; prompt: string }[]; steps: ReviewStep[]; notices: string[] };

const tasks: Record<ModelTask, string> = {
  planning: 'Worksheet planning', drawing: 'Line art generation', image: 'Image generation',
  review: 'Worksheet safety review', moderation: 'Content moderation', math: 'Math worksheet generation', 'math-draft': 'Math worksheet draft'
};
const activeTasks: Record<ModelTask, string> = {
  planning: 'Planning the worksheet…', drawing: 'Drawing the worksheet…', image: 'Generating the picture…',
  review: 'Checking the worksheet…', moderation: 'Checking content…', math: 'Generating math problems…', 'math-draft': 'Drafting math problems…'
};
const format = new Intl.NumberFormat();

function summarize(counts: TokenUsage[]) {
  return (['input', 'output', 'total'] as const).flatMap((field) => {
    const values = counts.flatMap((count) => count[field] ?? []);
    return values.length ? [`${format.format(values.reduce((sum, value) => sum + value, 0))} ${field}`] : [];
  }).join(' · ');
}

function RequestBody({ request }: { request: ModelRequest }) {
  const display = JSON.stringify(request.body, (_key, value: unknown) => {
    if (typeof value === 'string' && /^data:image\/(png|jpeg|webp);base64,/.test(value)) {
      return '[Image attachment. Full value is in the JSON download.]';
    }
    return value;
  }, 2);
  const saveJson = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(request.body, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `worksheet-request-${request.step}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return <>
    <pre className="ai-request-json">{display}</pre>
    <button type="button" className="ps-listen" onClick={saveJson}>Save request JSON</button>
  </>;
}

export function RequestReview({ review, busy, approving, onApprove }: {
  review: ReviewState;
  busy: boolean;
  approving: number | null;
  onApprove: (step: number) => void;
}) {
  const current = busy ? review.steps.find(({ state }) => state === 'waiting') : undefined;
  const lastStep = review.steps.at(-1);
  const progressLabel = busy && !current && lastStep
    ? lastStep.state === 'sent' ? activeTasks[lastStep.task] : 'Preparing your worksheets…'
    : undefined;
  const finished = review.steps.filter(({ state }) => state === 'finished');
  const totals = finished.flatMap(({ usage }) => usage ?? []);
  const generation = finished.filter(({ task }) => ['drawing', 'image', 'math', 'math-draft'].includes(task));
  const generationTotals = generation.flatMap(({ usage }) => usage ?? []);
  const generationLabel = review.steps.some(({ task }) => task === 'math') ? 'Math worksheet generation' : 'Picture generation';
  return <section className="ai-card ai-request-review" aria-labelledby="ai-review-heading">
    <h2 id="ai-review-heading">Request review</h2>
    <p>Each AI request waits for your approval. Previewed JSON contains the request body without authentication headers.</p>
    {review.notices.map((message, index) => <p key={index} className="ai-error" role="status">{message}</p>)}
    {review.templates.map(({ title, prompt }) => <details key={title} open={!review.steps.length || current?.step === 1}>
      <summary>Filled template · {title}</summary>
      <pre className="ai-request-json">{prompt}</pre>
    </details>)}
    {review.steps.map((step) => {
      const pending = current?.step === step.step;
      return <details key={step.step} open={pending}>
        <summary>{step.step}. {tasks[step.task]} · {step.model}{pending ? ' · Awaiting approval' : ''}</summary>
        <p className="ai-request-url">{step.provider} · POST {step.url}</p>
        <RequestBody request={step} />
        {step.state === 'finished' && <p>Tokens · {step.usage ? summarize([step.usage]) : 'Provider did not report token usage.'}</p>}
      </details>;
    })}
    {progressLabel && <div className="ai-generation-progress">
      <span role="status">{progressLabel}</span>
      <progress aria-label={progressLabel} />
    </div>}
    {finished.length > 0 && <div className="ai-token-summary">
      <h3>Reported token usage</h3>
      <p>{generationLabel} · {summarize(generationTotals) || (generation.length ? 'Unavailable' : busy ? 'Pending' : 'No generation request completed.')}</p>
      <p>All worksheet requests · {summarize(totals) || 'Unavailable'}</p>
      {finished.some(({ usage }) => usage?.total === undefined) && <p>Some requests did not report a total. The figures include the counts available.</p>}
    </div>}
    {current && <div className="ai-next-request">
      <p role="status">Waiting for approval · {tasks[current.task]}</p>
      <button type="button" className="ai-primary ai-approve" disabled={approving !== null}
        onClick={() => onApprove(current.step)}>{approving === current.step ? 'Sending…' : 'Approve and send this request'}</button>
    </div>}
    {finished.filter((step) => step.output).map((step) => <details key={`output-${step.step}`}>
      <summary>Model response · {tasks[step.task]}</summary>
      <pre className="ai-request-json">{step.output?.text}</pre>
      {step.output?.truncated && <p>The response preview reached its display limit.</p>}
    </details>)}
  </section>;
}
