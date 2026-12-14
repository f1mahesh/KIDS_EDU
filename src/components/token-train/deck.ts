import type { PracticeWord, StoryAction, StoryWord } from '../../types/kidapp';

export type WordRound = { word: string; picture: string; stops: readonly [string, string] };

export function makeWordRound({ word, emoji, onset, rime }: StoryWord & Partial<Pick<PracticeWord, 'onset' | 'rime'>>, index: number): WordRound {
  const cut = onset && rime && onset + rime === word ? onset.length : Math.floor(word.length / 2);
  const split = word.slice(0, cut) === word.slice(cut) ? 1 : cut;
  const parts = [word.slice(0, split), word.slice(split)] as const;
  return { word, picture: emoji, stops: index % 2 === 1 ? [parts[1], parts[0]] : parts };
}

function article(word: string) {
  return /^[aeiou]/.test(word) ? 'an' : 'a';
}

export function openingLines(character: StoryWord, rounds: readonly WordRound[]) {
  if (rounds.length === 0) return [`Meet the ${character.word}.`];
  if (rounds.length === 1) return [`The ${character.word} looks around.`];
  const things = rounds.slice(1).map(({ word }) => `${article(word)} ${word}`);
  const lines: string[] = [];
  for (let i = 0; i < things.length; i += 3) {
    const group = things.slice(i, i + 3);
    const list = group.length === 1 ? group[0] : `${group.slice(0, -1).join(', ')} and ${group[group.length - 1]}`;
    lines.push(`${i === 0 ? `The ${character.word} sees` : 'It also sees'} ${list}.`);
  }
  return lines;
}

export function actionLine(character: StoryWord, action: string) {
  return `The ${character.word} ${action}`;
}

export function endingClue(action: StoryAction) {
  return `${action.preposition} ${article(action.place.word)}`;
}
