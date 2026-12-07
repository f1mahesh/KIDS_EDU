export const neighborLevels = [1, 2, 3] as const;
export type NeighborLevel = typeof neighborLevels[number];
export const neighborLimits = { 1: 5, 2: 10, 3: 20 } as const;
export const neighborMoves = ['practice', 'visual', 'stretch'] as const;

export type NeighborPuzzle = {
  given: number;
  total: number;
  level: NeighborLevel;
  visual: boolean;
};

export type NeighborAttempt = {
  puzzle: NeighborPuzzle;
  answer: number;
  usedHint: boolean;
  missed: boolean;
};

export function neighborAnswer({ total, given }: NeighborPuzzle) {
  return total - given;
}

export function makeNeighborPuzzle(level: NeighborLevel, visual: boolean, recent: NeighborPuzzle[] = []): NeighborPuzzle {
  const available: NeighborPuzzle[] = [];
  const minimum = level === 1 ? 3 : level === 2 ? 6 : 11;
  for (let total = minimum; total <= neighborLimits[level]; total += 1) {
    for (let given = 1; given < total; given += 1) available.push({ given, total, level, visual });
  }
  const fresh = available.filter((puzzle) => !recent.some(({ given, total }) => given === puzzle.given && total === puzzle.total));
  const choices = fresh.length ? fresh : available;
  return choices[Math.floor(Math.random() * choices.length)];
}

export function isNeighborPuzzle(value: unknown): value is NeighborPuzzle {
  if (!value || typeof value !== 'object') return false;
  const { total, given, level, visual } = value as NeighborPuzzle;
  return neighborLevels.includes(level) && typeof visual === 'boolean' && Number.isInteger(total) &&
    total >= 3 && total <= neighborLimits[level] && Number.isInteger(given) && given >= 1 && given < total;
}
