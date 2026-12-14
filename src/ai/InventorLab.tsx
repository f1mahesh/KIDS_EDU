import { useId, useState, Fragment } from 'react';
import { WorksheetPromptForm } from './WorksheetPromptForm';
import { inventorMissions, inventorSkills, prepareInventorChallenge } from './activities/inventorLab';

type Mission = keyof typeof inventorMissions | 'custom';

export function InventorLab() {
  const id = useId();
  const [mission, setMission] = useState<Mission>('bridge');
  const preset = mission === 'custom' ? undefined : inventorMissions[mission];

  return <WorksheetPromptForm title="STEM Inventor Lab"
    description="Sketch two ideas, build one, then change one thing and test it again."
    prepare={(data, options) => prepareInventorChallenge({
      ...options,
      mission: String(data.get('mission')),
      materials: String(data.get('materials')),
      minutes: String(data.get('minutes')),
      skill: String(data.get('skill'))
    })}>
    <div>
      <label htmlFor={`${id}-idea`}>Mission idea</label>
      <select id={`${id}-idea`} value={mission} onChange={(event) => setMission(event.currentTarget.value as Mission)}>
        {Object.entries(inventorMissions).map(([key, { label }]) => <option key={key} value={key}>{label}</option>)}
        <option value="custom">Create your own mission</option>
      </select>
    </div>
    <Fragment key={mission}>
      <div className="ai-full">
        <label htmlFor={`${id}-mission`}>Mission</label>
        <input id={`${id}-mission`} name="mission" type="text" defaultValue={preset?.mission}
          placeholder="What will you build and test?" maxLength={200} pattern={'.*\\S.*'} required />
      </div>
      <div className="ai-full">
        <label htmlFor={`${id}-materials`}>Available materials</label>
        <input id={`${id}-materials`} name="materials" type="text" defaultValue={preset?.materials}
          placeholder="Paper, tape, and a ruler" maxLength={180} pattern={'.*\\S.*'} required />
      </div>
      <div>
        <label htmlFor={`${id}-minutes`}>Time available (minutes)</label>
        <input id={`${id}-minutes`} name="minutes" type="number" defaultValue={preset?.minutes ?? 20}
          min={5} max={120} step={1} required />
      </div>
      <div>
        <label htmlFor={`${id}-skill`}>Skill focus</label>
        <select id={`${id}-skill`} name="skill" defaultValue={preset?.skill ?? inventorSkills[0]}>
          {inventorSkills.map((skill) => <option key={skill}>{skill}</option>)}
        </select>
      </div>
    </Fragment>
  </WorksheetPromptForm>;
}
