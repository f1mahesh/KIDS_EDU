import type { KidAppBridge, PracticeWord, StoryWord } from '../types/kidapp';

export const firstGames = {
  count: { name: 'Count Apples', color: 'mint', prompt: 'How many apples? Tap a number.' },
  letters: { name: 'Match Letters', color: 'violet', prompt: 'Tap the same letter.' },
  match: { name: 'Match Pictures', color: 'coral', prompt: 'Tap the same picture.' }
} as const;

export type FirstGame = keyof typeof firstGames;
export const roundCount = 5;

const numbers = [
  [2, 1, 2, 3], [4, 4, 2, 3], [3, 1, 4, 3], [1, 3, 1, 5], [5, 5, 4, 2]
];
const letters = [
  ['A', 'M', 'A', 'S', 'Look for two sloping lines with a bar across.'],
  ['B', 'B', 'D', 'P', 'Look for two bumps on the right.'],
  ['S', 'C', 'A', 'S', 'Follow the two curves, like a snake.'],
  ['M', 'N', 'M', 'T', 'Look for a V between two tall lines.'],
  ['T', 'T', 'L', 'H', 'Look for a bar across the top.']
];
const pictures: StoryWord[] = [
  { word: 'butterfly', emoji: '🦋' }, { word: 'fish', emoji: '🐟' }, { word: 'bird', emoji: '🐦' },
  { word: 'apple', emoji: '🍎' }, { word: 'cat', emoji: '🐱' }, { word: 'bus', emoji: '🚌' }
];

function pictureChoices(index: number, library?: KidAppBridge['Vocabulary']) {
  const accepts = ({ word, emoji }: PracticeWord) => Boolean(emoji && emoji !== '📖' && word.length >= 3 && word.length <= 7);
  // Start with the butterfly on the cover. The offline pictures also cover sparse word lists.
  const target = library?.take(1, { accepts })[0] ?? pictures[index % pictures.length];
  const candidates = new Map(library?.pool().filter(entry => accepts(entry) && entry.emoji !== target.emoji && entry.word !== target.word)
    .map(entry => [entry.emoji, entry]));
  const others: StoryWord[] = library?.take(2, { candidates: [...candidates.values()], record: false }) ?? [];
  const choices = [target, ...others];
  for (const item of pictures) {
    if (choices.length === 3) break;
    if (choices.every(choice => item.emoji !== choice.emoji && item.word !== choice.word)) choices.push(item);
  }
  return choices;
}

export function makeRound(game: FirstGame, step: number, replay: number, library?: KidAppBridge['Vocabulary']) {
  const index = (step + replay) % roundCount;
  const [count, ...numbersToPick] = numbers[index];
  const [letter, left, middle, right, clue] = letters[index];
  const pear = step === roundCount - 1;
  const fruit = pear ? 'pear' : 'apple';
  const matches = game === 'match' ? pictureChoices(step + replay, library) : [];
  const target = game === 'count' ? String(count) : game === 'letters' ? letter : matches[0].emoji;
  const choices = game === 'count' ? numbersToPick.map(String) : game === 'letters' ? [left, middle, right] : matches.map(item => item.emoji);
  const shift = game === 'match' ? Math.floor(Math.random() * 3) : replay % 3;
  const nameOf = (value: string) => matches.find(item => item.emoji === value)?.word ?? value;
  const prompt = game === 'count' ? (pear ? 'How many pears? Tap a number.' : firstGames.count.prompt)
    : game === 'letters' ? `Find the letter ${letter}.` : `Find the ${nameOf(target)}.`;

  function hint(picked: string, marks: number) {
    if (game === 'letters') return (picked ? `You chose ${picked}. ` : '') + clue;
    if (game === 'match') return picked
      ? `That’s the ${nameOf(picked)}. Look for the ${nameOf(target)}.` : 'Look at the shape. Which picture is the same?';
    if (!marks) return `Tap each ${fruit} once to count it.`;
    if (marks < count) return `Tap the ${fruit}${count - marks === 1 ? '' : 's'} with no mark.`;
    return 'All marked! Find the last number you counted.';
  }
  const success = game === 'count' ? `${count} ${fruit}${count === 1 ? '' : 's'} in all!`
    : game === 'letters' ? `Both letters are ${letter}!` : `You matched the ${nameOf(target)}!`;

  return { target, choices: choices.slice(shift).concat(choices.slice(0, shift)), nameOf, prompt, hint, success, fruit, count };
}
