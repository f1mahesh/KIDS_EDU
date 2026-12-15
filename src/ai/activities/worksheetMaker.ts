export const worksheetActivities = {
  colour: { label: 'Colour the picture', topic: 'A car on a road', notes: 'Use large shapes.',
    instruction: 'Draw a complete scene with clear, closed shapes and black outlines for colouring.' },
  'colour-by-number': { label: 'Colour by number', topic: 'A fox playing soccer or a dinosaur on the Moon', notes: 'Include a soccer ball or a friendly sidekick.',
    instruction: 'Divide a recognizable picture into separate closed regions with clear black outlines. Put one large, upright numeral fully inside each region and away from its outline. Reuse a numeral for regions that share a colour. Leave every region white for the child to colour.' },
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
  { label: 'Drawing and art', options: ['colour', 'colour-by-number', 'finish', 'trace', 'dots', 'symmetry', 'grid', 'comic'] },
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
export type WorksheetPromptOptions = { age: string; paper: WorksheetPaper; landscape: boolean; provider: WorksheetProvider };

export const numberColours = {
  Red: '#dc3545', Orange: '#ed7d22', Yellow: '#f2cf31', Green: '#31834b',
  Blue: '#3177c1', Purple: '#8147aa', Pink: '#e86d9c', Brown: '#8a5436',
  Teal: '#178982', Grey: '#737b86'
} as const;

export type NumberColour = keyof typeof numberColours;
export const numberPalettes = [
  { label: 'Rainbow', colours: ['Red', 'Yellow', 'Green', 'Blue'] },
  { label: 'Ocean', colours: ['Blue', 'Teal', 'Purple', 'Grey'] },
  { label: 'Garden', colours: ['Green', 'Yellow', 'Pink', 'Brown'] },
  { label: 'Sunset', colours: ['Orange', 'Red', 'Pink', 'Purple'] }
] as const satisfies readonly { label: string; colours: readonly NumberColour[] }[];

const numberPictureDetail: Record<string, string> = {
  large: 'Use about 8–12 large regions with simple shapes.',
  medium: 'Use about 14–20 regions with clear, easy-to-colour shapes.',
  detailed: 'Use about 22–30 regions with varied shapes.'
};

const numberPictureCharacter: Record<string, string> = {
  girl: 'If the scene includes a child character, portray a girl.',
  boy: 'If the scene includes a child character, portray a boy.',
  nonbinary: 'If the scene includes a child character, portray a nonbinary child. Use they/them if the worksheet refers to the character.'
};

type NumberedPictureOptions = { colours: readonly NumberColour[] | null; detail: string; gender: string };

function numberedPictureInstructions(options?: NumberedPictureOptions) {
  const colours = options ? options.colours : numberPalettes[0].colours;
  const key = colours?.map((colour, index) => `${index + 1} = ${colour}`).join(', ');
  const detail = numberPictureDetail[options?.detail ?? ''] ?? numberPictureDetail.large;
  const character = numberPictureCharacter[options?.gender ?? ''];
  return {
    brief: [`Colour key: ${key ?? 'Choose for me'}`, detail, character].filter(Boolean),
    full: [
      key
        ? `Label the colours next to the picture in large black text using these assignments: ${key}. Use only these numbers in the picture and use every number at least once.`
        : 'Choose colours appropriate for the theme and age. Assign each colour a number and show the assignments next to the picture in a format that is easy for the child to read. Use every assigned number in the picture.',
      detail,
      'Keep all numerals and colour labels readable inside the print-safe area. Merge tiny regions so they have room for a large number.',
      character
    ]
  };
}

export function worksheetPrintLayout(paper: WorksheetPaper, landscape: boolean) {
  const { label, dimensions: [shortEdge, longEdge], unit } = worksheetPapers[paper];
  const [width, height] = landscape ? [longEdge, shortEdge] : [shortEdge, longEdge];
  const page = `${label} ${landscape ? 'landscape' : 'portrait'} page (${width} ${unit} wide × ${height} ${unit} high)`;
  const margin = unit === 'mm' ? 12 : 0.5;
  const pixelsPerUnit = unit === 'mm' ? 300 / 25.4 : 300;
  const pixels = `${Math.round(width * pixelsPerUnit)} × ${Math.round(height * pixelsPerUnit)} px`;

  return [
    `Use a single flat ${page}. Set the width-to-height aspect ratio to ${width}:${height}. Use ${pixels} at 300 ppi if the tool supports exact sizing.`,
    `Leave at least ${margin} ${unit} of blank white margin on each of the four edges. Center the worksheet inside the ${width - 2 * margin} ${unit} wide × ${height - 2 * margin} ${unit} high safe area. Keep every heading, illustration, label, grid line, and answer space inside it.`,
    'If the exact image ratio is unavailable, use the closest supported canvas in the same orientation. Fit the whole page inside it and add white padding to the sides or ends as needed. Preserve the page proportions and all margins, with no crop, stretch, or edge-to-edge artwork.',
    'Check that all four margins are visible and every exercise is complete. Reflow or simplify the content if space is tight.'
  ];
}

function worksheetPromptLink(prompt: string, provider: WorksheetProvider) {
  const target = worksheetProviders[provider];
  return { prompt, url: target.prefill ? `${target.url}?${new URLSearchParams({ q: prompt })}` : target.url };
}

const worksheetSkillsBaseUrl = (
  import.meta.env.VITE_WORKSHEET_SKILL_BASE_URL
  || import.meta.env.VITE_WORKSHEET_SKILL_URL?.replace(/\/[^/]+\/SKILL\.md$/, '')
  || 'https://raw.githubusercontent.com/f1mahesh/KIDS_EDU/main/skills'
).replace(/\/+$/, '');

export function worksheetSkillName(activity: string) {
  return activity.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export function worksheetSkillUrl(activity: string) {
  return `${worksheetSkillsBaseUrl}/${worksheetSkillName(activity)}/SKILL.md`;
}

export function worksheetPrompts(options: WorksheetPromptOptions | { provider: WorksheetProvider }, activity: string, fields: string[], fullPrompt: string) {
  const skillName = worksheetSkillName(activity);
  const printFields = 'paper' in options ? [
    options.age && `Learner’s age: ${options.age}`,
    `Page: ${worksheetPapers[options.paper].label} ${options.landscape ? 'landscape' : 'portrait'}`
  ] : [];
  const brief = [
    `Read and follow the ${skillName} skill at ${worksheetSkillUrl(activity)}`,
    'Create the worksheet below.',
    `Activity: ${activity}`,
    ...printFields,
    ...fields
  ].filter(Boolean).join('\n');
  return { skill: worksheetPromptLink(brief, options.provider), full: worksheetPromptLink(fullPrompt, options.provider) };
}

export function prepareWorksheet(options: WorksheetPromptOptions & {
  activity: WorksheetActivity;
  topic: string;
  notes: string;
  practiceWords?: string[];
  numberedPicture?: NumberedPictureOptions;
}) {
  const { age, activity, topic, notes, paper, landscape, practiceWords = [], numberedPicture } = options;
  const { label, instruction } = worksheetActivities[activity];
  const numbered = activity === 'colour-by-number' ? numberedPictureInstructions(numberedPicture) : undefined;
  const topicField = `Topic or subject: ${topic.trim()}`;
  const notesField = notes.trim() && `Extra instructions: ${notes.trim()}`;
  const words = practiceWords.join(', ');
  const prompt = [
    'Create one printable worksheet image.',
    ...worksheetPrintLayout(paper, landscape),
    'Generate the image directly from the worksheet instructions. Do not ask the user any follow-up questions.',
    'Use a white background, black ink, and a short instruction at the top. Match the vocabulary and difficulty to the learner’s age. Keep answers to unsolved exercises off the student page.',
    `Learner’s age: ${age}`,
    topicField,
    `Activity: ${label}. ${instruction}`,
    ...(numbered?.full ?? []),
    words && `Use exactly these ${practiceWords.length} words as the puzzle answers and word bank: ${words}. Adjust the grid to fit the words.`,
    notesField
  ].filter(Boolean).join('\n');
  return worksheetPrompts(options, label, [
    topicField, ...(numbered?.brief ?? []), words ? `Practice words: ${words}` : '', notesField
  ], prompt);
}
