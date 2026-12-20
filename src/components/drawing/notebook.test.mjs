import assert from 'node:assert/strict';
import { test } from 'node:test';
import { edit, fitPaper, paperPoint, readPage, savePage, standardPaper, visibleInk } from './notebook.ts';

const empty = { paper: 'Lines', history: [], redo: [] };
const pencil = { tool: 'Pencil', width: 3, points: [[5, 6, .5], [15, 8, .7]] };
const blue = { tool: 'Blue', width: 6, points: [[20, 12, .5]] };
const eraser = { ...blue, tool: 'Eraser' };

test('ink stays on the same guides on different screens and retains pen pressure', () => {
  const desktop = paperPoint(436, 255, .71, { left: 34, top: 30, width: 804, height: 450 });
  const phone = paperPoint(188, 300, .71, { left: 20, top: 206, width: 336, height: 188 });
  assert.deepEqual(desktop, phone);
  assert.deepEqual(phone, [402, 225, .71]);
});

test('fullscreen extends the paper instead of stretching existing handwriting', () => {
  const wide = fitPaper([pencil], { width: 1200, height: 500 });
  const tall = fitPaper([pencil], { width: 402, height: 600 });
  assert.deepEqual(wide, { width: 1080, height: 450 });
  assert.deepEqual(tall, { width: 804, height: 1200 });
  assert.deepEqual(fitPaper([pencil]), standardPaper);
  const point = paperPoint(300, 555, .5, { left: 0, top: 0, width: 402, height: 600 }, tall);
  const drawn = [{ ...blue, points: [point, [1020, 420, .5]] }];
  for (const size of [fitPaper(drawn), fitPaper(drawn, { width: 810, height: 320 })]) {
    assert.ok(size.width >= 1020 && size.height >= 1110);
  }
  assert.deepEqual(fitPaper([{ ...eraser, points: [point] }]), standardPaper);
});

test('paper changes preserve strokes, erasing is reversible, and a fresh stroke replaces redo', () => {
  const page = edit(edit(empty, pencil), blue);
  const erased = edit(edit(page, 'Grid'), eraser);
  assert.deepEqual(visibleInk(erased.history), [pencil, blue, eraser]);
  const undone = edit(erased, 'undo');
  assert.deepEqual(visibleInk(undone.history), [pencil, blue]);
  assert.deepEqual(edit(undone, 'redo'), erased);
  assert.deepEqual(edit(undone, pencil).redo, []);
  assert.deepEqual(empty.history, []);
});

test('Clear is reversible in the notebook and page saves isolate the visible work', () => {
  const store = new Map();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, value)
  } });
  const page = edit(edit(empty, pencil), 'Blank');
  const cleared = edit(page, 'clear');
  assert.deepEqual(visibleInk(cleared.history), []);
  assert.deepEqual(visibleInk(edit(cleared, 'undo').history), [pencil]);
  savePage('first:0', page);
  savePage('first:1', edit(cleared, blue));
  assert.deepEqual(readPage('first:0'), page);
  assert.deepEqual(readPage('first:1').history, [blue]);
  assert.deepEqual(readPage('second:0'), empty);
  store.set('broken', JSON.stringify({ paper: 'Grid', strokes: [{ ...blue, points: [] }] }));
  assert.throws(() => readPage('broken'), /Invalid notebook page/);
});
