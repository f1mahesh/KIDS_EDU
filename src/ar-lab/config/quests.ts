export const ages = ['3–4', '5–6', '7+'] as const
export type Age = typeof ages[number]
export type Mission = 'explorer' | 'quiz' | 'order'
export type Quest = 'preview' | Mission

export interface Friend {
  name: string
  color: string
  style: 'sun' | 'earth' | 'rock' | 'bands' | 'rings'
  model?: string
  hint: string
  clue: string
  fact: string
}

export interface World {
  id: string
  title: string
  intro: string
  objects: string
  passDescription: string
  award: string
  friends: Record<string, Friend>
  preview: { choices: string[], target: string, prompt: string, webcamPrompt?: string }
  missions: Record<Mission, { name: string, targets: string[], question: string }>
  orderHint: string
}

// IDs drive the prompts, the renderer, saved progress and optional narration files.
export const solar: World = {
  id: 'solar',
  title: 'Living Room Solar System',
  intro: 'Look around and tap the planets to discover space!',
  objects: 'planets',
  passDescription: 'Discover all eight planets and the Moon with three missions, personalized clues, and a printable certificate.',
  award: 'Junior Space Explorer',
  preview: {
    choices: ['sun', 'earth', 'mars'], target: 'mars',
    prompt: 'Can you look around and tap the red planet, Mars?',
    webcamPrompt: 'Find Mars, the red planet!'
  },
  friends: {
    sun: { name: 'Sun', color: '#ffb529', style: 'sun', hint: 'golden rays',
      clue: 'Which star lights up our sky?', fact: 'The Sun is a star. Its light keeps us warm.' },
    earth: { name: 'Earth', color: '#369df2', style: 'earth', hint: 'blue oceans and green land',
      clue: 'Which planet is our home?', fact: 'Oceans cover most of Earth. That’s why it looks blue!' },
    mars: { name: 'Mars', color: '#f67350', style: 'rock', hint: 'red dust and round craters',
      clue: 'Which planet is red and dusty?', fact: 'Rust in the dust makes Mars look red!' },
    moon: { name: 'Moon', color: '#c8c8d6', style: 'rock', hint: 'pale gray craters',
      clue: 'Which space friend goes around Earth?', fact: 'The Moon shines by bouncing sunlight back to us.' },
    mercury: { name: 'Mercury', color: '#978071', style: 'rock', hint: 'small brown craters',
      clue: 'Which planet is closest to the Sun?', fact: 'Mercury is the smallest planet and the closest to the Sun.' },
    venus: { name: 'Venus', color: '#f5ab50', style: 'bands', hint: 'golden clouds',
      clue: 'Which planet is the hottest?', fact: 'Thick air traps heat on Venus. It’s the hottest planet!' },
    jupiter: { name: 'Jupiter', color: '#df9568', style: 'bands', hint: 'brown stripes and a red spot',
      clue: 'Which planet is the biggest?', fact: 'Jupiter is the biggest planet. Its Great Red Spot is a storm!' },
    saturn: { name: 'Saturn', color: '#f6c06a', style: 'rings', hint: 'wide golden rings',
      clue: 'Which planet has wide, bright rings?', fact: 'Saturn’s bright rings are made of pieces of ice and rock.' },
    uranus: { name: 'Uranus', color: '#64ded8', style: 'bands', hint: 'pale turquoise stripes',
      clue: 'Which planet spins on its side?', fact: 'Uranus spins on its side, like a rolling ball!' },
    neptune: { name: 'Neptune', color: '#4e64ba', style: 'bands', hint: 'deep blue stripes',
      clue: 'Which planet is farthest from the Sun?', fact: 'Neptune is the farthest planet from the Sun. Its winds are super fast!' }
  },
  missions: {
    explorer: { name: 'Explorer Mode', question: 'Find {name}. Look for {hint}.',
      targets: ['saturn', 'earth', 'moon', 'jupiter', 'mars', 'mercury', 'venus', 'uranus', 'neptune'] },
    quiz: { name: 'Quiz Hunt', question: '{clue}',
      targets: ['earth', 'jupiter', 'venus', 'moon', 'neptune', 'saturn', 'uranus', 'mercury', 'mars'] },
    order: { name: 'Distance Order', question: 'Which planet comes after {last}?',
      targets: ['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'] }
  },
  orderHint: 'Start with the planet closest to the Sun.'
}

export const worlds: World[] = [solar]
export const missions: Mission[] = ['explorer', 'quiz', 'order']

export function round(world: World, quest: Quest, step: number, age: Age) {
  if (quest === 'preview') return { ...world.preview, total: 1 }
  const { targets, question } = world.missions[quest]
  const target = targets[step]
  const friend = world.friends[target]
  const last = world.friends[targets[step - 1]]
  let prompt = quest === 'order' && !step ? world.orderHint : question
    .replace('{last}', last?.name ?? '').replace('{name}', friend.name)
    .replace('{hint}', friend.hint).replace('{clue}', friend.clue)
  if (quest !== 'explorer' && (age === '3–4' || (age === '5–6' && quest === 'order'))) {
    prompt += ' Look for ' + friend.hint + '.'
  }
  // Keep positions stable across questions. The answer order is different from the table.
  const all = Object.keys(world.friends).filter(id => targets.includes(id))
  let choices = all
  if (age === '3–4') {
    const start = (all.indexOf(target) + step * 2 + 1) % all.length
    const other = [...all.slice(start), ...all.slice(0, start)].filter(id => id !== target).slice(0, 2)
    choices = all.filter(id => id === target || other.includes(id))
  }
  return { target, prompt, choices, total: targets.length }
}
