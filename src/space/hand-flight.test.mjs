import assert from 'node:assert/strict';
import { test } from 'node:test';
import { handSteering } from './hand-flight.ts';

const hand = (x, y) => Array.from({ length: 10 }, () => ({ x, y }));

test('mirrors hand displacement and sustains steering while held wide', () => {
  const left = hand(.87, .5);
  assert.equal(handSteering([left]).turn, -1);
  assert.equal(handSteering([left]).turn, -1);
  assert.equal(handSteering([hand(.12, .5)]).turn, 1);
  assert.equal(handSteering([hand(.52, .5)]).turn, 0);
});

test('uses the midpoint of two hands and supports climbing and diving', () => {
  const up = handSteering([hand(.33, .15), hand(.67, .15)]);
  assert.equal(up.turn, 0);
  assert.equal(up.climb, 1);
  assert.equal(handSteering([hand(.5, .87)]).climb, -1);
  assert.deepEqual(handSteering([]), { turn: 0, climb: 0 });
});
