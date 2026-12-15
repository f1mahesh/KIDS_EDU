import { useId, useState } from 'react';
import { WorksheetPromptForm } from './WorksheetPromptForm';
import { audiences, prepareStoryWorksheet, writingFields, writingForms, writingGenres, writingSkills,
  type Audience, type WritingForm } from './activities/storyStudio';

export function StoryStudio() {
  const id = useId();
  const [audience, setAudience] = useState<Audience>('young');
  const [form, setForm] = useState<WritingForm>('story');
  const [templateIndex, setTemplateIndex] = useState(0);
  const [lengthUnit, setLengthUnit] = useState('');
  const templates = writingForms[form].templates;
  const template = templates[templateIndex];

  return <WorksheetPromptForm title="Choose a writing template"
    description="Use the starting idea as it is, or add your own details before opening your AI chat."
    audienceField={<div>
      <label htmlFor={`${id}-audience`}>Who’s reading?</label>
      <select id={`${id}-audience`} value={audience} onChange={(event) => setAudience(event.target.value as Audience)}>
        {Object.entries(audiences).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
    </div>}
    activityField={<div>
      <label htmlFor={`${id}-form`}>Writing format</label>
      <select id={`${id}-form`} value={form} onChange={(event) => {
        setForm(event.target.value as WritingForm);
        setTemplateIndex(0);
      }}>
        {Object.entries(writingForms).map(([key, { label }]) => <option key={key} value={key}>{label}</option>)}
      </select>
    </div>}
    prepareText={(data, provider) => prepareStoryWorksheet(provider, data, form, templateIndex, audience)}>
    <div className="ai-full">
      <label htmlFor={`${id}-template`}>Template</label>
      <select id={`${id}-template`} value={templateIndex} onChange={(event) => setTemplateIndex(Number(event.target.value))}>
        {templates.map(({ title }, index) => <option key={title} value={index}>{title}</option>)}
      </select>
      <div className="ai-story-seed" aria-live="polite">
        <p>{template.seed}</p>
        <small>{template.pattern}</small>
      </div>
    </div>
    <div className="ai-full">
      <label htmlFor={`${id}-idea`}>Your own starting idea (optional)</label>
      <textarea id={`${id}-idea`} name="idea" rows={2} maxLength={400} placeholder="What would you like the piece to be about?" />
    </div>
    <div>
      <label htmlFor={`${id}-genre`}>Genre</label>
      <select key={audience} id={`${id}-genre`} name="genre" defaultValue="">
        <option value="">Let the AI choose</option>
        {writingGenres(audience).map((genre) => <option key={genre}>{genre}</option>)}
      </select>
    </div>
    <div>
      <label htmlFor={`${id}-length`}>Length target</label>
      <select id={`${id}-length`} value={lengthUnit} onChange={(event) => setLengthUnit(event.target.value)}>
        <option value="">Let the AI choose</option>
        <option value="words">Word count</option>
        <option value="minutes">Read-aloud time</option>
      </select>
    </div>
    {lengthUnit && <div>
      <label htmlFor={`${id}-quantity`}>{lengthUnit === 'words' ? 'Target word count' : 'Read-aloud time in minutes'}</label>
      <input key={lengthUnit} id={`${id}-quantity`} name={lengthUnit} type="number" required
        min={lengthUnit === 'words' ? 1 : 0.5} step={lengthUnit === 'words' ? 1 : 0.5}
        placeholder={lengthUnit === 'words' ? '300' : '3'} />
    </div>}
    <details className="ai-full ai-story-details">
      <summary>More writing options</summary>
      <div className="ai-fields">
        {writingFields(form).map((field) => <div key={field.name}>
          <label htmlFor={`${id}-${field.name}`}>{field.label}</label>
          {'choices' in field ? <select id={`${id}-${field.name}`} name={field.name} defaultValue="">
            <option value="">{field.name === 'exercise' ? 'Just the finished piece' : 'Let the AI choose'}</option>
            {field.choices.map((choice) => <option key={choice}>{choice}</option>)}
          </select> : <input id={`${id}-${field.name}`} name={field.name} maxLength={150} placeholder={field.example} />}
        </div>)}
      </div>
    </details>
    <fieldset className="ai-full ai-writing-skills">
      <legend>Writing skills to include in the prompt (optional)</legend>
      {writingSkills.map((skill) => <div key={skill.id} className="ai-writing-skill">
        <input id={`${id}-${skill.id}`} type="checkbox" name="writingSkill" value={skill.id}
          aria-describedby={`${id}-${skill.id}-hint`} />
        <div>
          <label htmlFor={`${id}-${skill.id}`}>{skill.label}</label>
          <p id={`${id}-${skill.id}-hint`}>{skill.instruction}</p>
          <a href={skill.url} target="_blank" rel="noreferrer">{skill.source}</a>
        </div>
      </div>)}
    </fieldset>
  </WorksheetPromptForm>;
}
