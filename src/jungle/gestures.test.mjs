import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Steps, handAction } from './gestures.ts';

const pose = (left = .90, right = .90, visibility = 1) => {
  const points = Array.from({ length: 33 }, () => ({ x: .5, y: .50, visibility: 1 }));
  points[27] = { x: .44, y: left, visibility };
  points[28] = { x: .56, y: right, visibility };
  return points;
};

test('requires standing calibration and alternating feet', () => {
  const steps = new Steps();
  for (let time = 0; time < 800; time += 100) {
    assert.equal(steps.sample(pose(), time), 'calibrate');
  }
  assert.equal(steps.sample(pose(), 800), 'ready');
  assert.equal(steps.sample(pose(.80, .80), 900), 'ready');
  assert.equal(steps.sample(pose(), 1000), 'ready');
  assert.equal(steps.sample(pose(.80), 1100), 'step');
  assert.equal(steps.sample(pose(.80), 1400), 'ready');
  assert.equal(steps.sample(pose(), 1500), 'ready');
  assert.equal(steps.sample(pose(.80), 1600), 'ready');
  assert.equal(steps.sample(pose(), 1700), 'ready');
  assert.equal(steps.sample(pose(.90, .81), 1800), 'step');
  assert.equal(steps.sample(pose(.90, .81, .15), 1900), 'tracking');
  assert.equal(steps.sample(pose(), 2000), 'calibrate');
});

test('mirrors horizontal hand input and measures pinch relative to palm size', () => {
  const points = Array.from({ length: 21 }, () => ({ x: .3, y: .45 }));
  points[0] = { x: .3, y: .7 };
  points[9] = { x: .3, y: .5 };
  points[4] = { x: .31, y: .45 };
  const pinch = handAction(points, 1.33);
  assert.equal(pinch.x, .7);
  assert.ok(pinch.pinch < .31);
  assert.equal(pinch.open, false);

  for (const tip of [8, 12, 16, 20]) {
    points[tip] = { x: .3, y: .25 };
    points[tip - 2] = { x: .3, y: .48 };
  }
  assert.equal(handAction(points, 1.33).open, true);
});
