import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import vm from 'node:vm';

const base = new URL('../public/legacy/english/', import.meta.url);
const curriculum = await readFile(new URL('phonics-curriculum.js', base), 'utf8');
const source = await readFile(new URL('vocabulary.js', base), 'utf8');

async function loadVocabulary({ samples = [], storage = new Map(), fail = false, ageBand = '4-6' } = {}) {
  const profileStore = { store: { activeId: 'kid' }, profile: { ageBand } };
  const app = { bridge: { profileStore }, AGE_BAND_BY_ID: { '4-6': { englishTier: 'k' }, '8-10': { englishTier: 'g4_5' } } };
  let requestUrl;
  const context = vm.createContext({ window: { KidApp: app }, URL, AbortSignal,
    document: { currentScript: { src: 'https://example.test/project/legacy/english/vocabulary.js' } },
    localStorage: { getItem: (key) => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) },
    fetch: async (url) => {
      requestUrl = url.href;
      if (fail) throw new Error('Offline');
      return { ok: true, json: async () => samples };
    }
  });
  vm.runInContext(curriculum, context);
  vm.runInContext(source, context);
  await app.Vocabulary.ready;
  assert.equal(requestUrl, 'https://example.test/project/legacy/english/vocabulary-samples.json');
  return { vocabulary: app.Vocabulary, profileStore };
}

test('prefers sampled words for the requested level and category with a fresh safe fallback', async () => {
  const { vocabulary } = await loadVocabulary({ samples: [
    { word: 'cat', difficulty: 1, category: 'conversational' },
    { word: 'dog', difficulty: 1, category: 'literary' },
    { word: 'sun', difficulty: 4, category: 'literary' },
    { word: '<script>', difficulty: 1, category: 'literary' }
  ] });
  vocabulary.setCategory('literary');
  const query = { accepts: ({ word }) => ['cat', 'dog', 'sun'].includes(word) };
  assert.equal(vocabulary.pick(query).word, 'dog');
  const more = vocabulary.take(2, query);
  assert.deepEqual(Array.from(more, ({ word }) => word).sort(), ['cat', 'sun']);
  assert.equal(vocabulary.pick(query).word, 'dog');
});

test('offline practice stays at the chosen tier and recency survives reloads per profile', async () => {
  const storage = new Map();
  let { vocabulary } = await loadVocabulary({ fail: true, storage });
  const query = { tier: 'k', accepts: ({ word }) => word === 'cat' || word === 'dog' };
  vocabulary.setCategory('academic');
  const first = vocabulary.pick(query).word;
  const reloaded = await loadVocabulary({ fail: true, storage });
  vocabulary = reloaded.vocabulary;
  assert.equal(vocabulary.getCategory(), 'academic');
  assert.notEqual(vocabulary.pick(query).word, first);
  reloaded.profileStore.store.activeId = 'another-kid';
  assert.equal(vocabulary.getCategory(), 'all');
  assert.ok(vocabulary.pool('g2').every(({ tier }) => tier === 'g2'));
});

test('the checked-in API samples carry only approved words with level and category', async () => {
  const { vocabulary } = await loadVocabulary({ fail: true, ageBand: '8-10' });
  const samples = JSON.parse(await readFile(new URL('vocabulary-samples.json', base), 'utf8'));
  assert.ok(samples.length > 20);
  assert.equal(vocabulary.getTier(), 'g4_5');
  const approved = new Set(vocabulary.pool('all').map(({ word }) => word));
  const categories = new Set(vocabulary.categories.map(({ id }) => id));
  for (const sample of samples) {
    assert.deepEqual(Object.keys(sample).sort(), ['category', 'difficulty', 'word']);
    assert.ok(approved.has(sample.word));
    assert.ok(categories.has(sample.category));
    assert.ok(sample.difficulty >= 1 && sample.difficulty <= 4);
  }
});

test('story words come from one scene and can fill an eight-word task at every age band', async () => {
  const { vocabulary } = await loadVocabulary();
  for (const tier of ['k', 'g2', 'g4_5']) {
    const scene = vocabulary.storyScene(tier);
    const core = [scene.word, ...scene.actions.map(({ place }) => place.word)];
    const detail = vocabulary.storyDetails(5, core, tier).map(({ word }) => word);
    assert.equal(scene.actions.length, 2);
    assert.equal(new Set([...core, ...detail]).size, 8);
  }
});
