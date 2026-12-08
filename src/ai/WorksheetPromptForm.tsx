import { useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { worksheetPapers, worksheetProviders, type WorksheetPaper, type WorksheetProvider } from './activities/worksheetMaker';

type PromptOptions = { age: string; paper: WorksheetPaper; landscape: boolean; provider: WorksheetProvider };
type Draft = { prompt: string; url: string };

export function WorksheetPromptForm({ title, description, prepare, children }: {
  title: string;
  description?: string;
  prepare: (data: FormData, options: PromptOptions) => Draft;
  children: ReactNode;
}) {
  const id = useId();
  const [provider, setProvider] = useState<WorksheetProvider>('chatgpt');
  const [draft, setDraft] = useState<Draft>();
  const [copyStatus, setCopyStatus] = useState('');
  const promptField = useRef<HTMLTextAreaElement>(null);
  const formRevision = useRef(0);
  const { label: providerLabel, prefill: opensChat } = worksheetProviders[provider];

  function clearDraft() {
    formRevision.current++;
    setDraft(undefined);
    setCopyStatus('');
  }

  async function copyPrompt(prompt: string, selectOnFailure: boolean) {
    const revision = formRevision.current;
    try {
      await navigator.clipboard.writeText(prompt);
      if (revision === formRevision.current) setCopyStatus('Prompt copied. Paste it into your AI chat.');
    } catch {
      if (revision !== formRevision.current) return;
      if (selectOnFailure) {
        promptField.current?.focus();
        promptField.current?.select();
      }
      setCopyStatus('You can select and copy the prompt from the text box.');
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const prepared = prepare(data, {
      age: String(data.get('age')), paper: data.get('paper') as WorksheetPaper,
      landscape: data.get('orientation') === 'landscape', provider
    });
    formRevision.current++;
    setCopyStatus('');
    setDraft(prepared);
    if (opensChat) window.open(prepared.url, '_blank', 'noopener,noreferrer');
    else void copyPrompt(prepared.prompt, false);
  }

  return <section className="ai-card ai-worksheet-maker" aria-labelledby={`${id}-heading`}>
    <h2 id={`${id}-heading`}>{title}</h2>
    {description && <p className="ai-privacy">{description}</p>}
    <form onSubmit={submit} onChange={clearDraft}>
      <div className="ai-fields">
        <div>
          <label htmlFor={`${id}-age`}>Child’s age</label>
          <input id={`${id}-age`} name="age" type="number" min={1} max={16} step={1} placeholder="5" required />
        </div>
        {children}
        <div>
          <label htmlFor={`${id}-paper`}>Paper size</label>
          <select id={`${id}-paper`} name="paper" defaultValue="a4">
            {Object.entries(worksheetPapers).map(([value, { label }]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor={`${id}-orientation`}>Orientation</label>
          <select id={`${id}-orientation`} name="orientation" defaultValue="portrait">
            <option value="portrait">Portrait (vertical)</option>
            <option value="landscape">Landscape (horizontal)</option>
          </select>
        </div>
        <div className="ai-full">
          <label htmlFor={`${id}-provider`}>AI provider</label>
          <select id={`${id}-provider`} name="worksheetProvider" value={provider}
            onChange={(event) => setProvider(event.currentTarget.value as WorksheetProvider)}>
            {Object.entries(worksheetProviders).map(([value, { label }]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
        <button className="ai-primary ai-full" type="submit" aria-describedby={`${id}-handoff`}>
          {opensChat ? 'Continue to AI' : 'Prepare prompt'}
        </button>
      </div>
      <p id={`${id}-handoff`} className="ai-privacy">{opensChat
        ? `Opens ${providerLabel} in a new tab with your prompt ready to review and send.`
        : 'Prepare your prompt, then paste it into your AI chat.'}</p>
    </form>
    {draft && <details className="ai-worksheet-draft" open={!opensChat}>
      <summary>View or copy your prompt</summary>
      <div className="ai-fields">
        <textarea className="ai-full" ref={promptField} aria-label="Worksheet prompt" rows={6} readOnly value={draft.prompt} />
      </div>
      <div className="ai-worksheet-actions">
        <button className="ps-listen" type="button" onClick={() => void copyPrompt(draft.prompt, true)}>Copy prompt</button>
        {draft.url && <a className="ps-listen" href={draft.url} target="_blank" rel="noopener noreferrer">
          Open {providerLabel} in a new tab
        </a>}
      </div>
      <p className="ai-privacy" role="status">{copyStatus}</p>
    </details>}
  </section>;
}
