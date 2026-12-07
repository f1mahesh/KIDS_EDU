import { mathAnswer, mathProblemLimit, mathRanges, mathTopics } from './contracts/math.ts';
import { aiEngines } from './contracts/colouring.ts';
import { modelIdPattern } from './contracts/models.ts';
import { ActivityError } from './errors.mjs';
import { chat } from './planning.mjs';

export function validateMath(body) {
  const { topic, count, max, provider = 'openai', model = '', engine = 'direct' } = body;
  if (!mathTopics.some(({ value }) => value === topic) || !Number.isInteger(count) || count < 1 ||
      count > mathProblemLimit || !mathRanges.includes(max)) {
    throw new ActivityError(400, 'Choose a valid math topic, number range, and question count.');
  }
  if (typeof model !== 'string' || (model && !modelIdPattern.test(model))) {
    throw new ActivityError(400, 'Choose a valid text model.');
  }
  if (!aiEngines.some(({ value }) => value === engine)) throw new ActivityError(400, 'Choose a valid generation engine.');
  return { topic, count, max, provider, model, engine, output: 'text' };
}

const instructions = [
  'Create a sample elementary-school arithmetic worksheet using the topic, count and max in the worksheet data.',
  'Return one JSON array of exactly count distinct problems. Each entry has only left, right, and operation.',
  'Use nonnegative integer operands and results between zero and max inclusive. Vary the numbers.',
  'Use operation "+" for addition, "-" for subtraction, and both operations for mixed when count is at least two.',
  'Example entry: {"left":3,"right":4,"operation":"+"}. Omit explanations, answers and Markdown.'
].join(' ');

export function mathBrief({ topic, count, max }) {
  return { topic, count, max };
}

export function mathPreview(input) {
  const workflow = input.engine === 'nsdeploy' ? 'The nsDeploy coordinator asks the math problem writer for a draft, checks it against the brief, and returns the final problem set.\n\n' : '';
  return `${workflow}${instructions}\n\nWorksheet data\n${JSON.stringify(mathBrief(input), null, 2)}`;
}

export async function generateMath(provider, input, signal, review) {
  const answer = await chat(provider, instructions, mathBrief(input), signal, 'math', review);
  return validateMathQuestions(answer, input);
}

export function validateMathQuestions(answer, input) {
  const invalid = () => new ActivityError(502, 'The model did not return a valid set of math problems. Try again or choose another text model.');
  if (typeof answer !== 'string' || answer.length > 12_000) throw invalid();
  let problems;
  try {
    problems = JSON.parse(answer.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i, '$1'));
  } catch {
    throw invalid();
  }
  if (!Array.isArray(problems) || problems.length !== input.count) throw invalid();
  const seen = new Set();
  const operations = new Set();
  const inRange = (value) => Number.isInteger(value) && value >= 0 && value <= input.max;
  const questions = problems.map((problem) => {
    const { left, right, operation } = problem ?? {};
    if (!['+', '-'].includes(operation) || (input.topic === 'addition' && operation !== '+') ||
        (input.topic === 'subtraction' && operation !== '-') || !inRange(left) || !inRange(right) ||
        !inRange(mathAnswer({ left, right, operation }))) throw invalid();
    const key = `${left}${operation}${right}`;
    if (seen.has(key)) throw invalid();
    seen.add(key);
    operations.add(operation);
    return { left, right, operation };
  });
  if (input.topic === 'mixed' && input.count > 1 && operations.size !== 2) throw invalid();
  return questions;
}
