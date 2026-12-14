import { worksheetPrintLayout, worksheetPromptLink, type WorksheetPaper, type WorksheetProvider } from './worksheetMaker';

export const inventorSkills = ['Measuring and comparing', 'Forces and motion', 'Geometry and structures',
  'Planning a fair test', 'Reading and interpreting data'] as const;

export const inventorMissions = {
  bridge: { label: 'Paper Bridge', mission: 'Build a paper bridge across a 15 cm gap and count how many coins it holds.',
    materials: 'Paper, tape, coins, two books, ruler', minutes: 20, skill: inventorSkills[0] },
  ramp: { label: 'Marble Ramp', mission: 'Make a ramp and measure how far a marble rolls when the ramp height changes.',
    materials: 'Cardboard, books, marble, ruler', minutes: 20, skill: inventorSkills[1] },
  car: { label: 'Wind-Powered Car', mission: 'Build a paper sail for a toy car and measure how far it travels after one puff of air.',
    materials: 'Lightweight toy car, paper, tape, ruler', minutes: 25, skill: inventorSkills[1] },
  tower: { label: 'Index Card Tower', mission: 'Build a freestanding tower and measure its height after it stands for 10 seconds.',
    materials: 'Index cards, ruler', minutes: 15, skill: inventorSkills[2] },
  helicopter: { label: 'Paper Helicopter', mission: 'Change a paper helicopter’s blade length and time its fall from the same height.',
    materials: 'Paper, scissors, ruler, stopwatch', minutes: 20, skill: inventorSkills[3] },
  boat: { label: 'Foil Cargo Boat', mission: 'Fold a foil boat and count how many coins it holds before it takes on water.',
    materials: 'Aluminium foil, shallow tray of water, coins', minutes: 20, skill: inventorSkills[4] }
} as const;

export function prepareInventorChallenge({ age, mission, materials, minutes, skill, paper, landscape, provider }: {
  age: string;
  mission: string;
  materials: string;
  minutes: string;
  skill: string;
  paper: WorksheetPaper;
  landscape: boolean;
  provider: WorksheetProvider;
}) {
  const prompt = [
    'Generate one printable STEM challenge worksheet image.',
    ...worksheetPrintLayout(paper, landscape),
    'Generate the worksheet image directly from these instructions. Do not ask the user any follow-up questions.',
    `Learner’s age: ${age}`,
    `Mission: ${mission.trim()}`,
    `Available materials: ${materials.trim()}`,
    `Time available: ${minutes} minutes`,
    `Skill focus: ${skill}`,
    'Set one measurable goal achievable within the time limit. Use only the listed materials and adjust the task to be safe and age-appropriate. If a small part, cutting tool, or other hazard is mentioned, suggest a safer substitute or include a brief adult-supervision note.',
    'Leave room to sketch two ideas and predict which will work better. Have the learner build and test one idea, change just one feature, and test again under the same conditions.',
    'Include a blank table for predictions and both measured results, with units where applicable. Ask what changed, what the measurements showed, and what to try next. Leave the results and reflection answers blank.',
    'Use short instructions, a white background, black-and-white line art, a readable layout, and ample room to draw and write.'
  ].join('\n');
  return worksheetPromptLink(prompt, provider);
}
