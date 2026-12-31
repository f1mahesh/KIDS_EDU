import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RooftopPose } from './pose.ts';

function pose({ x = .5, scale = 1, shoulderDrop = 0, hipDrop = 0, visibility = 1 } = {}) {
  const points = Array.from({ length: 33 }, () => ({ x, y: .5, visibility }));
  for (const [left, right, width, height] of [
    [11, 12, .13, .66 - shoulderDrop],
    [23, 24, .10, .37 - hipDrop],
    [27, 28, .14, 0]
  ]) {
    points[left] = { x: x - width * scale / 2, y: .9 - height * scale, visibility };
    points[right] = { x: x + width * scale / 2, y: .9 - height * scale, visibility };
  }
  return points;
}

function calibrate(tracker, scale = 1) {
  for (let time = 0; time < 400; time += 40) {
    assert.equal(tracker.sample(pose({ scale }), time).status, 'calibrating');
  }
  assert.deepEqual(tracker.sample(pose({ scale }), 400), { lane: 0, duck: false, jump: false, status: 'ready' });
}

test('steers in the mirrored camera direction and keeps a lane through small movements', () => {
  for (const scale of [1, .68]) {
    const tracker = new RooftopPose();
    calibrate(tracker, scale);
    assert.equal(tracker.sample(pose({ x: .5 - .15 * scale, scale }), 480).lane, 1);
    assert.equal(tracker.sample(pose({ x: .5 - .067 * scale, scale }), 570).lane, 1);
    assert.equal(tracker.sample(pose({ scale }), 640).lane, 0);
    assert.equal(tracker.sample(pose({ x: .5 + .15 * scale, scale }), 720).lane, -1);
  }
});

test('recognizes a crouch and ignores a bow or a brief landmark dropout', () => {
  const tracker = new RooftopPose();
  calibrate(tracker);
  assert.equal(tracker.sample(pose({ shoulderDrop: .16 }), 480).duck, false);
  assert.equal(tracker.sample(pose({ shoulderDrop: .15, hipDrop: .14 }), 560).duck, true);
  assert.deepEqual(tracker.sample(undefined, 600), { lane: 0, duck: true, jump: false, status: 'ready' });
  assert.deepEqual(tracker.sample(pose({ visibility: .2 }), 1080), { lane: 0, duck: false, jump: false, status: 'lost' });
  assert.equal(tracker.sample(pose(), 1160).status, 'lost');
  assert.deepEqual(tracker.sample(pose(), 1200), { lane: 0, duck: false, jump: false, status: 'ready' });
});

test('both visible wrists above the shoulders trigger a jump', () => {
  const tracker = new RooftopPose();
  calibrate(tracker);
  const points = pose();
  points[15] = { x: .4, y: .12, visibility: 1 };
  points[16] = { x: .6, y: .12, visibility: .2 };
  assert.equal(tracker.sample(points, 480).jump, false);
  points[16].visibility = 1;
  assert.equal(tracker.sample(points, 520).jump, true);
  assert.equal(tracker.sample(pose(), 560).jump, false);
});

test('calibration waits for a stationary centered pose', () => {
  const tracker = new RooftopPose();
  for (let time = 0; time < 1000; time += 40) {
    assert.equal(tracker.sample(pose({ x: time % 80 ? .4 : .58 }), time).status, 'calibrating');
  }
  assert.equal(tracker.sample(pose(), 1000).status, 'calibrating');
  assert.equal(tracker.sample(pose(), 1100).status, 'calibrating');
});
