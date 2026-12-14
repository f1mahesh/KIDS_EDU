/* Shared practice words, with the phonics curriculum as the offline word bank. */
(function (app) {
  'use strict';

  const { EnglishPhonics } = app;
  const storagePrefix = 'playspark_vocabulary_v1:';
  const categories = [
    { id: 'all', label: 'Mix of words' }, { id: 'conversational', label: 'Everyday words' },
    { id: 'academic', label: 'School words' }, { id: 'literary', label: 'Story words' },
    { id: 'business', label: 'Work words' }, { id: 'collocations', label: 'Words that go together' }
  ];
  const tierAliases = { cvc: 'k', blends: 'g1', digraphs: 'g2', long: 'g3' };
  const difficultyForTier = { k: 1, g1: 1, g2: 2, g3: 2, g4_5: 3, g6: 4, g7_8: 4 };
  const entries = EnglishPhonics.getBuilderWords('all');
  const approved = new Set(entries.map(({ word }) => word));
  const samplesByWord = new Map();
  const profileStates = new Map();
  let standaloneProfiles;

  // Each action has a short ending that can also appear among the story's opening words.
  const scenes = [
    { word: 'cat', emoji: '🐱', actions: [
      { word: 'naps', emoji: '💤', preposition: 'on', place: { word: 'mat', emoji: '🟫' } },
      { word: 'runs', emoji: '🐾', preposition: 'up', place: { word: 'hill', emoji: '⛰️' } }
    ] },
    { word: 'dog', emoji: '🐶', actions: [
      { word: 'sits', emoji: '🪑', preposition: 'on', place: { word: 'rug', emoji: '🟪' } },
      { word: 'runs', emoji: '🐾', preposition: 'to', place: { word: 'gate', emoji: '🚪' } }
    ] },
    { word: 'pig', emoji: '🐷', actions: [
      { word: 'eats', emoji: '🍽️', preposition: 'from', place: { word: 'pan', emoji: '🍳' } },
      { word: 'naps', emoji: '💤', preposition: 'in', place: { word: 'barn', emoji: '🏠' } }
    ] },
    { word: 'fox', emoji: '🦊', actions: [
      { word: 'hides', emoji: '👀', preposition: 'in', place: { word: 'den', emoji: '🕳️' } },
      { word: 'runs', emoji: '🐾', preposition: 'past', place: { word: 'log', emoji: '🪵' } }
    ] },
    { word: 'duck', emoji: '🦆', actions: [
      { word: 'swims', emoji: '💧', preposition: 'in', place: { word: 'pond', emoji: '🪷' } },
      { word: 'walks', emoji: '🐾', preposition: 'on', place: { word: 'path', emoji: '🛤️' } }
    ] },
    { word: 'bird', emoji: '🐦', actions: [
      { word: 'sings', emoji: '🎵', preposition: 'in', place: { word: 'tree', emoji: '🌳' } },
      { word: 'lands', emoji: '🪽', preposition: 'on', place: { word: 'roof', emoji: '🏠' } }
    ] },
    { word: 'frog', emoji: '🐸', actions: [
      { word: 'jumps', emoji: '🐾', preposition: 'on', place: { word: 'rock', emoji: '🪨' } },
      { word: 'swims', emoji: '💧', preposition: 'in', place: { word: 'pool', emoji: '🏊' } }
    ] },
    { word: 'fish', emoji: '🐟', actions: [
      { word: 'swims', emoji: '💧', preposition: 'past', place: { word: 'shell', emoji: '🐚' } },
      { word: 'hides', emoji: '👀', preposition: 'in', place: { word: 'cave', emoji: '🕳️' } }
    ] }
  ];
  const storyObjects = new Set('bag bat bed box bus can cap car cup egg fan hat jar jet key kit map mug net nut pen pot rug tag van web bell boat book cake drum flag kite lamp leaf pear ring seed shoe tent tile wagon'.split(' '));

  function profileState() {
    if (!app.bridge && !standaloneProfiles && app.ProfileStore) standaloneProfiles = new app.ProfileStore();
    const profiles = app.bridge?.profileStore || standaloneProfiles;
    const key = storagePrefix + encodeURIComponent(profiles?.store.activeId || 'default');
    if (!profileStates.has(key)) {
      let saved;
      try { saved = JSON.parse(localStorage.getItem(key)); } catch (_) {}
      profileStates.set(key, {
        category: categories.some(({ id }) => id === saved?.category) ? saved.category : 'all',
        recent: Array.isArray(saved?.recent) ? saved.recent.filter((word) => typeof word === 'string').slice(-1200) : []
      });
    }
    const state = profileStates.get(key);
    return { state, save: () => { try { localStorage.setItem(key, JSON.stringify(state)); } catch (_) {} } };
  }

  function setCategory(category) {
    if (!categories.some(({ id }) => id === category)) return;
    const { state, save } = profileState();
    state.category = category;
    save();
  }

  function getTier() {
    const band = app.bridge?.profileStore.profile.ageBand || '4-6';
    return app.AGE_BAND_BY_ID?.[band]?.englishTier || 'k';
  }

  function pool(tier = getTier()) {
    const resolved = tierAliases[tier] || tier;
    return EnglishPhonics.getBuilderWords(resolved).filter(({ word }) => /^[a-z]+$/.test(word));
  }

  function remember(word) {
    const { state, save } = profileState();
    state.recent = state.recent.filter((value) => value !== word);
    state.recent.push(word);
    if (state.recent.length > 1200) state.recent.shift();
    save();
  }

  // Fresh matches from the requested level/category come first. Local words fill sparse categories.
  function pick({ tier = getTier(), category = profileState().state.category, candidates = pool(tier),
    accepts = () => true, exclude = '', record = true } = {}) {
    const usable = candidates.filter(accepts);
    const alternatives = usable.filter(({ word }) => word !== exclude.toLowerCase());
    const choices = alternatives.length ? alternatives : usable;
    if (!choices.length) return undefined;
    const recent = new Map(profileState().state.recent.map((word, index) => [word, index]));
    const fresh = choices.filter(({ word }) => !recent.has(word));
    let next;
    if (fresh.length) {
      const targetDifficulty = difficultyForTier[tierAliases[tier] || tier];
      let best = -1;
      let preferred = [];
      for (const entry of fresh) {
        const matching = (samplesByWord.get(entry.word) || []).filter((sample) => category === 'all' || sample.category === category);
        const difficulty = targetDifficulty || difficultyForTier[entry.tier] || 1;
        const rank = matching.some((sample) => sample.difficulty === difficulty) ? 2
          : matching.some((sample) => sample.difficulty < difficulty) ? 1 : 0;
        if (rank > best) { best = rank; preferred = []; }
        if (rank === best) preferred.push(entry);
      }
      next = preferred[Math.floor(Math.random() * preferred.length)];
    } else {
      next = choices.reduce((oldest, entry) => recent.get(entry.word) < recent.get(oldest.word) ? entry : oldest);
    }
    if (record) remember(next.word);
    return next;
  }

  function take(count, options = {}) {
    let remaining = options.candidates || pool(options.tier);
    const picked = [];
    while (picked.length < count) {
      const next = pick({ ...options, candidates: remaining });
      if (!next) break;
      picked.push(next);
      remaining = remaining.filter(({ word }) => word !== next.word);
    }
    return picked;
  }

  function storyScene(tier = getTier()) {
    const level = difficultyForTier[tier] || 1;
    const suitable = scenes.filter(({ word }) => word.length <= (level === 1 ? 3 : 4));
    return pick({ tier, candidates: suitable });
  }

  function storyDetails(count, exclude = [], tier = getTier()) {
    const max = tier === 'k' ? 3 : tier === 'g2' ? 4 : 5;
    const excluded = new Set(exclude);
    return take(count, { tier, candidates: entries,
      accepts: ({ word, emoji }) => word.length <= max && emoji !== '📖' && storyObjects.has(word) && !excluded.has(word) });
  }

  const currentScript = document.currentScript;
  const ready = currentScript ? fetch(new URL('vocabulary-samples.json', currentScript.src), { signal: AbortSignal.timeout(5000) })
    .then((response) => response.ok ? response.json() : [])
    .then((samples) => {
      if (!Array.isArray(samples)) return;
      for (const sample of samples) {
        if (!approved.has(sample?.word) || !Number.isInteger(sample.difficulty) || sample.difficulty < 1 || sample.difficulty > 4
          || !categories.some(({ id }) => id !== 'all' && id === sample.category)) continue;
        const existing = samplesByWord.get(sample.word) || [];
        existing.push(sample);
        samplesByWord.set(sample.word, existing);
      }
    }).catch(() => {}) : Promise.resolve();

  app.Vocabulary = { ready, categories, getTier, getCategory: () => profileState().state.category,
    setCategory, pool, pick, take, remember, storyScene, storyDetails };
  window.addEventListener?.('storage', ({ key }) => {
    if (key === null) profileStates.clear();
    else if (key.startsWith(storagePrefix)) profileStates.delete(key);
  });
})(window.KidApp);
