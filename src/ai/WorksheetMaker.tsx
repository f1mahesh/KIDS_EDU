import { useId, useState } from 'react';
import { WorksheetPromptForm } from './WorksheetPromptForm';
import { prepareWorksheet, worksheetActivities, worksheetActivityGroups, type WorksheetActivity } from './activities/worksheetMaker';

export function WorksheetMaker() {
  const id = useId();
  const [activity, setActivity] = useState<WorksheetActivity>('colour');
  const examples = worksheetActivities[activity];

  return <WorksheetPromptForm title="Make a printable worksheet"
    prepare={(data, options) => prepareWorksheet({
      ...options, activity, topic: String(data.get('topic')), notes: String(data.get('notes') ?? '')
    })}>
    <div>
      <label htmlFor={`${id}-activity`}>Activity</label>
      <select id={`${id}-activity`} name="activity" value={activity}
        onChange={(event) => setActivity(event.currentTarget.value as WorksheetActivity)}>
        {worksheetActivityGroups.map(({ label, options }) => <optgroup key={label} label={label}>
          {options.map((option) => <option key={option} value={option}>{worksheetActivities[option].label}</option>)}
        </optgroup>)}
      </select>
    </div>
    <div className="ai-full">
      <label htmlFor={`${id}-topic`}>Topic or subject</label>
      <input id={`${id}-topic`} name="topic" type="text" maxLength={180} placeholder={examples.topic}
        pattern={'.*\\S.*'} required />
    </div>
    <div className="ai-full">
      <label htmlFor={`${id}-notes`}>Extra instructions (optional)</label>
      <textarea id={`${id}-notes`} name="notes" rows={2} maxLength={280} placeholder={examples.notes} />
    </div>
  </WorksheetPromptForm>;
}
