import type { Worksheet } from './colouring.ts';
import type { MathProblem } from './math.ts';

export type TokenUsage = { input?: number; output?: number; total?: number };
export type ModelTask = 'planning' | 'drawing' | 'image' | 'review' | 'moderation' | 'math' | 'math-draft';
export type ModelRequest = {
  step: number;
  provider: string;
  model: string;
  task: ModelTask;
  url: string;
  body: unknown;
};
export type RequestReviewEvent =
  | { type: 'template'; session: string; templates: { title: string; prompt: string }[] }
  | { type: 'request'; request: ModelRequest }
  | { type: 'usage'; step: number; usage: TokenUsage | null }
  | { type: 'output'; step: number; text: string; truncated: boolean }
  | { type: 'notice'; message: string }
  | { type: 'result'; images: Worksheet[] }
  | { type: 'math-result'; questions: MathProblem[] }
  | { type: 'error'; error: string };
