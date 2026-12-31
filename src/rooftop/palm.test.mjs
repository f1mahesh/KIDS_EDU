import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isOpenPalm, playerHasOpenPalm, PalmHold } from './palm.ts';

function openHand() {
  const hand = Array.from({ length: 21 }, () => ({ x: 0, y: 0, z: 0 }));
  hand[0] = { x: 0, y: 0, z: 0 };
  hand[2] = { x: -.04, y: .02, z: 0 };
  hand[3] = { x: -.055, y: .032, z: 0 };
  hand[4] = { x: -.07, y: .044, z: 0 };
  for (const [index, x] of [[5, -.03], [9, -.01], [13, .012], [17, .032]]) {
    for (let joint = 0; joint < 4; joint++) hand[index + joint] = { x, y: .045 + joint * .02, z: 0 };
  }
  return hand;
}

test('open palm requires extended fingers and thumb near the tracked wrist', () => {
  const hand = openHand();
  assert.equal(isOpenPalm(hand), true);
  const pose = Array.from({ length: 33 }, () => ({ x: .5, y: .5, visibility: 1 }));
  const imageHand = Array.from({ length: 21 }, () => ({ x: .52, y: .51 }));
  assert.equal(playerHasOpenPalm(pose, [imageHand], [hand], 1), true);
  imageHand[0] = { x: .9, y: .9 };
  assert.equal(playerHasOpenPalm(pose, [imageHand], [hand], 1), false);
  hand[8] = { ...hand[6], z: .005 };
  assert.equal(isOpenPalm(hand), false);
});

test('hold activates once after three seconds and resets on release or stale frames', () => {
  const hold = new PalmHold();
  for (let now = 0; now < 3000; now += 100) assert.equal(hold.update(true, now).activate, false);
  assert.deepEqual(hold.update(true, 3000), { progress: 1, activate: true });
  assert.equal(hold.update(true, 3100).activate, false);
  assert.deepEqual(hold.update(false, 3400), { progress: 0, activate: false });
  assert.equal(hold.update(true, 3500).progress, 0);
  assert.equal(hold.update(true, 3900).progress, 0);
});
