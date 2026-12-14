import assert from 'node:assert/strict';
import { test } from 'node:test';
import { advanceTrace } from './traceProgress.ts';

const point = (x, y = 0) => ({ x, y });
const line = Array.from({ length: 26 }, (_, i) => point(i * 4));

test('a wobbly stroke can finish near the ring', () => {
  const halfway = advanceTrace(line, 0, point(0, 10), point(52, -13));
  assert.ok(halfway >= 12);
  assert.equal(advanceTrace(line, halfway, point(52, -13), point(92, 8)), line.length - 1);
});

test('wandering off the path keeps the last checkpoint and lets the player resume', () => {
  const checkpoint = advanceTrace(line, 0, point(0), point(44));
  assert.equal(advanceTrace(line, checkpoint, point(44), point(44, 55)), checkpoint);
  assert.equal(advanceTrace(line, checkpoint, point(44, 8), point(100, 10)), line.length - 1);
});

test('a short movement across a loop cannot skip to its end', () => {
  const loop = [
    ...line, ...line.slice(1).map(({ x }) => point(100, x)),
    ...line.slice(1).map(({ x }) => point(100 - x, 100)),
    ...line.slice(1).map(({ x }) => point(0, 100 - x))
  ];
  assert.equal(advanceTrace(loop, 0, point(0), point(0, 12)), 0);
});
