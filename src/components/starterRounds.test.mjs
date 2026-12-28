import assert from 'node:assert/strict';
import test from 'node:test';
import { firstGames, makeRound, roundCount } from './starterRounds.ts';

test('every starter and replay has three different, named choices with a single match', () => {
  for (const game of Object.keys(firstGames)) {
    for (let replay = 0; replay < 6; replay++) {
      for (let step = 0; step < roundCount; step++) {
        const { target, choices, nameOf, success } = makeRound(game, step, replay);
        assert.equal(choices.length, 3);
        assert.equal(new Set(choices.map(nameOf)).size, 3);
        assert.ok(choices.includes(target));
        assert.ok(success.includes(nameOf(target)));
      }
    }
    assert.notEqual(makeRound(game, 0, 0).target, makeRound(game, 0, 1).target);
  }
});

test('counting clues follow the marks, with a new object on the last turn', () => {
  const round = makeRound('count', 0, 0);
  assert.equal(round.hint('1', 0), 'Tap each apple once to count it.');
  assert.equal(round.hint('1', 1), 'Tap the apple with no mark.');
  assert.match(round.hint('3', 2), /last number/);
  assert.equal(makeRound('count', 3, 0).success, '1 apple in all!');
  const last = makeRound('count', roundCount - 1, 0);
  assert.match(last.prompt, /pears/);
  assert.equal(last.hint('4', 2), 'Tap the pears with no mark.');
});

test('letter hints use shape and identify the actual attempt', () => {
  const round = makeRound('letters', 1, 0);
  assert.equal(round.hint('D', 0), 'You chose D. Look for two bumps on the right.');
  assert.equal(round.hint('', 0), 'Look for two bumps on the right.');
});

test('picture hints identify both choices, even with a sparse vocabulary', () => {
  const round = makeRound('match', 0, 0);
  assert.equal(round.hint('🐟', 0), 'That’s the fish. Look for the butterfly.');
  const cat = { word: 'cat', emoji: '🐱' };
  const library = {
    pool: () => [cat, { ...cat, word: 'kitten' }, { emoji: '📖', word: 'book' }],
    take: (amount, options) => (options.candidates ?? [cat]).slice(0, amount)
  };
  const sparse = makeRound('match', 1, 0, library);
  assert.equal(sparse.target, '🐱');
  assert.equal(new Set(sparse.choices).size, 3);
  assert.ok(!sparse.choices.includes('📖'));
  assert.equal(sparse.success, 'You matched the cat!');
});
