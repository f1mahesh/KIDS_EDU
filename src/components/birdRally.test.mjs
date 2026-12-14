import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const gameScript = readFileSync(new URL('../../public/legacy/games/bird-rally-game.js', import.meta.url), 'utf8');
const noop = () => {};

function makeGame() {
  const listeners = new Map();
  const window = {
    addEventListener: noop,
    KidApp: {
      AudioEngine: { pop: noop, flip: noop, correct: noop },
      BIRD_RALLY_SPECIES: [{ name: 'Sunwing' }, { name: 'Rainwing' }, { name: 'Leafwing' }],
      BirdRallyScene: class {
        width = 1000;
        height = 500;
        birdRadius() { return 30; }
      },
      isMotionPaused: () => false
    }
  };
  runInNewContext(gameScript, { window, document: { hidden: false } });
  const canvas = {
    addEventListener: (type, callback) => listeners.set(type, callback),
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1000, height: 500 }),
    focus: noop
  };
  const game = new window.KidApp.BirdRallyGame({
    canvas, video: {}, onScore: noop, onNotice: noop
  });
  game.clock = 0;
  game.phase = 'play';
  game.resetRound();
  const tap = (bird) => listeners.get('pointerdown')({
    button: 0, isPrimary: true, clientX: bird.x * 1000, clientY: bird.y * 500
  });
  return { game, tap };
}

test('a matching photo scores once and the photographed bird keeps flying', () => {
  const { game, tap } = makeGame();
  const [match, other] = game.birds;
  tap(other);
  assert.equal(other.photographed, false);
  assert.equal(game.score, 0);
  game.play(0.25);
  tap(match);
  assert.equal(match.photographed, true);
  assert.equal(game.score, 100);
  const before = match.x;
  game.play(0.25);
  assert.ok(match.x > before);
  tap(match);
  assert.equal(game.score, 100);
});

test('the camera gesture takes one photo per pinch and resets after tracking is lost', () => {
  const { game } = makeGame();
  const hand = (gap) => {
    const points = Array.from({ length: 21 }, () => ({ x: 0.45, y: 0.45 }));
    points[0].y = 0.65;
    points[4].x += gap;
    return points;
  };
  const sample = (gap, time) => game.trigger.sample(hand(gap), null, 1, time, true).takePhoto;
  assert.equal(sample(0.15, 0), false);
  assert.equal(sample(0.02, 50), true);
  assert.equal(sample(0.02, 100), false);
  assert.equal(sample(0.15, 150), false);
  assert.equal(sample(0.02, 200), true);
  assert.equal(sample(0.15, 250), false);
  assert.equal(sample(0.02, 450), false);
});
