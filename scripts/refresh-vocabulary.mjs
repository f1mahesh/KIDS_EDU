import { readFile, writeFile } from 'node:fs/promises';
import vm from 'node:vm';

const curriculumUrl = new URL('../public/legacy/english/phonics-curriculum.js', import.meta.url);
const sampleUrl = new URL('../public/legacy/english/vocabulary-samples.json', import.meta.url);
const endpoint = 'https://vocabulary-test.com/api/words/sample';
const window = { KidApp: {} };
vm.runInNewContext(await readFile(curriculumUrl, 'utf8'), { window });
const approved = new Set(window.KidApp.EnglishPhonics.getBuilderWords('all').map(({ word }) => word));
const categories = new Set(['conversational', 'academic', 'literary', 'business', 'collocations']);
const levels = [1, 2, 3, 4];
const samples = new Map();

function addSamples(items) {
  if (!Array.isArray(items)) return;
  for (const item of items) {
    const word = typeof item?.word === 'string' ? item.word.trim().toLowerCase() : '';
    if (!approved.has(word) || !levels.includes(item.difficulty) || !categories.has(item.category)) continue;
    samples.set(`${word}:${item.difficulty}:${item.category}`, { word, difficulty: item.difficulty, category: item.category });
  }
}

try { addSamples(JSON.parse(await readFile(sampleUrl, 'utf8'))); } catch (error) {
  if (error.code !== 'ENOENT') throw error;
}

async function sample(difficulty, limit) {
  const url = new URL(endpoint);
  url.search = new URLSearchParams({ track: 'learner', difficulty: String(difficulty), limit: String(limit) }).toString();
  const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(6500) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  addSamples(await response.json());
}

let completed = 0;
for (let batch = 0; batch < 4; batch++) {
  const results = await Promise.allSettled(levels.map((level) => sample(level, 20 - batch)));
  completed += results.filter(({ status }) => status === 'fulfilled').length;
  if (completed === 0) break;
}

if (completed === 0) {
  console.warn('Vocabulary API unavailable. Keeping the bundled samples.');
} else {
  const sorted = [...samples.values()].sort((a, b) =>
    a.word.localeCompare(b.word) || a.difficulty - b.difficulty || a.category.localeCompare(b.category));
  await writeFile(sampleUrl, `[\n  ${sorted.map((entry) => JSON.stringify(entry)).join(',\n  ')}\n]\n`);
  console.log(`Vocabulary samples refreshed (${sorted.length} curriculum matches).`);
}
