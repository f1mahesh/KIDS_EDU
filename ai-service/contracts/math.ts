export const mathTopics = [
  { value: 'addition', label: 'Addition' },
  { value: 'subtraction', label: 'Subtraction' },
  { value: 'mixed', label: 'Addition and subtraction' }
] as const;

export const mathRanges = [10, 20, 100] as const;
export const mathProblemLimit = 12;

export type MathProblem = { left: number; right: number; operation: '+' | '-' };

export function mathAnswer({ left, right, operation }: MathProblem) {
  return operation === '+' ? left + right : left - right;
}
