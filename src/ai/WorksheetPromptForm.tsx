import { useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { worksheetPapers, worksheetProviders, type worksheetPrompts, type WorksheetPromptOptions, type WorksheetProvider } from './activities/worksheetMaker';

type Drafts = ReturnType<typeof worksheetPrompts>;

export function WorksheetPromptForm({ title, description, activityField, prepare, children }: {
  title: string;
  description?: string;
  activityField?: ReactNode;
  prepare: (data: FormData, options: WorksheetPromptOptions) => Drafts;
  children: ReactNode;
}) {
  const id = useId();
  const [provider, setProvider] = useState<WorksheetProvider>('chatgpt');
  const [submission, setSubmission] = useState<{ drafts: Drafts; format: keyof Drafts }>();
  const draft = submission?.drafts[submission.format];
  const [copyStatus, setCopyStatus] = useState('');
  const promptField = useRef<HTMLTextAreaElement>(null);
  const formRevision = useRef(0);
  const { label: providerLabel, prefill: opensChat } = worksheetProviders[provider];

  function clearDraft() {
    formRevision.current++;
    setSubmission(undefined);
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
    const format = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'full' ? 'full' : 'skill';
    // Keep the same sampled word bank when switching to the fallback.
    const drafts = submission?.drafts ?? prepare(data, {
      age: String(data.get('age')), paper: data.get('paper') as WorksheetPromptOptions['paper'],
      landscape: data.get('orientation') === 'landscape', provider
    });
    formRevision.current++;
    setCopyStatus('');
    setSubmission({ drafts, format });
    if (format === 'skill' && opensChat) window.open(drafts.skill.url, '_blank', 'noopener,noreferrer');
    else void copyPrompt(drafts[format].prompt, false);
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
        {activityField ? <div className="ai-full ai-worksheet-pair ai-age-activity">
          {ageField}
          {activityField}
        </div> : ageField}
        {children}
        <div className="ai-full ai-worksheet-pair">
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
        </div>
        <div className="ai-full">
          <label htmlFor={`${id}-provider`}>AI provider</label>
          <select id={`${id}-provider`} name="worksheetProvider" value={provider}
            onChange={(event) => setProvider(event.currentTarget.value as WorksheetProvider)}>
            {Object.entries(worksheetProviders).map(([value, { label }]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
        <button className="ai-primary" type="submit" value="skill" aria-describedby={`${id}-handoff`}>
          {opensChat ? 'Continue to AI' : 'Prepare prompt'}
        </button>
        <button className="ps-listen" type="submit" value="full" aria-describedby={`${id}-handoff`}>Copy full prompt</button>
      </div>
      <p id={`${id}-handoff`} className="ai-privacy">{opensChat
        ? `Opens ${providerLabel} with the worksheet skill link and your choices.`
        : 'Copies the worksheet skill link and your choices to paste into your AI chat.'} Use the full prompt if your chat can’t open the link.</p>
    </form>
    {draft && <details className="ai-worksheet-draft" open={!opensChat || submission?.format === 'full'}>
      <summary>{submission?.format === 'full' ? 'View or copy the full prompt' : 'View or copy your skill prompt'}</summary>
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
