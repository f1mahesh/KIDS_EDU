import assert from 'node:assert/strict';
import { test } from 'node:test';
import { actionLine, endingClue, makeWordRound, openingLines } from './deck.ts';

test('word rounds keep authored phonics, reverse alternate boards and separate identical chunks', () => {
  assert.deepEqual(makeWordRound({ word: 'ship', emoji: '🚢', onset: 'sh', rime: 'ip' }, 1),
    { word: 'ship', picture: '🚢', stops: ['ip', 'sh'] });
  assert.deepEqual(makeWordRound({ word: 'mama', emoji: '👩' }, 0).stops, ['m', 'ama']);
  assert.deepEqual(makeWordRound({ word: 'drum', emoji: '🥁', onset: 'd', rime: 'bad' }, 0).stops, ['dr', 'um']);
});

const duck = { word: 'duck', emoji: '🦆' };

test('the opening introduces the character and adds the words already built', () => {
  assert.deepEqual(openingLines(duck, []), ['Meet the duck.']);
  const rounds = ['duck', 'pond', 'path', 'egg', 'log', 'box'].map((word, index) => makeWordRound({ word, emoji: '' }, index));
  assert.deepEqual(openingLines(duck, rounds.slice(0, 2)), ['The duck sees a pond.']);
  assert.deepEqual(openingLines(duck, rounds), ['The duck sees a pond, a path and an egg.', 'It also sees a log and a box.']);
});

test('each action supplies the sentence and matching clue for its own ending', () => {
  const swim = { word: 'swims', preposition: 'in', place: { word: 'pond' } };
  const walk = { word: 'walks', preposition: 'on', place: { word: 'path' } };
  assert.equal(`${actionLine(duck, swim.word)} ${endingClue(swim)} ${swim.place.word}.`, 'The duck swims in a pond.');
  assert.equal(`${actionLine(duck, walk.word)} ${endingClue(walk)} ${walk.place.word}.`, 'The duck walks on a path.');
});
