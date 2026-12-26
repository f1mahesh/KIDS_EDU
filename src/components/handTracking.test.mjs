import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HandSearch, HandTracker, playerHands, tuneRearCamera } from './handTracking.ts';

function palm(x, size) {
  const points = Array.from({ length: 21 }, () => ({ x, y: .5 }));
  points[0].y += size;
  points[5].x -= size / 2;
  points[17].x += size / 2;
  return points;
}

test('rear camera prioritizes the two nearby hands regardless of the detection order', () => {
  const a = palm(.35, .17), b = palm(.65, .19);
  const people = [palm(.45, .054), palm(.55, .066)];
  const tracker = new HandTracker();
  tracker.sample([...people, a, b], 0, 1, true);
  assert.deepEqual(tracker.hands.map(h => h.palm.x), [.35, .65]);
  tracker.sample([palm(.1, .18), b, palm(.9, .17), a], 50, 1, true);
  assert.deepEqual(tracker.hands.map(h => h.palm.x), [.35, .65]);
  assert.deepEqual(playerHands([...people, a], [], 1), [a]);
  assert.deepEqual(playerHands([palm(.5, .015)], [], 1), []);
});

test('a missed pair narrows the search in either orientation, then reaching out widens it', () => {
  for (const aspect of [2, .5]) {
    const search = new HandSearch();
    const full = { x: 0, y: 0, width: 1, height: 1 };
    assert.deepEqual(search.window(aspect), full);
    search.update([], 0, aspect);
    search.update([], 50, aspect);
    const region = search.window(aspect);
    assert.ok(region.width * region.height < .6);
    assert.equal(region.x + region.width / 2, .5);
    assert.equal(region.y + region.height / 2, .5);
    const hands = [{ seen: 80, tips: [{ x: .42, y: .4 }] }, { seen: 80, tips: [{ x: .6, y: .58 }] }];
    search.update(hands, 80, aspect);
    assert.deepEqual(search.window(aspect), region);
    hands[0].tips[0] = { x: region.x, y: region.y };
    search.update(hands, 80, aspect);
    assert.deepEqual(search.window(aspect), full);
  }
});

test('a distant player can be found with a closer search before returning to the whole view', () => {
  const search = new HandSearch();
  for (let i = 0; i < 4; i++) search.update([], 40 * i, 2);
  assert.ok(search.window(2).width < .4);
  assert.ok(search.window(2).height < .7);
  search.update([], 160, 2);
  search.update([], 200, 2);
  assert.equal(search.window(2).width, 1);
});

test('a single drawing hand at the side stays in the search area', () => {
  const search = new HandSearch();
  for (let i = 0; i < 20; i++) {
    search.update([{ seen: i, tips: [{ x: .13, y: .5 }] }], i, 2);
    assert.equal(search.window(2).width, 1);
  }
});

test('continuous focus and exposure respect camera support and preserve capture constraints', async () => {
  let applied;
  const track = {
    getConstraints: () => ({ width: { ideal: 1920 }, facingMode: { exact: 'environment' } }),
    getCapabilities: () => ({ focusMode: ['continuous'], exposureMode: ['manual'] }),
    applyConstraints: options => { applied = options; }
  };
  await tuneRearCamera(track);
  assert.deepEqual(applied, { ...track.getConstraints(), advanced: [{ focusMode: 'continuous' }] });
  await tuneRearCamera({});
  await tuneRearCamera({ ...track, applyConstraints: () => Promise.reject(new Error('Unsupported')) });
});
