import { useId, type FormEvent, type ReactNode } from 'react';
export type FormField =
  | { name: string; label: string; type: 'number'; initial: string; min: number; max: number }
  | { name: string; label: string; type: 'select'; initial: string; options: readonly { value: string; label: string }[] }
  | { name: string; label: string; type: 'text' | 'textarea'; initial: string; maxLength: number; placeholder: string; required?: boolean };

export function DynamicForm({ fields, busy, submitLabel, onSubmit, children }: {
  fields: readonly FormField[];
  busy: boolean;
  submitLabel: string;
  onSubmit: (values: Record<string, string>, formData: FormData) => void;
  children?: ReactNode;
}) {
  const id = useId();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    onSubmit(Object.fromEntries(fields.map(({ name }) => [name, String(data.get(name) ?? '')])), data);
  }

  return <form onSubmit={submit} aria-busy={busy}>
    <fieldset className="ai-fields" disabled={busy} aria-label="Activity setup">
      {fields.map((field) => {
        const input = { id: `${id}-${field.name}`, name: field.name, defaultValue: field.initial };
        return <div className={field.type === 'text' || field.type === 'textarea' ? 'ai-full' : ''} key={field.name}>
          <label htmlFor={input.id}>{field.label}</label>
          {field.type === 'select' ? (
            <select {...input}>{field.options.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}</select>
          ) : field.type === 'number' ? (
            <input {...input} type="number" min={field.min} max={field.max} step={1} required />
          ) : field.type === 'textarea' ? (
            <textarea {...input} rows={3} maxLength={field.maxLength} placeholder={field.placeholder} required={field.required} />
          ) : (
            <input {...input} type="text" maxLength={field.maxLength} placeholder={field.placeholder} required={field.required} />
          )}
        </div>;
      })}
      {children}
      <button className="ai-primary ai-full" type="submit">{submitLabel}</button>
    </fieldset>
  </form>;
}
