/* Shared Creature, Train & World Catalog for 2D & 3D Snake Games */

(function (app) {
  'use strict';

  const SNAKE_SPEED_PRESETS = {
    slow: {
      label: '🐣 Chill (Ages 4–6)',
      baseSpeed: 0.105,
      speed2d: 2.35,
      turnSpeed: 0.068,
      duration: 90,
      obstacles: 0,
      shields: 99,
      wallBounce: true,
      selfSafe: true
    },
    medium: {
      label: '🚀 Arcade (Ages 6–8)',
      baseSpeed: 0.145,
      speed2d: 3.15,
      turnSpeed: 0.082,
      duration: 90,
      obstacles: 4,
      shields: 3,
      wallBounce: true,
      selfSafe: false
    },
    fast: {
      label: '⚡ Pro (Ages 8–10)',
      baseSpeed: 0.188,
      speed2d: 3.95,
      turnSpeed: 0.095,
      duration: 90,
      obstacles: 7,
      shields: 3,
      wallBounce: false,
      selfSafe: false
    }
  };

  const SNAKE_CREATURES = {
    // --- Snakes ---
    dragon: {
      label: '🐉 Emerald',
      kind: 'snake',
      head: '#10b981',
      headDark: '#065f46',
      accent: '#fde047',
      belly: '#a7f3d0',
      eye: '#fef08a',
      mode: 'dragon'
    },
    rainbow: {
      label: '🌈 Prism',
      kind: 'snake',
      head: '#ec4899',
      headDark: '#831843',
      accent: '#38bdf8',
      belly: '#fbcfe8',
      eye: '#ffffff',
      mode: 'rainbow'
    },
    cyber: {
      label: '🤖 Cyber',
      kind: 'snake',
      head: '#06b6d4',
      headDark: '#164e63',
      accent: '#f43f5e',
      belly: '#bae6fd',
      eye: '#22d3ee',
      mode: 'cyber'
    },
    candy: {
      label: '🦄 Candy',
      kind: 'snake',
      head: '#f472b6',
      headDark: '#9d174d',
      accent: '#a78bfa',
      belly: '#fde68a',
      eye: '#ffffff',
      mode: 'candy'
    },

    // --- Trains ---
    steam: {
      label: '🚂 Steam Train',
      kind: 'train',
      head: '#ef4444',
      headDark: '#991b1b',
      accent: '#fbbf24',
      belly: '#1e293b',
      eye: '#fef08a',
      mode: 'steam'
    },
    bullet: {
      label: '🚅 Bullet Train',
      kind: 'train',
      head: '#f8fafc',
      headDark: '#334155',
      accent: '#38bdf8',
      belly: '#0ea5e9',
      eye: '#22d3ee',
      mode: 'bullet'
    },

    // --- Other Fun Types ---
    caterpillar: {
      label: '🐛 Caterpillar',
      kind: 'caterpillar',
      head: '#84cc16',
      headDark: '#3f6212',
      accent: '#fb923c',
      belly: '#ecfccb',
      eye: '#ffffff',
      mode: 'caterpillar'
    },
    rocket: {
      label: '🚀 Space Train',
      kind: 'rocket',
      head: '#8b5cf6',
      headDark: '#4c1d95',
      accent: '#f472b6',
      belly: '#38bdf8',
      eye: '#fde047',
      mode: 'rocket'
    },
    dino: {
      label: '🦕 Dino',
      kind: 'dino',
      head: '#14b8a6',
      headDark: '#115e59',
      accent: '#f59e0b',
      belly: '#99f6e4',
      eye: '#fef08a',
      mode: 'dino'
    },
    shark: {
      label: '🦈 Shark',
      kind: 'shark',
      head: '#0ea5e9',
      headDark: '#075985',
      accent: '#e0f2fe',
      belly: '#bae6fd',
      eye: '#ffffff',
      mode: 'shark'
    }
  };

  const SNAKE_WORLDS = {
    cyber: {
      label: '🌌 Cyber',
      skyTop: '#050816',
      skyBot: '#1e1b4b',
      floorFill: 'rgba(15, 23, 42, 0.78)',
      arFloorFill: 'rgba(15, 23, 42, 0.36)',
      gridLine: 'rgba(56, 189, 248, 0.26)',
      wallGlow: '#22d3ee',
      wallBase: '#6366f1',
      pillarTop: '#38bdf8',
      pillarSide: '#312e81',
      boardBgA: '#090d24',
      boardBgB: '#11183c'
    },
    jungle: {
      label: '🌿 Jungle',
      skyTop: '#064e3b',
      skyBot: '#0ea5e9',
      floorFill: 'rgba(20, 83, 45, 0.82)',
      arFloorFill: 'rgba(20, 83, 45, 0.34)',
      gridLine: 'rgba(134, 239, 172, 0.26)',
      wallGlow: '#4ade80',
      wallBase: '#15803d',
      pillarTop: '#fbbf24',
      pillarSide: '#78350f',
      boardBgA: '#064e3b',
      boardBgB: '#065f46'
    },
    candy: {
      label: '🍭 Candy',
      skyTop: '#4c1d95',
      skyBot: '#f472b6',
      floorFill: 'rgba(88, 28, 135, 0.74)',
      arFloorFill: 'rgba(131, 24, 67, 0.32)',
      gridLine: 'rgba(249, 168, 212, 0.32)',
      wallGlow: '#f472b6',
      wallBase: '#a855f7',
      pillarTop: '#fbcfe8',
      pillarSide: '#be185d',
      boardBgA: '#3b0764',
      boardBgB: '#581c87'
    },
    ice: {
      label: '❄️ Crystal',
      skyTop: '#0c4a6e',
      skyBot: '#7dd3fc',
      floorFill: 'rgba(12, 74, 110, 0.76)',
      arFloorFill: 'rgba(14, 116, 144, 0.34)',
      gridLine: 'rgba(186, 230, 253, 0.34)',
      wallGlow: '#7dd3fc',
      wallBase: '#0284c7',
      pillarTop: '#e0f2fe',
      pillarSide: '#0369a1',
      boardBgA: '#082f49',
      boardBgB: '#0c4a6e'
    }
  };

  function getCreatureSegmentStyle(idx, creature, tick = 0) {
    if (creature.mode === 'rainbow') {
      const hue = (idx * 24 + tick * 2) % 360;
      return {
        top: `hsl(${hue}, 92%, 62%)`,
        bot: `hsl(${hue}, 82%, 34%)`,
        glow: `hsl(${hue}, 95%, 65%)`
      };
    }
    if (creature.mode === 'cyber') {
      const alt = idx % 2 === 0;
      return {
        top: alt ? '#22d3ee' : '#1e293b',
        bot: alt ? '#0e7490' : '#0f172a',
        glow: alt ? '#38bdf8' : '#f43f5e'
      };
    }
    if (creature.mode === 'candy') {
      const cols = [
        ['#f472b6', '#be185d'],
        ['#a78bfa', '#6d28d9'],
        ['#34d399', '#047857'],
        ['#fde047', '#ca8a04']
      ];
      const pair = cols[idx % cols.length];
      return { top: pair[0], bot: pair[1], glow: pair[0] };
    }
    if (creature.mode === 'steam') {
      const cars = [
        ['#38bdf8', '#0369a1'],
        ['#fbbf24', '#b45309'],
        ['#34d399', '#047857'],
        ['#f472b6', '#be185d'],
        ['#a78bfa', '#6d28d9']
      ];
      const pair = cars[idx % cars.length];
      return { top: pair[0], bot: pair[1], glow: '#fde047' };
    }
    if (creature.mode === 'bullet') {
      const alt = idx % 2 === 0;
      return {
        top: alt ? '#f8fafc' : '#e2e8f0',
        bot: '#475569',
        glow: '#38bdf8'
      };
    }
    if (creature.mode === 'caterpillar') {
      const alt = idx % 2 === 0;
      return {
        top: alt ? '#a3e635' : '#65a30d',
        bot: '#365314',
        glow: '#fde047'
      };
    }
    if (creature.mode === 'rocket') {
      const pods = [
        ['#38bdf8', '#0369a1'],
        ['#f472b6', '#be185d'],
        ['#fbbf24', '#b45309'],
        ['#a78bfa', '#5b21b6']
      ];
      const pair = pods[idx % pods.length];
      return { top: pair[0], bot: pair[1], glow: pair[0] };
    }
    if (creature.mode === 'dino') {
      const alt = idx % 2 === 0;
      return {
        top: alt ? '#2dd4bf' : '#0d9488',
        bot: '#115e59',
        glow: '#fbbf24'
      };
    }
    if (creature.mode === 'shark') {
      const alt = idx % 2 === 0;
      return {
        top: alt ? '#38bdf8' : '#0284c7',
        bot: '#0c4a6e',
        glow: '#bae6fd'
      };
    }
    const alt = idx % 3 === 0;
    return {
      top: alt ? '#34d399' : creature.head,
      bot: creature.headDark,
      glow: alt ? '#fde047' : '#10b981'
    };
  }

  app.SNAKE_SPEED_PRESETS = SNAKE_SPEED_PRESETS;
  app.SNAKE_CREATURES = SNAKE_CREATURES;
  app.SNAKE_WORLDS = SNAKE_WORLDS;
  app.getCreatureSegmentStyle = getCreatureSegmentStyle;
})(window.KidApp = window.KidApp || {});
