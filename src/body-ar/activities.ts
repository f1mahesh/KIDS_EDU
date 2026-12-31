import { balletMoves, type BalletMove, type Move } from './pose.ts'

export const balletLessons:Record<BalletMove,{cue:string; feedback:string}>={
  lowOval:{cue:'Soften your elbows and make a low oval with your arms.',feedback:'You made a low oval.'},
  frontOval:{cue:'Round your arms in front, as if hugging a beach ball.',feedback:'You rounded your arms in front.'},
  openArms:{cue:'Open your arms like curtains. Keep your elbows soft.',feedback:'You opened your arms to both sides.'},
  highOval:{cue:'Float your arms into an oval above your head.',feedback:'You made an oval overhead.'},
  plie:{cue:'Plié means bend. Keep both feet flat and bend your knees a little.',feedback:'Now gently straighten your knees.'}
}

export const roundActivities = [
  { id:'dino', name:'Dinosaur Mirror', group:'Transform', tip:'Stretch with a tiny T. rex.', hint:'Let the dinosaur copy you. Try each move on the card.' },
  { id:'wings', name:'Magic Wings', group:'Transform', tip:'Dance a butterfly pattern to grow flowers.', hint:'Watch the butterfly dance. Do the next move in the pattern to grow a flower.' },
  { id:'lava', name:'Lava Number Islands', group:'Challenge', tip:'Cross the lava on number islands.', hint:'Tap the answer to help Pip cross. With a camera, step or lean to choose an island, then raise both hands.' },
  { id:'robot', name:'Robot Dance', group:'Transform', tip:'Teach a robot your dance.', hint:'Make a dance together. Match each move or try your own.' },
  { id:'skeleton', name:'Human Skeleton', group:'Discover', tip:'Find the bones inside you.', hint:'Point to each bone on your body with one hand, or tap it on the picture.' },
  { id:'puppet', name:'Animal Puppet', group:'Transform', tip:'Bring a little fox to life.', hint:'Be the puppeteer. Try the moves and give your fox a costume.' },
  { id:'planets', name:'Catch the Planets', group:'Discover', tip:'Reach for the solar system.', hint:'Touch the named planet with your hand. Collect all eight in order from the Sun.' },
  { id:'letters', name:'Alphabet Catcher', group:'Discover', tip:'Catch letters to spell a word.', hint:'Use a hand or foot to catch the next letter in the word.' },
  { id:'copy', name:'Copy My Pose', group:'Challenge', tip:'Match your little coach.', hint:'Hold each pose like the coach. Try balancing on one foot if you can.' },
  { id:'ballet', name:'Ballet Basics', group:'Discover', tip:'Try on a tutu and learn your first ballet shapes.', hint:'Copy the dancer one move at a time. Keep your feet comfortable and move gently.' },
  { id:'football', name:'Virtual Football', group:'Challenge', tip:'Kick five balls into the net.', hint:'Stand with both feet in view. Move a foot gently through the ball to kick it.' },
  { id:'family', name:'Family Challenge', group:'Challenge', tip:'Strike poses together.', hint:'Stand side by side with space between you. Each player matches the pose to finish a round.' }
] as const
// Rooftop uses its own timed course instead of the pose and target round engine.
export const rooftop = {
  id:'rooftop', name:'Rooftop Rescue', group:'Challenge', tip:'Run and duck to collect sunshine seeds.',
  hint:'Help the robot collect 12 seeds for the garden. Switch lanes to avoid planters and duck under arches.'
} as const
export const bowling = {
  id:'bowling', name:'Prism Bowl', group:'Challenge', tip:'Lean to aim and swing for a strike.',
  hint:'Make a fist to pick up the ball. Swing up gently and open your palm to roll.'
} as const
export const stepPiano = {
  id:'step-piano', name:'Step Piano', group:'Challenge', tip:'Play musical notes with your steps.',
  hint:'Lift and land your feet in five key zones, or use the keyboard.'
} as const
const cloneStudio = {
  id:'clone-studio', name:'Clone Studio', group:'Transform', tip:'Make a move. Your clones follow!',
  href:'./clone-studio.html'
} as const
export const activities = [...roundActivities, bowling, rooftop, stepPiano, cloneStudio] as const
export type BodyActivity = (typeof activities)[number]
export function bodyFavoriteId(activity: BodyActivity) {
  if (activity.id === 'rooftop') return 'fun-rooftop-rescue'
  if (activity.id === 'step-piano') return 'fun-step-piano'
  return 'body-' + activity.id
}
export type Activity = (typeof roundActivities)[number]
export type Id = Activity['id']
export const routines:Partial<Record<Id, Move[]>> = {
  dino:['wave','wide','knee','up'],
  wings:['wide','up','rest','up','wide','rest'],
  robot:['up','wide','hug','wave','rest','up'],
  puppet:['wave','hug','wide','up'],
  copy:['wide','wave','hug','up','knee'],
  ballet:[...balletMoves],
  family:['wave','wide','up','hug']
}
export const planets = [
  ['Mercury','Mercury is the closest planet to the Sun.'],
  ['Venus','Venus is the hottest planet.'],
  ['Earth','Earth is our home. Most of it is covered by water.'],
  ['Mars','Rusty dust makes Mars look red.'],
  ['Jupiter','Jupiter is the biggest planet.'],
  ['Saturn','Saturn’s rings are full of pieces of ice.'],
  ['Uranus','Uranus spins on its side.'],
  ['Neptune','Neptune is the farthest planet from the Sun.']
]
export const bones = [
  {name:'skull', joints:[0], fact:'Your skull protects your brain.'},
  {name:'ribs', joints:[11,12,23,24], fact:'Your ribs help protect your heart and lungs.'},
  {name:'pelvis', joints:[23,24], fact:'Your pelvis connects your spine to your legs.'},
  {name:'kneecap', joints:[25,26], fact:'Your kneecap protects the front of your knee.'}
]
export const words = ['CAT','SUN','FOX','STAR','MOON','APPLE']
export type Options = {
  activity:Activity; seated?:boolean; players:number; routine:Move[]; word:string; camera:boolean; rear:boolean
  dance?:'patterns'|'routine'|'free'; level?:number; variant?:number
}
export const defaultSettings = (activity:Activity):Options=>({
  activity, players:activity.id==='family'?2:1, routine:[...routines[activity.id]??[]], word:words[0], camera:false, rear:false,
  dance:activity.id==='wings'?'patterns':undefined, level:0
})
