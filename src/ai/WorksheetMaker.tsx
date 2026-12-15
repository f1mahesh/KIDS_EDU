import { useId, useState } from 'react';
import { getKidApp } from '../types/kidapp';
import { WorksheetPromptForm } from './WorksheetPromptForm';
import { numberColours, numberPalettes, prepareWorksheet, worksheetActivities, worksheetActivityGroups,
  type NumberColour, type WorksheetActivity } from './activities/worksheetMaker';

export function WorksheetMaker({ group }: { group?: 'pictures' | 'practice' } = {}) {
  const id = useId();
  const groups = group ? [worksheetActivityGroups[group === 'pictures' ? 0 : 1]] : worksheetActivityGroups;
  const [activity, setActivity] = useState<WorksheetActivity>(groups[0].options[0]);
  const [wordSource, setWordSource] = useState('library');
  const [colours, setColours] = useState<readonly NumberColour[] | null>(numberPalettes[0].colours);
  const examples = worksheetActivities[activity];
  const library = getKidApp()?.Vocabulary;
  const wordPuzzle = activity === 'word-search' || activity === 'crossword';
  const useLibrary = wordPuzzle && Boolean(library) && wordSource === 'library';
  const numbered = activity === 'colour-by-number';
  const palette = numberPalettes.find((option) => option.colours.every((colour, index) => colours?.[index] === colour));

  return <WorksheetPromptForm title="Make a printable worksheet"
    activityField={<div>
      <label htmlFor={`${id}-activity`}>Activity</label>
      <select id={`${id}-activity`} name="activity" value={activity}
        onChange={(event) => setActivity(event.currentTarget.value as WorksheetActivity)}>
        {groups.map(({ label, options }) => <optgroup key={label} label={label}>
          {options.map((option) => <option key={option} value={option}>{worksheetActivities[option].label}</option>)}
        </optgroup>)}
      </select>
    </div>}
    prepare={(data, options) => {
      const age = Number(options.age);
      const tier = age <= 6 ? 'k' : age <= 8 ? 'g2' : age <= 11 ? 'g4_5' : age <= 12 ? 'g6' : 'g7_8';
      const category = String(data.get('wordCategory') || 'all');
      const practiceWords = useLibrary ? library?.take(8, { tier, category,
        accepts: ({ word }) => word.length >= 3 && word.length <= (age <= 8 ? 6 : 9) }).map(({ word }) => word) : undefined;
      const topic = useLibrary ? library?.categories.find(({ id }) => id === category)?.label || 'Practice words' : String(data.get('topic'));
      const numberedPicture = numbered ? { colours, detail: String(data.get('pictureDetail') ?? ''), gender: String(data.get('characterGender') ?? '') } : undefined;
      return prepareWorksheet({ ...options, activity, topic, practiceWords, numberedPicture, notes: String(data.get('notes') ?? '') });
    }}>
    {wordPuzzle && library && <div>
      <label htmlFor={`${id}-word-source`}>Word source</label>
      <select id={`${id}-word-source`} value={wordSource} onChange={(event) => setWordSource(event.currentTarget.value)}>
        <option value="library">PlaySpark word library</option>
        <option value="topic">My own topic</option>
      </select>
    </div>}
    {useLibrary ? <div>
      <label htmlFor={`${id}-word-category`}>Word category</label>
      <select id={`${id}-word-category`} name="wordCategory" defaultValue={library?.getCategory()}>
        {library?.categories.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
      </select>
    </div> : <div className="ai-full">
      <label htmlFor={`${id}-topic`}>{numbered ? 'Picture theme' : 'Topic or subject'}</label>
      <input id={`${id}-topic`} name="topic" type="text" maxLength={180} placeholder={examples.topic}
        pattern={'.*\\S.*'} required />
    </div>}
    {numbered && <>
      <div>
        <label htmlFor={`${id}-gender`}>Child’s gender (optional)</label>
        <select id={`${id}-gender`} name="characterGender" aria-describedby={`${id}-gender-hint`}>
          <option value="">Prefer not to say</option>
          <option value="girl">Girl</option>
          <option value="boy">Boy</option>
          <option value="nonbinary">Nonbinary</option>
        </select>
        <p id={`${id}-gender-hint`} className="ai-privacy">Used for the character if the picture includes a child.</p>
      </div>
      <div>
        <label htmlFor={`${id}-detail`}>Picture detail</label>
        <select id={`${id}-detail`} name="pictureDetail">
          <option value="large">Big shapes</option>
          <option value="medium">More shapes</option>
          <option value="detailed">Lots of detail</option>
        </select>
      </div>
      <fieldset className="ai-full ai-number-palette">
        <legend>Colours</legend>
        <label htmlFor={`${id}-palette`}>Colour set</label>
        <select id={`${id}-palette`} value={colours === null ? 'auto' : palette?.label ?? ''} onChange={(event) => {
          const value = event.currentTarget.value;
          if (value === 'auto') {
            setColours(null);
            return;
          }
          const next = numberPalettes.find(({ label }) => label === value);
          if (next) setColours(next.colours);
        }}>
          <option value="" disabled>Custom colours</option>
          <option value="auto">Let AI choose</option>
          {numberPalettes.map(({ label }) => <option key={label}>{label}</option>)}
        </select>
        {colours && <div className="ai-number-colours">
          {colours.map((colour, index) => <div key={index}>
            <label htmlFor={`${id}-colour-${index}`}>
              <span className="ai-number-swatch" style={{ backgroundColor: numberColours[colour] }} aria-hidden="true" />
              Colour {index + 1}
            </label>
            <select id={`${id}-colour-${index}`} value={colour} onChange={(event) => {
              const next = event.currentTarget.value as NumberColour;
              setColours((current) => current?.map((item, position) => position === index ? next : item) ?? null);
            }}>
              {(Object.keys(numberColours) as NumberColour[]).map((option) =>
                <option key={option} disabled={option !== colour && colours.includes(option)}>{option}</option>)}
            </select>
          </div>)}
        </div>}
      </fieldset>
    </>}
    <div className="ai-full">
      <label htmlFor={`${id}-notes`}>Extra instructions (optional)</label>
      <textarea id={`${id}-notes`} name="notes" rows={2} maxLength={280} placeholder={examples.notes} />
    </div>
  </WorksheetPromptForm>;
}
