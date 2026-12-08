export const worksheetActivities = {
  colour: { label: 'Colour the picture', topic: 'A car on a road', notes: 'Use large shapes.',
    instruction: 'Draw a complete scene with clear, closed shapes and black outlines for colouring.' },
  finish: { label: 'Finish the drawing', topic: 'A robot with one arm missing', notes: 'Leave space to design the other arm.',
    instruction: 'Draw part of the scene and leave a clear section or detail for the learner to complete.' },
  trace: { label: 'Tracing', topic: 'Circles, triangles, and squares', notes: 'Include three rows and a starting dot.',
    instruction: 'Provide dotted tracing guides, a completed example, and room to practise independently.' },
  dots: { label: 'Dot-to-dot', topic: 'A rocket', notes: 'Use numbers 1 through 15.',
    instruction: 'Place numbered dots in sequence to reveal the subject. Keep labels legible and leave the connecting lines undrawn.' },
  symmetry: { label: 'Symmetry drawing', topic: 'A butterfly', notes: 'Use a vertical line of symmetry.',
    instruction: 'Draw one half of a symmetric subject, mark the line of symmetry, and leave the other half blank.' },
  grid: { label: 'Grid drawing', topic: 'A city skyline', notes: 'Use a 6 by 6 grid.',
    instruction: 'Put a reference drawing on one grid and provide an empty grid of matching dimensions for copying.' },
  comic: { label: 'Comic strip', topic: 'A surprising day at school', notes: 'Use four panels and leave the last one blank.',
    instruction: 'Create a short comic-making activity with numbered panels, drawing space, and story cues.' },
  maze: { label: 'Maze', topic: 'Help an astronaut reach the Moon', notes: 'Use wide paths and a few dead ends.',
    instruction: 'Draw a maze with a marked start and finish, one valid route, and age-appropriate dead ends.' },
  'word-search': { label: 'Word search', topic: 'Ocean animals', notes: 'Use eight words with no backwards spelling.',
    instruction: 'Make a letter grid and a word bank. Verify that all listed words appear and use age-appropriate search directions.' },
  crossword: { label: 'Crossword', topic: 'Weather and climate', notes: 'Include a word bank.',
    instruction: 'Create a crossword with numbered cells and matching Across and Down clues. Check every answer and intersection.' },
  maths: { label: 'Maths practice', topic: 'Adding fractions with unlike denominators', notes: 'Include six problems and a worked example.',
    instruction: 'Write accurate, age-appropriate problems for the skill and leave space for answers and working.' },
  diagram: { label: 'Label a diagram', topic: 'Parts of a flower', notes: 'Include pollen, stigma, and anther.',
    instruction: 'Draw an accurate diagram with blank label lines pointing to the relevant parts. Include a word bank when helpful.' },
  reading: { label: 'Reading comprehension', topic: 'How solar panels work', notes: 'Include one inference question and three fact questions.',
    instruction: 'Write an original passage at the learner’s reading level, followed by questions and space for answers.' },
  writing: { label: 'Creative writing', topic: 'A message from the year 2100', notes: 'Leave space to plan the beginning, middle, and end.',
    instruction: 'Provide an age-appropriate writing prompt, planning cues, and enough ruled space for a response.' }
};

export const worksheetActivityGroups = [
  { label: 'Drawing and art', options: ['colour', 'finish', 'trace', 'dots', 'symmetry', 'grid', 'comic'] },
  { label: 'Puzzles and school practice', options: ['maze', 'word-search', 'crossword', 'maths', 'diagram', 'reading', 'writing'] }
] as const;

export const worksheetPapers = {
  a4: { label: 'A4', dimensions: [210, 297], unit: 'mm' },
  letter: { label: 'US Letter', dimensions: [8.5, 11], unit: 'in' },
  legal: { label: 'US Legal', dimensions: [8.5, 14], unit: 'in' },
  a5: { label: 'A5', dimensions: [148, 210], unit: 'mm' },
  a3: { label: 'A3', dimensions: [297, 420], unit: 'mm' }
} as const;

export const worksheetProviders = {
  chatgpt: { label: 'ChatGPT', url: 'https://chatgpt.com/', prefill: true },
  gemini: { label: 'Google Gemini', url: 'https://gemini.google.com/', prefill: false },
  claude: { label: 'Claude', url: 'https://claude.ai/new', prefill: true },
  copilot: { label: 'Microsoft Copilot', url: 'https://copilot.microsoft.com/', prefill: false },
  other: { label: 'Another AI service', url: '', prefill: false }
};

export type WorksheetActivity = keyof typeof worksheetActivities;
export type WorksheetPaper = keyof typeof worksheetPapers;
export type WorksheetProvider = keyof typeof worksheetProviders;

export function worksheetPage(paper: WorksheetPaper, landscape: boolean) {
  const { label, dimensions: [shortEdge, longEdge], unit } = worksheetPapers[paper];
  const [width, height] = landscape ? [longEdge, shortEdge] : [shortEdge, longEdge];
  return `${label} ${landscape ? 'landscape' : 'portrait'} page (${width} ${unit} wide × ${height} ${unit} high)`;
}

export function worksheetPromptLink(prompt: string, provider: WorksheetProvider) {
  const target = worksheetProviders[provider];
  return { prompt, url: target.prefill ? `${target.url}?${new URLSearchParams({ q: prompt })}` : target.url };
}

export function prepareWorksheet({ age, activity, topic, notes, paper, landscape, provider }: {
  age: string;
  activity: WorksheetActivity;
  topic: string;
  notes: string;
  paper: WorksheetPaper;
  landscape: boolean;
  provider: WorksheetProvider;
}) {
  const { label, instruction } = worksheetActivities[activity];
  const page = worksheetPage(paper, landscape);
  const prompt = [
    `Create one printable worksheet image. Match the aspect ratio of the ${page} and keep content within the printable margins.`,
    'Generate the image directly from the worksheet instructions. Do not ask the user any follow-up questions.',
    'Use a white background, black ink, generous margins, and a short instruction at the top. Match the vocabulary and difficulty to the learner’s age. Keep answers to unsolved exercises off the student page.',
    `Learner’s age: ${age}`,
    `Topic or subject: ${topic.trim()}`,
    `Activity: ${label}. ${instruction}`,
    notes.trim() && `Extra instructions: ${notes.trim()}`
  ].filter(Boolean).join('\n');
  return worksheetPromptLink(prompt, provider);
}
