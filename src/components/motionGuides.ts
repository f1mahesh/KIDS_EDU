import { RACER_START_HOLD_SECONDS } from './racerViewHtml';

export const MOTION_GUIDES = {
  'en-pop': {
    view: 'enPop', help: 'en-pop', color: '#7956ce',
    goal: 'Pop the letter that makes the sound you hear.',
    rules: ['Listen first. Use Hear Sound to hear it again.', 'Pop just the matching letter. Correct pops in a row build your combo.', 'Collect treasure bubbles for a bonus.'],
    motion: 'Move a fingertip toward the bubble.',
    touch: 'Tap the bubble.'
  },
  'en-clap': {
    view: 'enClap', help: 'en-clap', color: '#a14eaa', microphone: true,
    goal: 'Put two sounds together to make a word.',
    rules: ['Catch the starting sound and the ending sound.', 'Blend the sounds, then pick the matching picture.', 'In Magic E, add an e to hear how the word changes.'],
    motion: 'Catch with open palms, then bring them together and clap gently.',
    touch: 'Tap both sound tiles, then tap Clap.'
  },
  'en-blaster': {
    view: 'enBlaster', help: 'en-blaster', color: '#c45068',
    goal: 'Build the pictured word one letter at a time.',
    rules: ['Find the next letter and fill the word from left to right.', 'Leave red hazard bubbles alone.', 'Treasure is a bonus. Keep spelling after you collect it.'],
    motion: 'Make a quick, small hand swipe at a letter.',
    touch: 'Tap the letters in order.'
  },
  'en-runner': {
    view: 'enRunner', help: 'en-runner', color: '#237c82',
    goal: 'Run through the gate with the matching word.',
    rules: ['Look at the picture and listen to the word.', 'Choose the gate with the right spelling.', 'Jump over low obstacles and duck under high ones.'],
    motion: 'Lean to switch lanes. Lift or lower your head a little for obstacles.',
    touch: 'Tap a lane and use the Jump and Duck buttons.'
  },
  'math-runner': {
    view: 'runner', help: 'runner', color: '#3378c5',
    goal: 'Solve each number problem and run through the answer gate.',
    rules: ['Check the problem before you pick a lane.', 'Choose the gate with the correct answer.', 'Jump over low obstacles and duck under high ones.'],
    motion: 'Lean to switch lanes. Lift or lower your head a little for obstacles.',
    touch: 'Tap a lane and use the Jump and Duck buttons.'
  },
  'math-snow': {
    view: 'snow', help: 'snow', color: '#357fbc', microphone: true,
    goal: 'Catch two falling numbers and combine them.',
    rules: ['Catch one number on each side.', 'Combine them and read the answer. The sign tells you which math to use.', 'Catch falling treasures for bonus stars.'],
    motion: 'Catch with open palms, then bring them together and clap gently.',
    touch: 'Tap two numbers, then tap Clap.'
  },
  'math-rock': {
    view: 'rock', help: 'rock', color: '#b05843',
    goal: 'Clear the targets and leave the red hazards alone.',
    rules: ['Hit one target at a time to score.', 'Skip rocks with negative numbers.', 'Collect falling gems for bonus stars.'],
    motion: 'Use a quick, small hand swipe at a target.',
    touch: 'Tap the target.'
  },
  'math-squirrel': {
    view: 'squirrel', help: 'squirrel', color: '#458353',
    goal: 'Help the squirrel cross the gap.',
    rules: ['Connect both bridge points.', 'Solve the number puzzle when it appears.', 'Watch the squirrel cross and collect its reward.'],
    motion: 'Reach gently toward the two points with both hands.',
    touch: 'Tap the two points or tap Connect Bridge.'
  },
  'fun-glow-strings': {
    view: 'fun-glow-strings', help: 'fun-glow-strings', color: '#6853c6',
    goal: 'Stretch five glowing strings between your fingertips.',
    rules: [
      'Choose Simple Stretch before playing or in Tools for silent, steady strings. One hand can hold the strings while the other is out of view.',
      'Stretch a string to raise its pitch. Tap the music note to change instruments or the speaker for quiet play.',
      'In Gravity Ball, tilt the green string to roll the ball into three rings.',
      'In Star Catcher, move the string with star-shaped ends to catch the matching star.',
      'Tap the planet or hold up two closed fists to change scenes. Open your hands to play again.'
    ],
    motion: 'Show both palms and spread your fingers. Wiggle one finger at a time. Use your middle fingers to tilt the ball.',
    touch: 'Drag the glowing ends with both hands. Pull and release the middle to pluck a string.'
  },
  'fun-air-drawing': {
    view: 'fun-air-drawing', help: 'fun-air-drawing', color: '#6552be',
    goal: 'Draw in the air with one finger or all ten.',
    rules: [
      'Choose how many fingers can paint at once. You can always use fewer.',
      'Pick a color or use the rainbow for different colors on each finger.',
      'Change brush size to make thin or thick lines. Undo takes back your last drawing move, even Clear.'
    ],
    motion: 'Face your palms toward the camera. Stretch out just the fingers you want to paint with. Curl them or tap Pause to stop.',
    touch: 'Touch and move any fingers on the canvas. Lift them to stop. A mouse works too.'
  },
  'fun-boxing': {
    view: 'fun-boxing', help: 'fun-boxing', color: '#e11d48',
    goal: 'Punch the hanging boxing bag in the air to measure your power and speed!',
    rules: [
      'Swing a fist or open hand fast across the hanging bag to make it swing.',
      'Watch your Punch Power (%) and Punch Speed (mph) climb on every hit.',
      'Keep hitting before the timer fades to build a big combo, or open Tools to change bag weight and color.'
    ],
    motion: 'Show one or both hands to the camera and punch quickly in the air toward the bag.',
    touch: 'Tap or swipe fast across the boxing bag with a finger or mouse.'
  },
  'fun-brick-breaker': {
    view: 'fun-brick-breaker', help: 'fun-brick-breaker', color: '#0284c7',
    goal: 'Bounce the glowing ball with your hand paddle to smash all the bricks!',
    rules: [
      'Move your hand left and right to steer the paddle under the ball.',
      'Flick your hand upward or push forward right as the ball hits for a Fire Smash!',
      'Catch falling power-ups for a Wide Paddle, Multi-Ball, or Fireball.',
      'Hold your hand open for Next Level or Play Again, or hold both fists closed to exit.'
    ],
    motion: 'Hold one hand up to the camera and slide it left or right to move the paddle.',
    touch: 'Slide your finger or mouse left and right across the screen.'
  },
  'fun-racer': {
    view: 'funRacer', help: 'fun-racer', color: '#0b838f',
    goal: 'Reach the finish before time runs out.',
    rules: ['Steer around traffic. The car accelerates on its own.', 'Blue pickups refill nitro. Gold and green pickups earn rewards.', 'Push both hands straight forward for nitro, then pull back to reset.'],
    motion: `Move one hand to place the pointer on Start race and hold it there for ${RACER_START_HOLD_SECONDS} seconds. Then tilt both hands like a wheel, or slide one hand sideways to steer.`,
    touch: 'Drag the road or use the arrows. Use Brake or Nitro, or press Down or Space.'
  },
  'fun-jungle-explorer': {
    view: 'jungleExplorer', help: 'fun-jungle-explorer', color: '#316847',
    goal: 'Find five rainforest animals and take their pictures.',
    rules: ['Walk until the trail stops. Follow the sound or the picture clue.', 'Frame the animal, take its photo, then continue down the trail.'],
    motion: 'Set up the camera so it can see your whole body. Walk in place, move a hand to look, and pinch for a photo.',
    touch: 'Hold Walk or Up. Drag or use Left and Right to look. Tap Photo or press Space.'
  },
  'fun-space-explorer': {
    view: 'spaceExplorer', help: 'fun-space-explorer', color: '#454fb1',
    goal: 'Pilot your spacecraft through the solar system at your own pace.',
    rules: ['Your ship moves forward on its own. Steer around planets and through the asteroid belt.', 'Open Planets to set a destination and follow its marker.'],
    motion: 'Hold one hand, or both hands together, near the center of the camera. Move wide left or right to turn, and up or down to climb or dive. Return to center to fly straight.',
    touch: 'Drag the flight pad or use the arrow keys. Hold Boost or Space to speed up.'
  },
  'fun-rooftop-rescue': {
    view: 'rooftopRescue', help: 'fun-rooftop-rescue', color: '#176b58',
    goal: 'Bring at least 12 sunshine seeds to the rooftop garden.',
    rules: ['The robot moves forward on its own. Switch lanes to collect gold seeds and avoid planters.', 'Duck under low arches. If you bump into something, keep going.'],
    motion: 'Clear a little space. Stand centered with your shoulders and feet visible. Take a small step left or right to change lanes, and bend your knees to duck.',
    touch: 'Tap a lane or use Left and Right. Hold Duck, Down, or Space to duck.'
  },
  'fun-birds': {
    view: 'funBirds', help: 'fun-birds', color: '#287fa3',
    goal: 'Take pictures of birds with the matching symbol.',
    rules: ['Find a bird with the symbol shown on the flock card.', 'Each matching photo earns points. A check mark shows which birds you’ve photographed.', 'Photograph three flocks before time runs out, or choose Untimed practice in settings.'],
    motion: 'Point your index finger to move the frame. Touch your thumb and index finger together to take a photo.',
    touch: 'Tap or click a matching bird. You can also move the frame with the arrow keys and press Space for a photo.'
  },
  'fun-snake': {
    view: 'funSnake', help: 'fun-snake', color: '#4959c1',
    goal: 'Grow by collecting glowing orbs.',
    rules: ['Chain pickups to build your combo.', 'Steer away from the walls and your own tail.', 'Try the timed round or grow at your own pace in Endless mode.'],
    motion: 'Point a finger to steer. Pinch for turbo.',
    touch: 'Drag to steer or use the arrow buttons.'
  },
  'fun-snake-2d': {
    view: 'funSnake2d', help: 'fun-snake-2d', color: '#956047',
    goal: 'Grow your train or creature by collecting orbs.',
    rules: ['Collect orbs and treasures as you travel around the board.', 'Make room to turn as your tail grows.', 'Choose Endless or Timed in settings.'],
    motion: 'Point your finger toward the direction you want to go.',
    touch: 'Drag on the board or use the four arrow buttons.'
  },
  'en-trace': {
    view: 'enTrace', help: 'en-trace', color: '#6a58bb',
    goal: 'Trace one letter at a time to finish the word.',
    rules: ['Listen to the word and check the glowing guide.', 'Follow the letter path. Try again or tap Clear if you need a fresh start.', 'Try Dictation in settings when you are ready to spell from sound.'],
    motion: 'Move a hand slowly to guide the Air-Cam brush.',
    touch: 'Trace the glowing path with a finger or mouse.'
  }
} satisfies Record<string, {
  view: string;
  help: string;
  color: string;
  goal: string;
  rules: string[];
  motion: string;
  touch: string;
  microphone?: boolean;
}>;

type MotionGuide = typeof MOTION_GUIDES[keyof typeof MOTION_GUIDES];
export function getMotionGuide(id: string): MotionGuide | undefined {
  return MOTION_GUIDES[id as keyof typeof MOTION_GUIDES];
}

export function getMotionGuideByView(view: string) {
  return Object.values(MOTION_GUIDES).find((guide) => guide.view === view);
}
