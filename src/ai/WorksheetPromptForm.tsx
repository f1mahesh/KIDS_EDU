import { useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { worksheetPapers, worksheetProviders, type worksheetPrompts, type WorksheetPromptOptions, type WorksheetProvider } from './activities/worksheetMaker';

type Drafts = ReturnType<typeof worksheetPrompts>;

type PromptBuilder = {
  prepare: (data: FormData, options: WorksheetPromptOptions) => Drafts;
  prepareText?: never;
} | {
  prepare?: never;
  prepareText: (data: FormData, provider: WorksheetProvider) => Drafts;
};

export function WorksheetPromptForm({ title, description, activityField, audienceField, prepare, prepareText, children }: {
  title: string;
  description?: string;
  activityField?: ReactNode;
  audienceField?: ReactNode;
  children: ReactNode;
} & PromptBuilder) {
  const id = useId();
  const [provider, setProvider] = useState<WorksheetProvider>('chatgpt');
  const [customUrl, setCustomUrl] = useState('');
  const [drafts, setDrafts] = useState<Drafts>();
  const [copyStatus, setCopyStatus] = useState<'copied' | 'manual'>();
  const formRevision = useRef(0);
  const { label, url, prefill } = worksheetProviders[provider];
  const chatName = provider === 'other' ? 'AI chat' : label;
  const chatUrl = provider === 'other' ? customUrl.trim() : url;
  const openUrl = drafts?.skill.url || chatUrl;

  function clearDraft() {
    formRevision.current++;
    setDrafts(undefined);
    setCopyStatus(undefined);
  }

  async function copyPrompt(prompt: string) {
    const revision = formRevision.current;
    try {
      await navigator.clipboard.writeText(prompt);
      if (revision === formRevision.current) setCopyStatus('copied');
    } catch {
      if (revision === formRevision.current) setCopyStatus('manual');
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    // Reuse the sampled word bank if the same worksheet is opened again.
    const prompts = drafts ?? (prepareText ? prepareText(data, provider) : prepare(data, {
      age: String(data.get('age') ?? ''), paper: data.get('paper') as WorksheetPromptOptions['paper'],
      landscape: data.get('orientation') === 'landscape', provider
    }));
    formRevision.current++;
    setCopyStatus(undefined);
    setDrafts(prompts);
    // Start both actions during the click, before opening the tab consumes user activation.
    void copyPrompt(prompts.skill.prompt);
    const destination = prompts.skill.url || chatUrl;
    if (destination) window.open(destination, '_blank', 'noopener,noreferrer');
  }

  const ageField = <div>
    <label htmlFor={`${id}-age`}>Child’s age</label>
    <input id={`${id}-age`} name="age" type="number" min={1} max={16} step={1} placeholder="5" required />
  </div>;

  return <section className="ai-card ai-worksheet-maker" aria-labelledby={`${id}-heading`}>
    <h2 id={`${id}-heading`}>{title}</h2>
    {description && <p className="ai-privacy">{description}</p>}
    <form onSubmit={submit} onChange={clearDraft}>
      <div className="ai-fields">
        {activityField ? <div className={`ai-full ai-worksheet-pair${audienceField ? '' : ' ai-age-activity'}`}>
          {audienceField ?? ageField}
          {activityField}
        </div> : audienceField ?? ageField}
        {children}
        {prepare && <div className="ai-full ai-worksheet-pair">
          <div>
            <label htmlFor={`${id}-paper`}>Paper size</label>
            <select id={`${id}-paper`} name="paper" defaultValue="a4">
              {Object.entries(worksheetPapers).map(([value, { label }]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor={`${id}-orientation`}>Orientation</label>
            <select id={`${id}-orientation`} name="orientation" defaultValue="portrait">
              <option value="portrait">Portrait</option>
              <option value="landscape">Landscape</option>
            </select>
          </div>
        </div>}
        <div className="ai-full">
          <label htmlFor={`${id}-provider`}>AI provider</label>
          <select id={`${id}-provider`} name="worksheetProvider" value={provider}
            onChange={(event) => setProvider(event.currentTarget.value as WorksheetProvider)}>
            {Object.entries(worksheetProviders).map(([value, { label }]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
        {provider === 'other' && <div className="ai-full">
          <label htmlFor={`${id}-chat-url`}>AI chat URL (optional)</label>
          <input id={`${id}-chat-url`} type="url" pattern="https?://.+" value={customUrl}
            onChange={(event) => setCustomUrl(event.target.value)} placeholder="https://…" />
        </div>}
        <button className="ai-primary ai-full" type="submit" aria-describedby={`${id}-handoff`}>
          {chatUrl ? `Copy prompt & open ${chatName}` : 'Copy prompt'}
        </button>
      </div>
      <p id={`${id}-handoff`} className="ai-privacy">{prefill
        ? 'The prompt opens in a new tab and is copied in case you need to paste it.'
        : chatUrl ? 'Paste the copied prompt into the chat that opens.' : 'Paste the copied prompt into your AI chat.'}</p>
    </form>
    <p className="ai-privacy ai-copy-status" role="status">{copyStatus === 'copied' && 'Prompt copied.'}
      {copyStatus === 'manual' && 'Automatic copy was unavailable. Select and copy the prompt below.'}</p>
    {drafts && <>
      {openUrl && <p className="ai-privacy">Chat didn’t open? <a className="ai-chat-link" href={openUrl}
        target="_blank" rel="noopener noreferrer">Open {chatName} in a new tab</a>.</p>}
      <details className="ai-worksheet-draft" open={copyStatus === 'manual'}>
        <summary>View prompt</summary>
        <div className="ai-fields">
          <textarea className="ai-full" aria-label="Worksheet prompt" rows={6} readOnly value={drafts.skill.prompt}
            onFocus={(event) => event.currentTarget.select()} />
        </div>
      </details>
    </>}
  </section>;
}
