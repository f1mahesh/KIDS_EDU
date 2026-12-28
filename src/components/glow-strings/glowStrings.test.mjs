import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { cameraCrop, HandTracker, isFist, SceneGesture, trackHands } from '../handTracking.ts';
import { fingers, GlowString, grab } from './strings.ts';
import { Round } from './challenges.ts';
import { instruments, pitch, sampleFor } from './music.ts';

const hand = x => Array.from({ length: 21 }, (_, i) => ({ x, y: i / 25 }));

test('Simple Stretch has no challenge, pluck, wave or rebound after release', () => {
  const round = new Round();
  round.start('Simple Stretch');
  assert.ok(round.simple);
  assert.equal(round.total, 0);
  assert.doesNotMatch(round.hint(false), /pluck/);
  const string = new GlowString();
  string.reset(2, 800, 440);
  string.excite(.5, 1, 440);
  string.stretch();
  assert.equal(string.waves.length, 0);
  const middle = string.nodes[12];
  const rest = middle.y;
  const held = grab([string], middle);
  assert.equal(held.node, middle);
  held.node.y += 100;
  string.stretch();
  for (const i of [6, 18]) assert.ok(Math.abs(string.nodes[i].y - (rest + 50)) < 1e-8);
  held.node.held = false;
  string.stretch();
  assert.ok(string.nodes.every(p => p.y === rest && p.vx === 0 && p.vy === 0));
  round.start('Free Play');
  assert.equal(round.simple, false);
});

test('Simple Stretch keeps both rear-camera hands through a brief loss and a change of scale', () => {
  const tracker = new HandTracker();
  const left = hand(.75), right = hand(.25);
  tracker.sample([left, right], 0, 1, true, true);
  tracker.sample([right], 325, 1, true, true);
  assert.ok(tracker.hands[0]);
  const smaller = left.map(p => ({ x: p.x, y: left[9].y + (p.y - left[9].y) * .25 }));
  smaller[8].x = .63;
  tracker.sample([right, smaller], 410, 1, true, true);
  assert.equal(tracker.hands[0].seen, 410);
  assert.equal(tracker.hands[0].tips[1].x, .37);
  tracker.sample([right], 950, 1, true, true);
  assert.equal(tracker.hands[0], undefined);
  assert.equal(tracker.hands[1].tips.length, 5);
  tracker.sample([], 1500, 1, true, true);
  assert.deepEqual(tracker.hands, [undefined, undefined]);
});

test('all five mirrored fingertip pairs stay attached when detector order changes', () => {
  const tracker = new HandTracker();
  const left = hand(.75), right = hand(.25);
  tracker.sample([right, left], 0);
  assert.deepEqual(tracker.hands[0].tips, [4, 8, 12, 16, 20].map(i => ({ x: .25, y: i / 25 })));
  assert.deepEqual(tracker.hands[1].tips, [4, 8, 12, 16, 20].map(i => ({ x: .75, y: i / 25 })));
  left[16].x = .55;
  tracker.sample([left, right], 50);
  assert.equal(tracker.hands[0].tips[3].x, 1 - .55);
  assert.equal(tracker.hands[0].tips[2].x, .25);
  assert.equal(tracker.hands[1].tips[3].x, .75);
  tracker.sample([right], 160);
  assert.ok(tracker.hands[0]);
  tracker.sample([right], 300);
  assert.equal(tracker.hands[0], undefined);
  assert.ok(tracker.hands[1]);
  tracker.sample([], 550);
  assert.deepEqual(tracker.hands, [undefined, undefined]);
});

test('hand recognition sees exactly the visible full-screen camera crop in either orientation', () => {
  assert.deepEqual(cameraCrop(640, 480, 400, 800, 1), { x: 200, y: 0, width: 240, height: 480 });
  assert.deepEqual(cameraCrop(640, 480, 1200, 600, 1), { x: 0, y: 80, width: 640, height: 320 });
  assert.deepEqual(cameraCrop(1920, 1080, 1280, 720, 2), { x: 480, y: 270, width: 960, height: 540 });
});

test('leaving while hand tracking loads releases both the stream and the late model', async () => {
  const controller = new AbortController();
  const stream = new EventTarget();
  let stopped = false, closed = false;
  stream.stop = () => { stopped = true; };
  const video = { play: async () => {} };
  const model = Promise.withResolvers();
  const started = Promise.withResolvers();
  trackHands({
    openMotionCamera: async () => ({ getTracks: () => [stream], getVideoTracks: () => [stream] }),
    createHandLandmarker(count) {
      started.resolve(count);
      return model.promise;
    }
  }, video, controller.signal, assert.fail);
  assert.equal(await started.promise, 2);
  controller.abort();
  assert.equal(stopped, true);
  assert.equal(video.srcObject, null);
  model.resolve({ close() { closed = true; } });
  await model.promise;
  assert.equal(closed, true);
});

test('ten touches can pin all ends independently, then reset and play again', () => {
  const strings = fingers.map((_, i) => {
    const string = new GlowString();
    string.reset(i, 800, 400);
    return string;
  });
  const ends = strings.flatMap(string => string.ends);
  const grabs = ends.map(point => grab(strings, point));
  assert.equal(new Set(grabs.map(g => g.node)).size, 10);
  grabs.forEach(({ node }, i) => { node.y = 25 + 30 * i; });
  strings.forEach(string => string.advance(.05, 800, 400, false));
  ends.forEach((end, i) => assert.equal(end.y, 25 + i * 30));
  strings.forEach((string, i) => string.reset(i, 800, 400));
  assert.ok(ends.every(end => !end.held));
  assert.equal(grab(strings, ends[0]).node, ends[0]);
});

test('a pluck between simulation points registers on a wide display', () => {
  const string = new GlowString();
  string.reset(2, 3840, 1600);
  const [a, b] = string.nodes.slice(11, 13);
  assert.ok(grab([string], { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }));
  assert.equal(grab([string], { x: a.x, y: a.y + 200 }), undefined);
});

test('stretching reduces sag and a plucked string rebounds and settles between its pins', () => {
  const string = new GlowString();
  string.reset(0, 800, 400);
  const middle = string.nodes[12];
  const original = middle.y;
  const tension = string.tension;
  string.ends[0].x = 30;
  string.ends[1].x = 770;
  string.advance(0, 800, 400, true);
  assert.ok(string.tension > tension);
  assert.ok(middle.y < original);
  const rest = middle.y;
  const held = grab([string], middle);
  held.node.y += 140;
  string.advance(.05, 800, 400, true);
  assert.equal(middle.y, rest + 140);
  held.node.held = false;
  let rebounded = false;
  for (let i = 0; i < 150; i++) {
    string.advance(1 / 60, 800, 400, false);
    if (middle.y < rest - 1) rebounded = true;
  }
  assert.ok(rebounded);
  assert.ok(Math.abs(middle.y - rest) < .1);
  assert.deepEqual(string.ends.map(p => p.x), [30, 770]);
});

test('a held fist gesture changes scenes once and must be released before repeating', () => {
  const points = hand(.3);
  points[0].y = .9;
  for (const i of [8, 12, 16, 20]) {
    points[i - 3].y = .6;
    points[i].y = .2;
  }
  assert.equal(isFist(points), false);
  points[8].y = .7;
  assert.equal(isFist(points), false);
  for (const i of [12, 16, 20]) points[i].y = .7;
  assert.equal(isFist(points), true);
  const gesture = new SceneGesture();
  assert.equal(gesture.update(true, 0), false);
  assert.equal(gesture.update(false, 550), false);
  assert.equal(gesture.update(true, 600), false);
  assert.equal(gesture.update(true, 1300), true);
  assert.equal(gesture.update(true, 3000), false);
  gesture.update(false, 3200);
  gesture.update(true, 3400);
  assert.equal(gesture.update(true, 4100), true);
});

test('tension raises five distinct pitches and a pulse travels, reflects and fades', () => {
  assert.equal(new Set(fingers.map((_, i) => pitch(i, .5))).size, 5);
  fingers.forEach((_, i) => assert.ok(pitch(i, .85) > pitch(i, .25)));
  const string = new GlowString();
  string.reset(2, 800, 400);
  string.excite(0, 1, 400);
  assert.equal(string.waves.length, 1);
  let reflected = false;
  for (let i = 0; i < 150; i++) {
    string.advance(1 / 60, 800, 400, false);
    if (string.waves[0]?.direction === -1) reflected = true;
  }
  assert.ok(reflected);
  assert.equal(string.waves.length, 0);
  string.excite(.5, 1, 400);
  assert.equal(string.waves.length, 2);
  string.advance(.05, 800, 400, true);
  assert.equal(string.waves.length, 0);
});

test('every instrument has audible recordings close to all five strings across the stretch range', () => {
  const recordings = new Set();
  for (const instrument of instruments) {
    for (const i of fingers.keys()) {
      for (const tension of [0, .25, .5, .75, 1]) {
        const { file, root, hz } = sampleFor(instrument, i, tension);
        assert.ok(hz / root > .6 && hz / root < 1.4, file);
        recordings.add(file);
      }
    }
  }
  assert.equal(recordings.size, 11);
  for (const file of recordings) {
    const wav = readFileSync(new URL('../../../public/glow-strings/' + file + '.wav', import.meta.url));
    assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
    assert.equal(wav.readUInt32LE(24), 24000);
    assert.equal(wav.readUInt16LE(34), 16);
    // Check the first quarter second so leading silence cannot swallow short plucks.
    let power = 0;
    for (let i = 0; i < 6000; i++) power += (wav.readInt16LE(44 + 2 * i) / 32768) ** 2;
    assert.ok(Math.sqrt(power / 6000) > .05, file);
  }
});

test('gravity follows the tilt and can reach each ring on a wide or tall screen', () => {
  for (const [width, height] of [[1100, 500], [700, 195], [350, 650]]) {
    const round = new Round();
    round.start('Gravity Ball');
    const string = new GlowString();
    string.reset(2, width, height);
    const frame = { x: 0, y: 0, width, height };
    const tick = () => {
      string.advance(1 / 60, width, height, false);
      return round.update(1 / 60, string, frame, 16, false);
    };
    for (let i = 0; i < 150; i++) tick();
    assert.equal(round.score, 0);
    for (const [i, y] of [.24, .72, .24].entries()) {
      string.ends[0].y = height * y;
      for (let j = 0; j < 300; j++) if (tick()) break;
      assert.equal(round.score, i + 1);
    }
    assert.ok(round.complete);
    round.start('Gravity Ball');
    assert.equal(round.ball, .5);
    assert.equal(round.score, 0);
  }
});

test('star targets require a matching string and cycle through all five fingers', () => {
  const frame = { x: 100, y: 50, width: 640, height: 480 };
  const round = new Round();
  round.start('Star Catcher');
  const strings = fingers.map((_, i) => {
    const string = new GlowString();
    string.reset(i, frame.width, frame.height);
    string.nodes.forEach(p => { p.x += frame.x; p.y += frame.y; });
    return string;
  });
  const tick = () => round.update(.05, strings[round.finger], frame, 18, true);
  const order = new Set();
  for (let i = 0; i < 5; i++) {
    const active = round.finger;
    order.add(active);
    for (let j = 0; j < 20; j++) assert.equal(tick(), false);
    const other = strings[(active + 1) % 5].nodes[12];
    const old = { ...other };
    Object.assign(other, round.star);
    assert.equal(tick(), false);
    Object.assign(other, old);
    Object.assign(strings[active].nodes[12], round.star);
    assert.equal(tick(), true);
  }
  assert.equal(order.size, 5);
  assert.ok(round.complete);
  assert.equal(tick(), false);
  round.start('Free Play');
  assert.equal(round.score, 0);
  assert.equal(round.star, undefined);
});
