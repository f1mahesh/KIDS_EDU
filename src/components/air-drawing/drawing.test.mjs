import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HandTracker, raisedFingers } from '../handTracking.ts';
import { Drawing, drawingTips } from './drawing.ts';

function hand(mask, mirrored = false) {
  const points = [[.25, .8], [.29, .7], [.33, .64]];
  points.push(...(mask & 1 ? [[.38, .61], [.44, .58]] : [[.28, .58], [.22, .55]]));
  for (let i = 1; i <= 4; i++) {
    const x = .4 - .06 * i;
    const open = mask & (1 << i);
    points.push([x, .52], [x, .4], [x, open ? .3 : .48], [x, open ? .21 : .58]);
  }
  return points.map(([x, y]) => ({ x: mirrored ? 1 - x : x, y }));
}

test('any subset of the five fingers draws on either hand, including a sideways hand', () => {
  for (let mask = 0; mask < 32; mask++) {
    const expected = [0, 1, 2, 3, 4].map(i => Boolean(mask & (1 << i)));
    for (const mirror of [false, true]) {
      const points = hand(mask, mirror);
      assert.deepEqual(raisedFingers(points), expected);
      assert.deepEqual(raisedFingers(points.map(({ x, y }) => ({ x: y, y: 1 - x }))), expected);
    }
  }
});

test('independent camera brushes follow both hands through order changes, folds and loss', () => {
  const tracker = new HandTracker();
  const board = new Drawing();
  const tips = (time, limit = 10) => drawingTips(tracker.hands, time, limit, board.pens);
  tracker.sample([hand(31, true), hand(31)], 0);
  assert.equal(tips(0).size, 10);
  assert.equal(tips(0, 5).size, 5);
  assert.deepEqual([...tips(0, 1).keys()], [1]);
  board.move(9, tips(0).get(9), true);
  tracker.sample([hand(17), hand(6, true)], 45);
  assert.deepEqual([...tips(45).keys()].sort(), [1, 2, 5, 9]);
  assert.deepEqual([...tips(45, 1).keys()], [9]);
  tracker.sample([hand(0), hand(0, true)], 85);
  assert.equal(tips(85).size, 0);
  tracker.sample([hand(31)], 150);
  assert.equal(tips(150).size, 5);
  assert.equal(tips(260).size, 0);
});

test('a single hand crossing the screen does not leave a second brush behind', () => {
  const tracker = new HandTracker();
  for (let i = 0; i <= 8; i++) {
    const points = hand(2).map(({ x, y }) => ({ x: x - .2 + i * .08, y }));
    tracker.sample([points], i * 40);
    assert.equal(tracker.hands.filter(Boolean).length, 1);
  }
});

test('ten touches keep independent strokes and Undo restores a cleared drawing', () => {
  const board = new Drawing();
  const first = Array.from({ length: 10 }, (_, i) => board.move(i, { x: i / 10, y: .2 }));
  assert.equal(new Set(first.map(mark => mark.color)).size, 10);
  assert.equal(board.move(10, { x: 1, y: .4 }), undefined);
  for (let i = 9; i >= 0; i--) {
    const next = board.move(i, { x: i / 10, y: .45 });
    assert.deepEqual(next.from, first[i].to);
    assert.equal(next.color, first[i].color);
    board.pens.delete(i);
  }
  board.clear();
  assert.ok(board.empty);
  board.replay(assert.fail);
  board.undo();
  const marks = [];
  board.replay(mark => marks.push(mark));
  assert.equal(marks.length, 20);
  board.undo();
  assert.ok(board.empty && !board.canUndo);
});

test('camera jitter and pauses do not paint, and large jumps start new strokes', () => {
  const board = new Drawing();
  board.limit = 1;
  board.move(2, { x: .2, y: .5 }, true);
  assert.equal(board.move(3, { x: .5, y: .6 }, true), undefined);
  assert.equal(board.move(2, { x: .201, y: .5 }, true), undefined);
  const jump = board.move(2, { x: .85, y: .45 }, true);
  assert.deepEqual(jump.from, jump.to);
  board.paused = true;
  assert.equal(board.move(2, { x: .83, y: .4 }, true), undefined);
});
