import { useId } from 'react';
import { WorksheetPromptForm } from './WorksheetPromptForm';
import { worksheetPrintLayout, worksheetPrompts } from './activities/worksheetMaker';

export function SchoolProjectIdeas() {
  const id = useId();

  return <WorksheetPromptForm title="Plan a school project" prepare={(data, options) => {
    const topic = String(data.get('topic')).trim();
    const notes = String(data.get('notes') ?? '').trim();
    const requirements = notes && `Assignment requirements or available materials: ${notes}.`;
    const prompt = [
      `Suggest three different school project ideas for a ${options.age}-year-old on this topic: ${topic}.`,
      'For each idea, include a question to explore, a short materials list, three steps, and one way the student could present what they learned.',
      'Use everyday materials and simple, age-appropriate steps. Leave room for the student to make choices and record their own observations.',
      requirements,
      'Format the ideas as a printable planning sheet.',
      ...worksheetPrintLayout(options.paper, options.landscape)
    ].filter(Boolean).join('\n');
    return worksheetPrompts(options, 'School Project Ideas', [`Topic: ${topic}`, requirements], prompt);
  }}>
    <div className="ai-full">
      <label htmlFor={`${id}-topic`}>Subject or topic</label>
      <input id={`${id}-topic`} name="topic" maxLength={180} placeholder="For example, plants or simple machines" pattern={'.*\\S.*'} required />
    </div>
    <div className="ai-full">
      <label htmlFor={`${id}-notes`}>Assignment requirements or available materials (optional)</label>
      <textarea id={`${id}-notes`} name="notes" rows={2} maxLength={280} placeholder="For example, a 5-minute presentation using recycled materials" />
    </div>
  </WorksheetPromptForm>;
}
