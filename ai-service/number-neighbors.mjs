import { readFile } from 'node:fs/promises';
import { isNeighborPuzzle, makeNeighborPuzzle, neighborAnswer, neighborLevels, neighborMoves } from './contracts/number-neighbors.ts';
import { ActivityError } from './errors.mjs';
import { chat } from './planning.mjs';

// JSON is a subset of HOCON. This policy needs only a single model call.
const policy = JSON.parse(await readFile(new URL('./number-neighbors.hocon', import.meta.url), 'utf8'));
export const neighborTimeoutMs = policy.max_execution_seconds * 1000;

export function validateNeighborAttempts(history) {
  const invalid = () => new ActivityError(400, 'Send a valid Number Neighbors attempt.');
  if (!Array.isArray(history) || !history.length || history.length > policy.recent_attempts) throw invalid();
  return history.map((item) => {
    const { puzzle, answer, usedHint, missed } = item ?? {};
    if (!isNeighborPuzzle(puzzle) || !Number.isInteger(answer) || answer < 0 || answer > 40 ||
        typeof usedHint !== 'boolean' || typeof missed !== 'boolean') throw invalid();
    const { given, total, level, visual } = puzzle;
    return { puzzle: { given, total, level, visual }, answer, usedHint, missed, correct: answer === neighborAnswer(puzzle) };
  });
}

export async function nextNeighborPuzzle(provider, attempts, signal) {
  const latest = attempts.at(-1);
  const currentLevel = latest.puzzle.level;
  const reply = await chat(provider, policy.instructions, { attempts }, signal, 'number-neighbors');
  let decision;
  try {
    decision = JSON.parse(reply.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i, '$1'));
  } catch {
    throw new ActivityError(502, 'The tutor did not return a valid teaching move.');
  }
  const { level, move } = decision ?? {};
  const needsSupport = !latest.correct || latest.missed || latest.usedHint;
  if (!neighborLevels.includes(level) || !neighborMoves.includes(move) ||
      (move === 'stretch' && (needsSupport || latest.puzzle.visual || level !== currentLevel + 1)) ||
      (move === 'practice' && level !== currentLevel) ||
      (move === 'visual' && (level > currentLevel || level < currentLevel - 1))) {
    throw new ActivityError(502, 'The tutor did not return a valid teaching move.');
  }
  const retryWithoutFrame = latest.puzzle.visual && !needsSupport;
  const puzzle = makeNeighborPuzzle(retryWithoutFrame ? currentLevel : level, !retryWithoutFrame && move === 'visual',
    attempts.map((attempt) => attempt.puzzle));
  return puzzle;
}
