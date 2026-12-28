/* Activity Catalog — Single Source of Truth for Discovery, Filtering & Smart Launch */

(function (app) {
  'use strict';

  const AGE_BANDS = [
    { id: '4-6', label: 'Ages 4–6', emoji: '🐣', short: '4–6', englishTier: 'k', mathLevel: 'easy' },
    { id: '6-8', label: 'Ages 6–8', emoji: '🚀', short: '6–8', englishTier: 'g2', mathLevel: 'medium' },
    { id: '8-10', label: 'Ages 8–10+', emoji: '👑', short: '8–10+', englishTier: 'g4_5', mathLevel: 'hard' }
  ];

  const ACTIVITIES = [
    // --- ABC & Reading ---
    {
      id: 'en-writing-notebook',
      title: 'Writing Notebook',
      shortDesc: 'Trace words or write your own with a pencil and colour pens.',
      emoji: '📓',
      category: 'english',
      group: 'build',
      style: 'touch',
      ages: ['4-6', '6-8', '8-10'],
      badge: 'Touch',
      cardClass: 'mode-en-trace',
      action: 'open-writing-notebook'
    },
    {
      id: 'en-token-train',
      title: 'Token Train',
      shortDesc: 'Build words, link an action, and finish a tiny story.',
      emoji: '🚂',
      category: 'english',
      group: 'build',
      style: 'touch',
      ages: ['4-6', '6-8', '8-10'],
      badge: 'Touch',
      cardClass: 'mode-en-builder',
      action: 'open-token-train'
    },
    {
      id: 'en-precision-trace',
      title: 'Letter Tracing',
      shortDesc: 'Follow the wide paths to draw big and small letters.',
      emoji: '✏️',
      category: 'english',
      group: 'build',
      style: 'touch',
      ages: ['4-6', '6-8', '8-10'],
      badge: 'Touch',
      cardClass: 'mode-en-trace',
      action: 'open-precision-trace'
    },
    {
      id: 'en-trace',
      title: 'Air-Trace & Letters',
      shortDesc: 'Trace letters & spell words',
      emoji: '✍️',
      category: 'english',
      group: 'build',
      style: 'touch',
      ages: ['4-6', '6-8'],
      badge: 'Touch & Air',
      cardClass: 'mode-en-trace',
      action: 'open-en-trace'
    },
    {
      id: 'en-pop',
      title: 'Phonics Bubble Pop',
      shortDesc: 'Hear a sound & pop the letter',
      emoji: '🫧',
      category: 'english',
      group: 'sound',
      style: 'ar',
      ages: ['4-6', '6-8'],
      badge: 'Sound + AR',
      cardClass: 'mode-en-pop',
      action: 'open-en-pop'
    },
    {
      id: 'en-builder',
      title: 'Word Builder Board',
      shortDesc: 'Drag letter tiles to build words',
      emoji: '🧩',
      category: 'english',
      group: 'build',
      style: 'touch',
      ages: ['4-6', '6-8', '8-10'],
      badge: 'Touch K–8',
      cardClass: 'mode-en-builder',
      action: 'open-en-builder'
    },
    {
      id: 'en-clap',
      title: 'Clap Blender',
      shortDesc: 'Clap sounds together into words',
      emoji: '👏',
      category: 'english',
      group: 'sound',
      style: 'ar',
      ages: ['4-6', '6-8'],
      badge: 'Clap AR',
      cardClass: 'mode-en-clap',
      action: 'open-en-clap'
    },
    {
      id: 'en-blaster',
      title: 'Letter Blaster',
      shortDesc: 'Swipe or tap letters in spelling order',
      emoji: '🥊',
      category: 'english',
      group: 'action',
      style: 'ar',
      ages: ['6-8', '8-10'],
      badge: 'Hand Swipe AR',
      cardClass: 'mode-en-blaster',
      action: 'open-en-blaster'
    },
    {
      id: 'en-runner',
      title: 'Phonics Runner',
      shortDesc: 'Run into the matching word gate',
      emoji: '🏃',
      category: 'english',
      group: 'action',
      style: 'ar',
      ages: ['4-6', '6-8', '8-10'],
      badge: 'Body AR',
      cardClass: 'mode-en-runner',
      action: 'open-en-runner'
    },

    // --- 123 & Math ---
    {
      id: 'math-add',
      title: 'Addition 3D',
      shortDesc: 'Join glowing 3D cube blocks',
      emoji: '➕',
      category: 'math',
      group: 'learn',
      style: 'touch',
      ages: ['4-6', '6-8', '8-10'],
      badge: '3D Blocks',
      cardClass: 'mode-add',
      action: 'start-setup',
      op: 'add'
    },
    {
      id: 'math-sub',
      title: 'Subtraction 3D',
      shortDesc: 'Pop cubes & count what is left',
      emoji: '➖',
      category: 'math',
      group: 'learn',
      style: 'touch',
      ages: ['4-6', '6-8', '8-10'],
      badge: '3D Blocks',
      cardClass: 'mode-sub',
      action: 'start-setup',
      op: 'sub'
    },
    {
      id: 'math-mul',
      title: 'Multiplication 3D',
      shortDesc: 'Build 3D cube grids & multiply',
      emoji: '✖️',
      category: 'math',
      group: 'learn',
      style: 'touch',
      ages: ['6-8', '8-10'],
      badge: '3D Grid',
      cardClass: 'mode-mul',
      action: 'start-setup',
      op: 'mul'
    },
    {
      id: 'math-tables',
      title: 'Times Tables 1–12',
      shortDesc: 'Flip 3D flashcards & table quiz',
      emoji: '🔢',
      category: 'math',
      group: 'learn',
      style: 'touch',
      ages: ['6-8', '8-10'],
      badge: 'Flashcards',
      cardClass: 'mode-tables',
      action: 'open-tables'
    },
    {
      id: 'math-magic',
      title: 'Magic Mixer Lab',
      shortDesc: 'Mix bubbles, planets & fruits',
      emoji: '🪄',
      category: 'math',
      group: 'learn',
      style: 'touch',
      ages: ['4-6', '6-8'],
      badge: 'Drag & Drop',
      cardClass: 'mode-magic',
      action: 'open-magic'
    },
    {
      id: 'math-blitz',
      title: '60s Speed Blitz',
      shortDesc: 'Beat the 60-second math clock',
      emoji: '⚡',
      category: 'math',
      group: 'learn',
      style: 'touch',
      ages: ['6-8', '8-10'],
      badge: 'Fast Quiz',
      cardClass: 'mode-arcade',
      action: 'start-arcade'
    },
    {
      id: 'math-runner',
      title: 'Number Runner AR',
      shortDesc: 'Jump, duck & pick answers',
      emoji: '🏃',
      category: 'math',
      group: 'ar',
      style: 'ar',
      ages: ['4-6', '6-8', '8-10'],
      badge: 'Body AR',
      cardClass: 'mode-runner',
      action: 'open-runner'
    },
    {
      id: 'math-snow',
      title: 'Snow Clap AR',
      shortDesc: 'Catch snow numbers & clap',
      emoji: '❄️',
      category: 'math',
      group: 'ar',
      style: 'ar',
      ages: ['4-6', '6-8'],
      badge: 'Clap AR',
      cardClass: 'mode-snow',
      action: 'open-snow'
    },
    {
      id: 'math-rock',
      title: 'Rock Blaster AR',
      shortDesc: 'Swipe or tap targets and collect gems',
      emoji: '🥊',
      category: 'math',
      group: 'ar',
      style: 'ar',
      ages: ['4-6', '6-8', '8-10'],
      badge: 'Hand Swipe AR',
      cardClass: 'mode-rock',
      action: 'open-rock'
    },
    {
      id: 'math-squirrel',
      title: 'Squirrel Bridge AR',
      shortDesc: 'Stretch both arms to build bridges',
      emoji: '🐿️',
      category: 'math',
      group: 'ar',
      style: 'ar',
      ages: ['4-6', '6-8'],
      badge: 'Stretch AR',
      cardClass: 'mode-squirrel',
      action: 'open-squirrel'
    },

    // --- Play & Stories ---
    {
      id: 'fun-color-by-number',
      title: 'Color by Number',
      shortDesc: 'Pick a crayon, then color the spaces with its number.',
      emoji: '🖍️',
      category: 'fun',
      group: 'play',
      style: 'touch',
      ages: ['4-6', '6-8', '8-10'],
      badge: 'Touch',
      cardClass: 'mode-puzzle',
      action: 'open-color-by-number'
    },
    {
      id: 'fun-crayon-club',
      title: 'Crayon Club',
      shortDesc: 'Pick a mini book to draw or color.',
      emoji: '🎨',
      category: 'fun',
      group: 'play',
      style: 'touch',
      ages: ['4-6', '6-8', '8-10'],
      badge: 'Online',
      cardClass: 'mode-puzzle',
      action: 'open-crayon-club'
    },
    {
      id: 'fun-puzzle',
      title: 'Picture Puzzle',
      shortDesc: 'Jigsaw puzzles or your own photo',
      emoji: '🖼️',
      category: 'fun',
      group: 'play',
      style: 'touch',
      ages: ['4-6', '6-8', '8-10'],
      badge: 'Jigsaw',
      cardClass: 'mode-puzzle',
      action: 'open-puzzle'
    },
    {
      id: 'fun-glow-strings',
      title: 'Glow Strings',
      shortDesc: 'Stretch five glowing strings between your fingertips.',
      emoji: '🌈',
      category: 'fun',
      group: 'play',
      style: 'ar',
      ages: ['4-6', '6-8', '8-10'],
      badge: 'Two Hands',
      cardClass: 'mode-snake',
      action: 'open-glow-strings'
    },
    {
      id: 'fun-air-drawing',
      title: 'Air Drawing',
      shortDesc: 'Paint with one finger or all ten.',
      emoji: '🎨',
      category: 'fun',
      group: 'play',
      style: 'ar',
      ages: ['4-6', '6-8', '8-10'],
      badge: '1–10 Fingers',
      cardClass: 'mode-puzzle',
      action: 'open-air-drawing'
    },
    {
      id: 'fun-boxing',
      title: 'Air Boxing',
      shortDesc: 'Punch the hanging bag in the air to test your speed and power!',
      emoji: '🥊',
      category: 'fun',
      group: 'play',
      style: 'ar',
      ages: ['4-6', '6-8', '8-10'],
      badge: 'Hand Punch',
      cardClass: 'mode-rock',
      action: 'open-boxing'
    },
    {
      id: 'fun-brick-breaker',
      title: 'Air Brick Breaker',
      shortDesc: 'Move your hand like a paddle to bounce the energy ball and smash bricks!',
      emoji: '🏓',
      category: 'fun',
      group: 'play',
      style: 'ar',
      ages: ['4-6', '6-8', '8-10'],
      badge: 'Hand Paddle',
      cardClass: 'mode-racer',
      action: 'open-brick-breaker'
    },
    {
      id: 'fun-racer',
      title: 'Apex Hand Racer',
      shortDesc: 'Tilt your hands to steer and race to the finish',
      emoji: '🏎️',
      category: 'fun',
      group: 'play',
      style: 'ar',
      ages: ['4-6', '6-8', '8-10'],
      badge: 'Hand Steer',
      cardClass: 'mode-racer',
      action: 'open-fun-racer'
    },
    {
      id: 'fun-jungle-explorer',
      title: 'Jungle Explorer',
      shortDesc: 'Walk the rainforest trail and photograph five animals',
      emoji: '🌿',
      category: 'fun',
      group: 'play',
      style: 'ar',
      ages: ['4-6', '6-8', '8-10'],
      badge: 'Camera or Touch',
      cardClass: 'mode-squirrel',
      action: 'open-jungle-explorer'
    },
    {
      id: 'fun-space-explorer',
      title: 'Space Explorer',
      shortDesc: 'Steer a spacecraft through the solar system with wide hand movements',
      emoji: '🚀',
      category: 'fun',
      group: 'play',
      style: 'ar',
      ages: ['4-6', '6-8', '8-10'],
      badge: 'Camera or Touch',
      cardClass: 'mode-racer',
      action: 'open-space-explorer'
    },
    {
      id: 'fun-rooftop-rescue',
      title: 'Rooftop Rescue',
      shortDesc: 'Sidestep and duck to help a robot collect sunshine seeds',
      emoji: '🤖',
      category: 'fun',
      group: 'play',
      style: 'ar',
      ages: ['4-6', '6-8', '8-10'],
      badge: 'Camera or Touch',
      cardClass: 'mode-squirrel',
      action: 'open-rooftop-rescue'
    },
    {
      id: 'fun-birds',
      title: 'Bird Photo Safari',
      shortDesc: 'Take pictures of birds with the matching symbol',
      emoji: '🐦',
      category: 'fun',
      group: 'play',
      style: 'ar',
      ages: ['4-6', '6-8', '8-10'],
      badge: 'Hand Gesture',
      cardClass: 'mode-bird-rally',
      action: 'open-fun-birds'
    },
    {
      id: 'fun-snake',
      title: 'Neon Snake 3D AR',
      shortDesc: 'Eat 3D orbs with snakes, trains & more in AR',
      emoji: '🐍',
      category: 'fun',
      group: 'play',
      style: 'ar',
      ages: ['4-6', '6-8', '8-10'],
      badge: '3D + AR',
      cardClass: 'mode-snake',
      action: 'open-fun-snake'
    },
    {
      id: 'fun-snake-2d',
      title: 'Snake & Train 2D',
      shortDesc: 'Top-down 2D snakes, trains, rockets & bugs',
      emoji: '🚂',
      category: 'fun',
      group: 'play',
      style: 'touch',
      ages: ['4-6', '6-8', '8-10'],
      badge: '2D Arcade',
      cardClass: 'mode-snake-2d',
      action: 'open-fun-snake-2d'
    },
    {
      id: 'fun-story',
      title: 'Little Ganesha Story',
      shortDesc: 'Interactive illustrated storybook',
      emoji: '🪷',
      category: 'fun',
      group: 'story',
      style: 'touch',
      ages: ['4-6', '6-8', '8-10'],
      badge: 'Storybook',
      cardClass: 'mode-story',
      action: 'open-story'
    }
  ];

  const ACTIVITY_BY_ID = Object.fromEntries(ACTIVITIES.map((a) => [a.id, a]));
  const AGE_BAND_BY_ID = Object.fromEntries(AGE_BANDS.map((b) => [b.id, b]));

  app.AGE_BANDS = AGE_BANDS;
  app.AGE_BAND_BY_ID = AGE_BAND_BY_ID;
  app.ACTIVITIES = ACTIVITIES;
  app.ACTIVITY_BY_ID = ACTIVITY_BY_ID;
})(window.KidApp = window.KidApp || {});
