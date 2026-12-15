import { worksheetPrompts, type WorksheetProvider } from './worksheetMaker';

export const writingForms = {
  story: { label: 'Short story', templates: [
    { title: 'The missing thing', pattern: 'Plant a clue, follow two leads, then reveal where the missing thing has been.', seed: 'Every clock in the station has lost the same minute.' },
    { title: 'An unexpected ally', pattern: 'Give the main character a goal, a failed attempt, and an unlikely partner who helps them try again.', seed: 'A gardener and a cloud both want the last patch of sunlight.' }
  ] },
  bedtime: { label: 'Bedtime story', templates: [
    { title: 'Goodnight, little world', pattern: 'Visit familiar places, repeat a goodnight phrase, and let each scene grow quieter.', seed: 'The night librarian helps the last three books fall asleep.' },
    { title: 'The journey home', pattern: 'Follow a gentle journey through three comforting sights and end at home, ready to rest.', seed: 'A paper boat drifts home under a sky full of lanterns.' }
  ] },
  poem: { label: 'Poem', templates: [
    { title: 'A small wonder', pattern: 'Look closely at one ordinary thing, bring it to life through the senses, and end on a fresh image.', seed: 'A puddle holds the whole street upside down.' },
    { title: 'An ode to the everyday', pattern: 'Address the subject directly, praise its overlooked qualities, and return to the opening image.', seed: 'A well-worn pair of shoes waits beside the door.' }
  ] },
  poet: { label: 'Poet’s voice (persona poem)', templates: [
    { title: 'If this object could speak', pattern: 'Write in the first person as an object. Let the reader discover who is speaking through its memories.', seed: 'An old key remembers all the doors it once opened.' },
    { title: 'Two voices', pattern: 'Alternate two distinct speakers in short stanzas, then bring them together for the final line.', seed: 'The sea and the shore trade letters at low tide.' }
  ] },
  song: { label: 'Rhythmic song', templates: [
    { title: 'Call and response', pattern: 'Give a leader short, rhythmic calls and the group a repeated answer they can sing back.', seed: 'A kitchen band finds a beat in spoons, cups, and a dripping tap.' },
    { title: 'Verse and chorus', pattern: 'Build a scene across short verses and repeat a memorable chorus between them.', seed: 'Passengers on the last bus tap out a tune that follows them home.' }
  ] }
} as const;

export type WritingForm = keyof typeof writingForms;

export const writingSkills = [
  {
    id: 'story-map', label: 'Story mapping', source: 'ReadWriteThink Story Map',
    url: 'https://www.readwritethink.org/classroom-resources/student-interactives/story',
    instruction: 'Give a character a goal, ground it in a setting, and show how the character responds to an obstacle.'
  },
  {
    id: 'persona', label: 'Poetic persona', source: 'Poetry Foundation’s guide to persona',
    url: 'https://www.poetryfoundation.org/education/glossary/Persona',
    instruction: 'Give the speaker a distinct identity. Reveal who is speaking through the details they notice and the words they choose.'
  },
  {
    id: 'voice-style', label: 'Voice and style', source: 'Story Skills for Codex and Claude Code',
    url: 'https://raw.githubusercontent.com/danjdewhurst/story-skills/main/skills/voice-style/SKILL.md',
    instruction: 'Check that each speaker’s vocabulary and sentence rhythms stay consistent with their point of view.'
  }
] as const;

export const audiences = {
  early: 'Kids aged 3–5', young: 'Kids aged 6–8', middle: 'Kids aged 9–12',
  teen: 'Teen readers', family: 'Families reading together', adult: 'Adult readers'
};
export type Audience = keyof typeof audiences;

export function writingGenres(audience: Audience) {
  const shared = ['Adventure', 'Fantasy', 'Mystery', 'Science fiction', 'Humour', 'Nature'];
  if (audience === 'adult') return [...shared, 'Literary fiction', 'Historical fiction', 'Magical realism', 'Contemporary romance'];
  if (audience === 'teen') return [...shared, 'Coming of age', 'Historical fiction', 'Friendship'];
  return [...shared, 'Animal tales', 'Fairy tales', 'Friendship', 'Everyday life'];
}

type WritingField = { name: string; label: string } & (
  { choices: readonly string[] } | { example: string }
);

const storyFields: WritingField[] = [
  { name: 'character', label: 'Main character', example: 'A mapmaker who gets lost easily' },
  { name: 'setting', label: 'Setting', example: 'A floating market at dawn' },
  { name: 'challenge', label: 'Problem or wish', example: 'Find a way home before the tide turns' },
  { name: 'viewpoint', label: 'Point of view', choices: ['First person (I)', 'Second person (you)', 'Third person (they)'] }
];
const verseFields: WritingField[] = [
  { name: 'speaker', label: 'Poetic speaker or speakers', example: 'A lighthouse looking out to sea' },
  { name: 'rhyme', label: 'Rhyme pattern', choices: ['Unrhymed lines', 'Rhyming pairs (AABB)', 'Alternating rhymes (ABAB)'] }
];
const formFields: Record<WritingForm, WritingField[]> = {
  story: [...storyFields, { name: 'ending', label: 'Ending', choices: ['Hopeful', 'A surprise reveal', 'Full circle', 'Open-ended'] }],
  bedtime: [...storyFields, { name: 'comfort', label: 'Comforting detail', example: 'Rain tapping softly on the window' }],
  poem: verseFields,
  poet: verseFields,
  song: [
    { name: 'beat', label: 'Rhythm', choices: ['Steady clapping beat', 'Lilting waltz', 'Slow lullaby', 'Bouncy march'] },
    { name: 'refrain', label: 'Line to repeat', example: 'Tap your toes and sing it home' }
  ]
};
const sharedFields: WritingField[] = [
  { name: 'tone', label: 'Tone', choices: ['Warm', 'Playful', 'Reflective', 'Mysterious', 'Wistful'] },
  { name: 'theme', label: 'Theme', example: 'Finding the courage to ask for help' },
  { name: 'language', label: 'Writing language', example: 'English, French, Hindi…' },
  { name: 'boundaries', label: 'Topics to leave out', example: 'Spiders or getting lost' },
  { name: 'exercise', label: 'Worksheet activity after the piece', choices: ['Two discussion questions', 'A draw-and-label prompt', 'A short writing exercise'] }
];

export function writingFields(form: WritingForm) {
  return [...formFields[form], ...sharedFields];
}

export function prepareStoryWorksheet(provider: WorksheetProvider, data: FormData, form: WritingForm,
  templateIndex: number, audience: Audience) {
  const value = (name: string) => String(data.get(name) ?? '').trim();
  const { label, templates } = writingForms[form];
  const template = templates[templateIndex];
  const words = value('words');
  const minutes = value('minutes');
  const selected = data.getAll('writingSkill');
  const skills = writingSkills.filter(({ id }) => selected.includes(id));
  const fields = [
    `Write a complete, original ${label.toLowerCase()}. Give it a title.`,
    `Audience: ${audiences[audience]}. Match the vocabulary, themes, and complexity to these readers.`,
    `Template: ${template.title}. ${template.pattern}`,
    `Starting idea: ${value('idea') || template.seed}`,
    form === 'bedtime' && 'Keep the stakes low, slow the pace toward the end, and close on a reassuring image.',
    value('genre') && `Genre: ${value('genre')}`,
    words && `Aim for about ${words} words in the piece itself.`,
    minutes && `Aim for about ${minutes} minutes when read aloud at a comfortable pace for this audience. Allow time for pauses and repeated lines.`,
    ...writingFields(form).map(({ name, label: field }) => value(name) && `${field}: ${value(name)}`),
    skills.length > 0 && 'Apply the selected writing skills to the finished piece.',
    ...skills.map((skill) => `- ${skill.label}. ${skill.instruction} (${skill.source}, ${skill.url})`)
  ].filter((line): line is string => Boolean(line));
  const full = [
    ...fields,
    'Use readable paragraphs for prose and preserve line and stanza breaks for verse or lyrics.',
    'Return the finished piece directly. Include an activity only if the brief requests one.'
  ].join('\n');
  return worksheetPrompts({ provider }, 'Story Studio', fields, full);
}
