import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { readConfig } from './config.mjs';
import { createAiServer } from './server.mjs';

const pixel = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a5yQAAAAASUVORK5CYII=';
const shapes = JSON.stringify([{ type: 'path', d: 'M 100 200 L 240 200 L 200 250 Z' }, { type: 'circle', cx: 100, cy: 260, r: 10 }]);

function geminiReply(response, ...parts) {
  response.end(JSON.stringify({ candidates: [{ content: { role: 'model', parts }, finishReason: 'STOP' }] }));
}
const input = { age: 5, objects: 'Car and road', type: 'full', count: 1, engine: 'direct', instructions: 'Leave a wheel for the child to draw.' };

async function listen(t, server) {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  return `http://127.0.0.1:${server.address().port}`;
}

function stream(response, model, delta, finish = 'stop', usage) {
  response.writeHead(200, { 'Content-Type': 'text/event-stream' });
  response.write(`data: ${JSON.stringify({ model, choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`);
  if (usage) response.write(`data: ${JSON.stringify({ model, choices: [], usage })}\n\n`);
  response.end('data: [DONE]\n\n');
}

function reviewRequest(base, body, key, signal) {
  return fetch(`${base}/api/colouring/review`, {
    method: 'POST', signal,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify(body)
  });
}

function approveStep(base, session, step) {
  return fetch(`${base}/api/colouring/approve`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ session, step })
  });
}

async function* reviewEvents(response) {
  assert.equal(response.status, 200);
  const decoder = new TextDecoder();
  let pending = '';
  for await (const chunk of response.body) {
    const lines = (pending + decoder.decode(chunk, { stream: true })).split('\n');
    pending = lines.pop();
    for (const line of lines) if (line) yield JSON.parse(line);
  }
}

test('request review shows the filled template and blocks every outbound model request until approved', async (t) => {
  const { base, calls } = await setup(t, {}, ({ url }, response) => {
    if (url !== '/v1/images/generations') return false;
    response.end(JSON.stringify({ data: [{ b64_json: pixel }], usage: { input_tokens: 12, output_tokens: 78, total_tokens: 90 } }));
    return true;
  });
  const key = 'review-test-key';
  const steps = [];
  const usage = [];
  let session;
  let result;
  for await (const event of reviewEvents(await reviewRequest(base, input, key))) {
    assert.ok(!JSON.stringify(event).includes(key), 'the API credential must never appear in a review event');
    if (event.type === 'template') {
      session = event.session;
      assert.match(event.templates[0].prompt, /age 5/);
      assert.match(event.templates[0].prompt, /Car and road/);
      assert.match(event.templates[0].prompt, /Leave a wheel/);
      assert.equal(calls.length, 0);
    } else if (event.type === 'request') {
      const { request } = event;
      assert.equal(calls.length, steps.length);
      assert.equal((await approveStep(base, session, request.step + 1)).status, 409);
      assert.equal(calls.length, steps.length);
      steps.push(request);
      assert.equal((await approveStep(base, session, request.step)).status, 200);
    } else if (event.type === 'usage') usage.push(event);
    else result = event;
  }
  assert.deepEqual(steps.map(({ task }) => task), ['moderation', 'image', 'moderation']);
  assert.deepEqual(steps.map(({ body }) => body), calls.map(({ body }) => body));
  assert.equal(calls.length, 3);
  assert.ok(calls.every(({ auth }) => auth === `Bearer ${key}`));
  assert.deepEqual(usage.map(({ usage }) => usage), [null, { input: 12, output: 78, total: 90 }, null]);
  assert.equal(result.type, 'result');
  assert.equal(result.images.length, 1);
  assert.equal((await approveStep(base, session, 3)).status, 409);
});

test('cancelling a preview before approval sends no request to the provider', async (t) => {
  const { base, calls } = await setup(t);
  const cancel = new AbortController();
  for await (const { type } of reviewEvents(await reviewRequest(base, input, 'test-key', cancel.signal))) {
    if (type === 'request') break;
  }
  cancel.abort();
  assert.equal(calls.length, 0);
});

test('Number Neighbors uses the shared BYOK model for bounded teaching moves', async (t) => {
  let move = { move: 'visual', level: 2 };
  const { base, calls } = await setup(t, {}, ({ url }, response) => {
    if (url !== '/v1/chat/completions') return false;
    response.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(move) } }] }));
    return true;
  });
  const puzzle = { given: 8, total: 13, level: 3, visual: false };
  const wrong = { puzzle, answer: 21, missed: true, usedHint: false };
  function next(attempt, key = 'shared-tutor-key') {
    return fetch(`${base}/api/colouring/number-neighbors`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(key && { Authorization: `Bearer ${key}` }) },
      body: JSON.stringify({ provider: 'openai', model: 'test-text-model', attempts: [attempt] })
    });
  }
  assert.equal((await next(wrong, '')).status, 400);
  assert.equal((await next({ ...wrong, answer: 'free text' })).status, 400);
  assert.equal(calls.length, 0);

  const assisted = await next({ ...wrong, notes: 'discard this field' });
  assert.equal(assisted.status, 200);
  const frame = (await assisted.json()).puzzle;
  assert.equal(frame.visual, true);
  assert.equal(frame.level, 2);
  assert.ok(frame.total >= 6 && frame.total <= 10 && frame.given < frame.total);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].auth, 'Bearer shared-tutor-key');
  assert.equal(calls[0].body.model, 'test-text-model');
  assert.deepEqual(JSON.parse(calls[0].body.messages[1].content).attempts, [{ ...wrong, correct: false }]);

  move = { move: 'practice', level: 2 };
  const transfer = await next({ puzzle: frame, answer: frame.total - frame.given, missed: false, usedHint: false });
  assert.equal(transfer.status, 200);
  assert.equal((await transfer.json()).puzzle.visual, false);

  move = { move: 'stretch', level: 3 };
  const correct = { puzzle: { ...frame, visual: false }, answer: frame.total - frame.given, missed: false, usedHint: false };
  const harder = await next(correct);
  assert.equal(harder.status, 200);
  assert.ok((await harder.json()).puzzle.total > 10);
  assert.equal((await next({ ...correct, usedHint: true })).status, 502);
});

test('review reports Gemini input, generated and thinking tokens for a drawing', async (t) => {
  const logs = [];
  const { base, calls } = await setup(t, (url) => ({ debug: true, planning: { gemini: { url } } }), (call, response) => {
    if (!call.url.endsWith(':generateContent')) return false;
    const check = call.body.systemInstruction.parts[0].text.startsWith('Check');
    response.end(JSON.stringify({
      candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'private thought', thought: true }, { text: check ? 'SAFE' : shapes }] } }],
      usageMetadata: { promptTokenCount: 12, candidatesTokenCount: 8, thoughtsTokenCount: 5, totalTokenCount: 25 }
    }));
    return true;
  }, (line) => logs.push(line));
  let session;
  const steps = [];
  const usage = [];
  const outputs = [];
  for await (const event of reviewEvents(await reviewRequest(base, { ...input, provider: 'gemini' }, 'unit-test-key'))) {
    if (event.type === 'template') session = event.session;
    else if (event.type === 'request') {
      assert.equal(calls.length, steps.length);
      steps.push(event.request.task);
      if (event.request.task === 'review') {
        assert.deepEqual(outputs, [shapes]);
        assert.equal(calls.length, 1);
      }
      assert.equal((await approveStep(base, session, event.request.step)).status, 200);
    } else if (event.type === 'usage') usage.push(event.usage);
    else if (event.type === 'output') outputs.push(event.text);
    else {
      assert.equal(event.type, 'result');
      assert.match(event.images[0].src, /^data:image\/svg\+xml;base64,/);
    }
  }
  assert.deepEqual(steps, ['drawing', 'review']);
  assert.deepEqual(usage, Array(2).fill({ input: 12, output: 13, total: 25 }));
  assert.deepEqual(outputs, [shapes, 'SAFE']);
  const records = logs.map((line) => JSON.parse(line.slice('[PlaySpark AI] '.length)));
  assert.deepEqual(records.filter(({ event }) => event === 'worksheet.awaiting_approval').map(({ task }) => task), ['drawing', 'review']);
  assert.ok(records.some(({ event, visibleTextChars, thoughtParts }) => event === 'gemini.text_output' && visibleTextChars === shapes.length && thoughtParts === 1));
  assert.ok(logs.every((line) => !line.includes('M 100 200') && !line.includes('private thought') && !line.includes('unit-test-key')));
});

test('math review sends one approved Gemini text request and returns validated arithmetic', async (t) => {
  const sample = [{ left: 8, right: 7, operation: '+' }, { left: 17, right: 8, operation: '-' }];
  const { base, calls } = await setup(t, (url) => ({ planning: { gemini: { url } } }), ({ body }, response) => {
    const brief = JSON.parse(body.contents[0].parts[0].text);
    const problems = brief.topic === 'mixed' ? sample : [{ left: 19, right: 2, operation: '+' }, sample[0]];
    response.end(JSON.stringify({
      candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(problems) }] } }],
      usageMetadata: { promptTokenCount: 50, candidatesTokenCount: 36, totalTokenCount: 86 }
    }));
    return true;
  });
  const key = 'math-test-key';
  const input = { activity: 'math', topic: 'mixed', count: 2, max: 20, provider: 'gemini', model: 'gemini-4-hydrogen' };
  assert.equal((await reviewRequest(base, { ...input, count: 13 }, key)).status, 400);
  assert.equal((await reviewRequest(base, { ...input, model: 'gemini-3.1-flash-image' }, key)).status, 400);
  assert.equal((await reviewRequest(base, { ...input, engine: 'other' }, key)).status, 400);
  assert.equal((await reviewRequest(base, { ...input, engine: 'nsdeploy' }, key)).status, 503);
  for (const topic of ['mixed', 'addition']) {
    const events = [];
    const before = calls.length;
    let session;
    for await (const event of reviewEvents(await reviewRequest(base, { ...input, topic }, key))) {
      assert.ok(!JSON.stringify(event).includes(key));
      events.push(event);
      if (event.type === 'template') {
        session = event.session;
        assert.match(event.templates[0].prompt, new RegExp(`"topic": "${topic}"`));
      }
      if (event.type === 'request') {
        assert.equal(event.request.task, 'math');
        assert.equal(calls.length, before);
        assert.equal((await approveStep(base, session, event.request.step)).status, 200);
      }
    }
    assert.equal(calls.length, before + 1);
    assert.equal(calls.at(-1).url, '/v1/models/gemini-4-hydrogen:generateContent');
    assert.equal(calls.at(-1).geminiKey, key);
    assert.deepEqual(events.map(({ type }) => type), ['template', 'request', 'usage', 'output', topic === 'mixed' ? 'math-result' : 'error']);
    assert.deepEqual(events[2].usage, { input: 50, output: 36, total: 86 });
    if (topic === 'mixed') assert.deepEqual(events.at(-1).questions, sample);
    else assert.match(events.at(-1).error, /did not return a valid set of math problems/);
  }
});

test('nsDeploy drafts and checks a math worksheet using the chosen text model and approvals', {
  skip: !process.env.AI_NSDEPLOY_RUNTIME && 'Set AI_NSDEPLOY_RUNTIME to run the real Engine integration.'
}, async (t) => {
  const key = 'math-nsdeploy-key';
  const model = 'gemini-4-hydrogen';
  const brief = { topic: 'mixed', count: 2, max: 20 };
  const sample = [{ left: 8, right: 7, operation: '+' }, { left: 17, right: 8, operation: '-' }];
  const draft = JSON.stringify([{ left: 3, right: 4, operation: '+' }, sample[1]]);
  const final = JSON.stringify(sample);
  const callWriter = { name: 'math_problem_writer', args: { request: JSON.stringify(brief) } };
  const { base, calls } = await setup(t, (url) => ({
    nsdeployRuntime: process.env.AI_NSDEPLOY_RUNTIME, planning: { gemini: { url } }
  }), ({ url, body }, response) => {
    if (url.endsWith(':generateContent')) {
      const history = body.contents.flatMap(({ parts }) => parts);
      const lastTool = history.find((part) => part.functionResponse);
      const part = !body.tools ? { text: draft } : lastTool ? { text: final }
        : { functionCall: { ...callWriter, id: 'math-writer' }, thoughtSignature: 'math-signature' };
      response.end(JSON.stringify({
        candidates: [{ content: { parts: [part] } }],
        usageMetadata: { promptTokenCount: 20, candidatesTokenCount: 10, totalTokenCount: 30 }
      }));
      return true;
    }
    if (!url.endsWith('/chat/completions')) return false;
    const usage = { prompt_tokens: 20, completion_tokens: 10, total_tokens: 30 };
    if (!body.tools?.length) stream(response, body.model, { content: draft }, 'stop', usage);
    else if (body.messages.some(({ role }) => role === 'tool')) stream(response, body.model, { content: final }, 'stop', usage);
    else stream(response, body.model, { tool_calls: [{
      index: 0, id: 'math-writer', type: 'function', function: { name: callWriter.name, arguments: JSON.stringify(callWriter.args) }
    }] }, 'tool_calls', usage);
    return true;
  });

  for (const provider of ['gemini', 'openai']) {
    const selected = provider === 'gemini' ? model : 'gpt-5-mini';
    const before = calls.length;
    const events = [];
    let session;
    let approvals = 0;
    for await (const event of reviewEvents(await reviewRequest(base, {
      activity: 'math', engine: 'nsdeploy', provider, model: selected, ...brief
    }, key))) {
      assert.ok(!JSON.stringify(event).includes(key));
      events.push(event);
      if (event.type === 'template') {
        session = event.session;
        assert.match(event.templates[0].prompt, /nsDeploy coordinator/);
      }
      if (event.type === 'request') {
        assert.equal(event.request.model, selected);
        assert.equal(calls.length - before, approvals++);
        assert.equal((await approveStep(base, session, event.request.step)).status, 200);
      }
    }
    assert.equal(approvals, 3);
    const requestTasks = new Map(events.filter(({ type }) => type === 'request').map(({ request }) => [request.step, request.task]));
    assert.deepEqual([...requestTasks.values()], ['math', 'math-draft', 'math']);
    assert.deepEqual(events.filter(({ type }) => type === 'output').map(({ step }) => requestTasks.get(step)), ['math-draft', 'math']);
    assert.deepEqual(events.filter(({ type }) => type === 'output').map(({ text }) => text), [draft, final]);
    assert.deepEqual(events.filter(({ type }) => type === 'usage').map(({ usage }) => usage),
      Array(3).fill({ input: 20, output: 10, total: 30 }));
    assert.deepEqual(events.at(-1), { type: 'math-result', questions: sample });
    const requests = calls.slice(before);
    if (provider === 'gemini') {
      assert.ok(requests.every(({ geminiKey, url }) => geminiKey === key && url === `/v1/models/${model}:generateContent`));
      const history = requests.at(-1).body.contents.flatMap(({ parts }) => parts);
      assert.ok(history.some(({ thoughtSignature }) => thoughtSignature === 'math-signature'));
      const toolResponse = history.find(({ functionResponse }) => functionResponse?.id === 'math-writer')?.functionResponse;
      assert.equal(JSON.parse(toolResponse.response.output).text, draft);
    } else {
      assert.ok(requests.every(({ auth, url }) => auth === `Bearer ${key}` && url === '/v1/chat/completions'));
      const toolResponse = requests.at(-1).body.messages.find(({ role }) => role === 'tool');
      assert.equal(JSON.parse(toolResponse.content).text, draft);
    }
  }
});

test('review exposes the nsDeploy planning payload and token usage from a compatible stream', {
  skip: !process.env.AI_NSDEPLOY_RUNTIME && 'Set AI_NSDEPLOY_RUNTIME to run the real Engine integration.'
}, async (t) => {
  const { base, calls } = await setup(t, { nsdeployRuntime: process.env.AI_NSDEPLOY_RUNTIME }, (call, response) => {
    if (call.url !== '/v1/chat/completions') return false;
    stream(response, call.body.model, { content: 'Draw one car and a winding road.' }, 'stop',
      { prompt_tokens: 31, completion_tokens: 9, total_tokens: 40 });
    return true;
  });
  let session;
  const steps = [];
  const usage = new Map();
  let result;
  for await (const event of reviewEvents(await reviewRequest(base, { ...input, engine: 'nsdeploy' }, 'unit-test-key'))) {
    if (event.type === 'template') session = event.session;
    else if (event.type === 'request') {
      steps.push(event.request);
      assert.equal((await approveStep(base, session, event.request.step)).status, 200);
    } else if (event.type === 'usage') usage.set(event.step, event.usage);
    else result = event;
  }
  assert.equal(result.type, 'result', JSON.stringify(result));
  const planning = steps.find(({ task }) => task === 'planning');
  assert.ok(planning);
  assert.deepEqual(planning.body, calls.find(({ url }) => url === '/v1/chat/completions').body);
  assert.deepEqual(usage.get(planning.step), { input: 31, output: 9, total: 40 });
  assert.match(steps.find(({ task }) => task === 'image').body.prompt, /Draw one car and a winding road/);
});

async function setup(t, settings = {}, reply, log) {
  const calls = [];
  const mock = createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const call = {
      url: request.url, auth: request.headers.authorization, apiKey: request.headers['x-api-key'],
      geminiKey: request.headers['x-goog-api-key'],
      body: chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : null
    };
    calls.push(call);
    if (reply?.(call, response)) return;
    response.setHeader('Content-Type', 'application/json');
    if (call.url === '/v1/moderations') {
      response.end(JSON.stringify({ results: [{ flagged: false }] }));
    } else if (call.url === '/v1/images/generations') {
      response.end(JSON.stringify({ data: Array.from({ length: call.body.n }, () => ({ b64_json: pixel })) }));
    } else {
      response.statusCode = 404;
      response.end();
    }
  });
  const providerUrl = `${await listen(t, mock)}/v1`;
  const config = { ...readConfig({ AI_DEBUG: '0' }), apiKey: 'shared-test-key', providerUrl,
    ...(typeof settings === 'function' ? settings(providerUrl) : settings) };
  const base = await listen(t, createAiServer(config, log));
  const generate = (body, headers) => fetch(`${base}/api/colouring/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body)
  });
  const catalog = (provider, key) => fetch(`${base}/api/colouring/models`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(key && { Authorization: `Bearer ${key}` }) },
    body: JSON.stringify({ provider })
  });
  return { base, calls, generate, catalog };
}

test('direct mode produces the requested count per type and checks each image', async (t) => {
  const { calls, generate } = await setup(t, { imageModel: 'configured-image-model' });
  const result = await generate({ ...input, type: 'both', count: 2 });
  assert.equal(result.status, 200);
  assert.equal(result.headers.get('cache-control'), 'no-store');
  assert.deepEqual((await result.json()).images.map(({ type }) => type), ['full', 'full', 'half', 'half']);
  assert.ok(calls.every(({ auth }) => auth === 'Bearer shared-test-key'));
  const requests = calls.filter(({ url }) => url === '/v1/images/generations');
  assert.deepEqual(requests.map(({ body }) => body.model), ['configured-image-model', 'configured-image-model']);
  assert.match(requests[0].body.prompt, /complete scene.*enclosed spaces/);
  assert.match(requests[1].body.prompt, /visibly unfinished/);
  assert.match(requests[1].body.prompt, /Leave a wheel/);
  assert.equal(requests[0].body.size, '1024x1536');
  assert.equal(calls.filter(({ body }) => Array.isArray(body.input)).length, 4);
});

test('BYOK overrides the shared key for one request only', async (t) => {
  const { calls, generate } = await setup(t);
  assert.equal((await generate(input, { Authorization: 'Bearer byo-test-key' })).status, 200);
  assert.equal((await generate(input)).status, 200);
  assert.deepEqual(calls.map(({ auth }) => auth), [
    ...Array(3).fill('Bearer byo-test-key'), ...Array(3).fill('Bearer shared-test-key')
  ]);
});

test('validation, credentials and origin errors stop before provider calls', async (t) => {
  const { calls, generate } = await setup(t, { apiKey: '' });
  assert.equal((await generate({ ...input, age: 18 })).status, 400);
  assert.equal((await generate({ ...input, type: 'fake' })).status, 400);
  assert.equal((await generate({ ...input, objects: '  ' })).status, 400);
  assert.equal((await generate({ ...input, count: 5 })).status, 400);
  assert.equal((await generate({ ...input, instructions: 'x'.repeat(9000) })).status, 413);
  assert.equal((await generate(input, { Origin: 'https://other.example' })).status, 403);
  assert.equal((await generate(input, { Authorization: 'invalid' })).status, 400);
  assert.equal((await generate(input)).status, 400);
  assert.equal((await generate({ ...input, provider: 'fake' }, { Authorization: 'Bearer test' })).status, 400);
  assert.equal((await generate(input, { Authorization: 'Bearer test', 'X-Planning-Api-Key': 'second-key' })).status, 400);
  assert.equal((await generate({ ...input, engine: 'nsdeploy' }, { Authorization: 'Bearer test' })).status, 503);
  assert.equal(calls.length, 0);
});

test('moderation blocks unsuitable text and removes any flagged image from the response', async (t) => {
  const { calls, generate } = await setup(t, {}, ({ body }, response) => {
    if (body.input === 'Marked text' || Array.isArray(body.input)) {
      response.end(JSON.stringify({ results: [{ flagged: true }] }));
      return true;
    }
  });
  const blockedText = await generate({ ...input, objects: 'Marked text', instructions: '' });
  assert.equal(blockedText.status, 422);
  assert.equal(calls.length, 1);
  const blockedImage = await generate(input);
  assert.equal(blockedImage.status, 422);
  assert.deepEqual(Object.keys(await blockedImage.json()), ['error']);
});

test('missing image data and provider errors do not leak credentials or provider details', async (t) => {
  const { generate, calls } = await setup(t, {}, ({ url }, response) => {
    if (url !== '/v1/images/generations') return false;
    if (calls.length === 2) response.end(JSON.stringify({ data: [null] }));
    else {
      response.statusCode = 401;
      response.end('provider debugging data and secret credential');
    }
    return true;
  });
  assert.equal((await generate(input)).status, 502);
  const result = await generate(input);
  assert.equal(result.status, 403);
  assert.doesNotMatch(await result.text(), /debugging data|secret credential/);
});

test('the Vite app renders the studio form and proxies same-origin generation', async (t) => {
  const { base } = await setup(t);
  const { createServer: createViteServer } = await import('vite');
  const { createElement } = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const previousPort = process.env.AI_PORT;
  process.env.AI_PORT = new URL(base).port;
  t.after(() => {
    if (previousPort === undefined) delete process.env.AI_PORT;
    else process.env.AI_PORT = previousPort;
  });
  const vite = await createViteServer({
    // This test only reads HTML and uses SSR. Avoid racing a cold browser dependency scan at shutdown.
    optimizeDeps: { noDiscovery: true },
    server: { host: '127.0.0.1', port: 0, ws: false, watch: null, preTransformRequests: false }
  });
  t.after(() => vite.close());
  await vite.listen();
  const origin = `http://127.0.0.1:${vite.httpServer.address().port}`;
  const shell = await fetch(origin);
  assert.equal(shell.status, 200);
  assert.match(await shell.text(), /legacy\/legacy-bridge.js/);
  const worksheetPage = await fetch(new URL('./worksheet-maker.html', origin));
  assert.equal(worksheetPage.status, 200);
  const worksheetHtml = await worksheetPage.text();
  assert.match(worksheetHtml, /<title>AI Activity Maker for Kids \| PlaySpark<\/title>/);
  assert.match(worksheetHtml, /src="\/src\/ai\/worksheetPage\.tsx"/);
  const formPages = [
    ['./picture-creation.html', 'pictures'], ['./puzzles-school-practice.html', 'practice'], ['./school-project-ideas.html', 'projects'],
    ['./story-studio.html', 'stories']
  ];
  await Promise.all(formPages.map(async ([path, page]) => {
    const response = await fetch(new URL(path, origin));
    assert.equal(response.status, 200);
    assert.match(await response.text(), new RegExp(`id="worksheet-form" data-page="${page}"`));
  }));
  const [{ AiStudio }, { Playroom }, { RequestReview }, { MathWorksheet }, { prepareWorksheet, worksheetActivities, worksheetSkillName, worksheetSkillUrl },
    { inventorMissions, prepareInventorChallenge }, { writingForms, writingGenres, writingSkills, prepareStoryWorksheet }] = await Promise.all([
    vite.ssrLoadModule('/src/ai/AiStudio.tsx'), vite.ssrLoadModule('/src/components/Playroom.tsx'),
    vite.ssrLoadModule('/src/ai/RequestReview.tsx'), vite.ssrLoadModule('/src/ai/MathWorksheet.tsx'),
    vite.ssrLoadModule('/src/ai/activities/worksheetMaker.ts'), vite.ssrLoadModule('/src/ai/activities/inventorLab.ts'),
    vite.ssrLoadModule('/src/ai/activities/storyStudio.ts')
  ]);
  const home = renderToStaticMarkup(createElement(Playroom, {
    age: '4-6', favorites: ['en-token-train'],
    activities: [
      { id: 'en-token-train', title: 'Token Train', emoji: '🚂', category: 'english', style: 'touch', ages: ['4-6'] },
      { id: 'en-writing-notebook', title: 'Writing Notebook', emoji: '📓', category: 'english', style: 'touch', ages: ['4-6'] }
    ],
    onFavorite() {}, onStart() {}, onActivity() {}, speak() {}
  }));
  assert.match(home, /<button[^>]*>.*?Count Apples<\/button>/);
  assert.match(home, /id="playroom-worksheets"/);
  assert.match(home, /<button[^>]*aria-expanded="false"[^>]*aria-controls="ps-maker-tools"[^>]*>.*?AI Activity Maker.*?<\/button>/);
  const makerTools = home.match(/<div[^>]*id="ps-maker-tools"[^>]*hidden=""[^>]*>(.*?)<\/div>/);
  assert.ok(makerTools, 'The activity links start collapsed on Home');
  assert.match(makerTools[1], /<button[^>]*ps-notebook-tile[^>]*>.*?Writing Notebook/);
  assert.match(home, /aria-label="Favorite Writing Notebook"/);
  assert.deepEqual([...makerTools[1].matchAll(/class="ps-worksheet-tile [^"]+" href="([^"]+)"/g)].map((match) => match[1]),
    formPages.map(([path]) => path));
  assert.match(home, /href="#playroom-letters"/);
  assert.match(home, /id="playroom-label-letters"[^>]*>.*?Letters<\/h2>/);
  assert.match(home, /aria-label="Favorite Token Train" aria-pressed="true"/);
  assert.match(home, /My Favorites<\/h2>/);
  assert.doesNotMatch(home, /Ask AI|AI Studio/);
  const form = renderToStaticMarkup(createElement(AiStudio));
  assert.match(form, /id="ai-embedded-tab"[^>]*aria-selected="true"/);
  assert.match(form, /id="ai-inventor-tab"[^>]*aria-selected="false"[^>]*>STEM Inventor Lab<\/button>/);
  assert.match(form, /id="ai-inventor-panel"[^>]*hidden=""/);
  assert.match(form, /id="ai-stories-tab"[^>]*>Story Studio<\/button>/);
  assert.match(form, /id="ai-stories-panel"[^>]*hidden=""/);
  const { StoryStudio } = await vite.ssrLoadModule('/src/ai/StoryStudio.tsx');
  const storyForm = renderToStaticMarkup(createElement(StoryStudio));
  assert.doesNotMatch(storyForm, /name="(?:paper|orientation)"|Paper size/);
  assert.match(storyForm, /Word count/);
  assert.match(storyForm, /Read-aloud time/);
  const checkboxes = [...storyForm.matchAll(/<input\b[^>]*type="checkbox"[^>]*>/g)].map(([input]) => input);
  assert.equal(checkboxes.length, writingSkills.length);
  for (const skill of writingSkills) {
    assert.ok(checkboxes.some((input) => input.includes('name="writingSkill"') && input.includes(`value="${skill.id}"`) && !input.includes('checked')));
  }
  for (const choices of [[], ['persona'], ['story-map', 'voice-style'], writingSkills.map(({ id }) => id)]) {
    const data = new FormData();
    for (const choice of choices) data.append('writingSkill', choice);
    const drafts = prepareStoryWorksheet('claude', data, 'poem', 0, 'family');
    for (const { prompt, url } of Object.values(drafts)) {
      assert.equal(new URL(url).searchParams.get('q'), prompt);
      for (const skill of writingSkills) {
        assert.equal(prompt.includes(skill.instruction), choices.includes(skill.id));
        assert.equal(prompt.includes(skill.url), choices.includes(skill.id));
      }
    }
  }
  for (const [format, { label, templates }] of Object.entries(writingForms)) {
    for (const [index, template] of templates.entries()) {
      const drafts = prepareStoryWorksheet('chatgpt', new FormData(), format, index, 'young');
      for (const { url, prompt } of Object.values(drafts)) {
        assert.equal(new URL(url).searchParams.get('q'), prompt);
        for (const expected of [label.toLowerCase(), template.seed, template.pattern, 'Kids aged 6–8']) {
          assert.ok(prompt.includes(expected), expected);
        }
        assert.doesNotMatch(prompt, /Learner’s age:|undefined|null|Aim for about/);
        assert.doesNotMatch(prompt, /^Page:|\b(?:A[345]|US Letter|US Legal|portrait|landscape|printing|printable text)\b/im);
      }
    }
  }
  assert.ok(writingGenres('adult').includes('Literary fiction'));
  assert.ok(!writingGenres('young').includes('Contemporary romance'));
  const preferences = new FormData();
  for (const [key, value] of Object.entries({ idea: '  The train is late  ', words: '250', genre: 'Literary fiction',
    viewpoint: 'First person (I)', language: 'French', exercise: 'Two discussion questions', beat: 'Slow lullaby' })) {
    preferences.set(key, value);
  }
  for (const { prompt } of Object.values(prepareStoryWorksheet('chatgpt', preferences, 'story', 0, 'adult'))) {
    for (const expected of ['Adult readers', 'Starting idea: The train is late', '250 words', 'Literary fiction', 'First person (I)', 'French', 'Two discussion questions']) {
      assert.ok(prompt.includes(expected), expected);
    }
    assert.ok(!prompt.includes(writingForms.story.templates[0].seed));
    assert.ok(!prompt.includes('Slow lullaby'));
  }
  preferences.delete('words');
  preferences.set('minutes', '2.5');
  const songDrafts = prepareStoryWorksheet('other', preferences, 'song', 1, 'family');
  for (const { prompt, url } of Object.values(songDrafts)) {
    assert.equal(url, '');
    assert.match(prompt, /2\.5 minutes when read aloud/);
    assert.match(prompt, /Slow lullaby/);
    assert.doesNotMatch(prompt, /First person \(I\)|250 words/);
  }
  assert.match(form, /<option value="bridge" selected="">Paper Bridge<\/option>/);
  for (const { label } of Object.values(inventorMissions)) assert.ok(form.includes(label));
  assert.match(form, /Create your own mission/);
  assert.match(form, /Make a printable worksheet.*Copy prompt &amp; open ChatGPT/);
  assert.equal((storyForm.match(/type="submit"/g) ?? []).length, 1);
  assert.match(storyForm, /type="submit"[^>]*>Copy prompt &amp; open ChatGPT<\/button>/);
  assert.doesNotMatch(form, /<iframe/);
  const worksheet = {
    age: '7', activity: 'dots', topic: 'Stars & planets', notes: 'Use 1–15.',
    paper: 'a4', landscape: true
  };
  const { skill: chatSkill, full: chatDraft } = prepareWorksheet({ ...worksheet, provider: 'chatgpt' });
  assert.equal(new URL(chatSkill.url).searchParams.get('q'), chatSkill.prompt);
  assert.match(chatSkill.prompt, /Activity: Dot-to-dot\nLearner’s age: 7\nPage: A4 landscape/);
  assert.ok(chatSkill.prompt.includes(worksheet.topic) && chatSkill.prompt.includes(worksheet.notes));
  assert.ok(chatSkill.prompt.length < chatDraft.prompt.length);
  assert.doesNotMatch(chatDraft.prompt, /https?:\/\//);
  const skillUrl = new URL(chatSkill.prompt.match(/https:\/\/\S+/)[0]);
  assert.equal(skillUrl.origin, 'https://raw.githubusercontent.com');
  assert.ok(skillUrl.pathname.endsWith('/skills/dot-to-dot/SKILL.md'));
  const { readFile } = await import('node:fs/promises');
  await assert.rejects(readFile(new URL('../skills/printable-worksheet/SKILL.md', import.meta.url), 'utf8'));
  for (const [activityKey, { label }] of Object.entries(worksheetActivities)) {
    const slug = worksheetSkillName(label);
    const activitySkillFile = await readFile(new URL(`../skills/${slug}/SKILL.md`, import.meta.url), 'utf8');
    assert.match(activitySkillFile, new RegExp(`^---\\s*[\\r\\n]+name: ${slug}\\b`));
    assert.ok(activitySkillFile.includes(`# ${label}`), label);
    const activitySkillPrompt = prepareWorksheet({ ...worksheet, activity: activityKey, provider: 'chatgpt' }).skill.prompt;
    assert.ok(activitySkillPrompt.includes(`Read and follow the ${slug} skill at ${worksheetSkillUrl(label)}`), activityKey);
  }
  for (const label of ['School Project Ideas', 'STEM Inventor Lab', 'Story Studio']) {
    const slug = worksheetSkillName(label);
    const extraSkillFile = await readFile(new URL(`../skills/${slug}/SKILL.md`, import.meta.url), 'utf8');
    assert.match(extraSkillFile, new RegExp(`^---\\s*[\\r\\n]+name: ${slug}\\b`));
    assert.ok(extraSkillFile.includes(`# ${label}`), label);
  }
  assert.equal(new URL(chatDraft.url).origin, 'https://chatgpt.com');
  assert.equal(new URL(chatDraft.url).searchParams.get('q'), chatDraft.prompt);
  assert.match(chatDraft.prompt, /297 mm wide × 210 mm high/);
  assert.match(chatDraft.prompt, /aspect ratio to 297:210/);
  assert.match(chatDraft.prompt, /3508 × 2480 px at 300 ppi/);
  assert.match(chatDraft.prompt, /12 mm of blank white margin.*273 mm wide × 186 mm high safe area/);
  assert.match(chatDraft.prompt, /Fit the whole page inside it and add white padding/);
  const portraitDraft = prepareWorksheet({ ...worksheet, landscape: false, provider: 'chatgpt' }).full;
  assert.match(portraitDraft.prompt, /aspect ratio to 210:297/);
  assert.match(portraitDraft.prompt, /2480 × 3508 px at 300 ppi/);
  assert.match(portraitDraft.prompt, /186 mm wide × 273 mm high safe area/);
  const colourByNumber = { ...worksheet, activity: 'colour-by-number', topic: 'A child playing soccer', provider: 'chatgpt' };
  const { skill: numberedSkill, full: numbered } = prepareWorksheet({ ...colourByNumber,
    numberedPicture: { colours: ['Teal', 'Orange', 'Purple', 'Pink'], detail: 'detailed', gender: 'girl' }
  });
  for (const detail of ['1 = Teal, 2 = Orange, 3 = Purple, 4 = Pink', '22–30 regions', 'portray a girl']) {
    assert.ok(numberedSkill.prompt.includes(detail));
  }
  assert.match(numbered.prompt, /1 = Teal, 2 = Orange, 3 = Purple, 4 = Pink/);
  assert.match(numbered.prompt, /one large, upright numeral fully inside each region/);
  assert.match(numbered.prompt, /22–30 regions/);
  assert.match(numbered.prompt, /If the scene includes a child character, portray a girl/);
  assert.match(numbered.prompt, /12 mm of blank white margin/);
  const numberedDefaults = prepareWorksheet(colourByNumber).full.prompt;
  assert.match(numberedDefaults, /1 = Red, 2 = Yellow, 3 = Green, 4 = Blue/);
  assert.doesNotMatch(numberedDefaults, /portray a/);
  const automaticColours = prepareWorksheet({ ...colourByNumber,
    numberedPicture: { colours: null, detail: 'medium', gender: 'boy' }
  }).full.prompt;
  assert.match(automaticColours, /Choose colours appropriate for the theme and age/);
  assert.match(automaticColours, /14–20 regions/);
  assert.match(automaticColours, /portray a boy/);
  assert.doesNotMatch(automaticColours, /\d+ = |numbered colour key/i);
  assert.match(chatDraft.prompt, /Stars & planets.*Dot-to-dot.*Use 1–15\./s);
  assert.match(chatDraft.prompt, /Generate the image directly.*Do not ask the user any follow-up questions\./);
  const { full: claudeDraft, skill: claudeSkill } = prepareWorksheet({ ...worksheet, provider: 'claude' });
  assert.equal(new URL(claudeSkill.url).searchParams.get('q'), chatSkill.prompt);
  const claudeUrl = new URL(claudeDraft.url);
  assert.equal(claudeUrl.origin + claudeUrl.pathname, 'https://claude.ai/new');
  assert.equal(claudeUrl.searchParams.get('q'), chatDraft.prompt);
  for (const provider of ['gemini', 'copilot', 'other']) {
    const drafts = prepareWorksheet({ ...worksheet, provider });
    assert.equal(drafts.skill.prompt, chatSkill.prompt);
    assert.equal(drafts.full.prompt, chatDraft.prompt);
    assert.equal(drafts.full.url, drafts.skill.url);
  }
  const wordDrafts = prepareWorksheet({ ...worksheet, activity: 'word-search', provider: 'chatgpt',
    practiceWords: ['orbit', 'star', 'moon'] });
  for (const draft of Object.values(wordDrafts)) assert.ok(draft.prompt.includes('orbit, star, moon'));
  const bridge = inventorMissions.bridge;
  const { full: challenge, skill: challengeSkill } = prepareInventorChallenge({
    age: '8', mission: bridge.mission, materials: bridge.materials, minutes: String(bridge.minutes),
    skill: bridge.skill, paper: 'letter', landscape: false, provider: 'claude'
  });
  assert.ok(challengeSkill.prompt.includes('Read and follow the stem-inventor-lab skill at'));
  assert.ok(challengeSkill.prompt.includes('/skills/stem-inventor-lab/SKILL.md'));
  for (const field of [bridge.mission, bridge.materials, '20 minutes', bridge.skill, 'US Letter portrait']) {
    assert.ok(challengeSkill.prompt.includes(field));
  }
  assert.equal(new URL(challenge.url).searchParams.get('q'), challenge.prompt);
  assert.match(challenge.prompt, /US Letter portrait page \(8\.5 in wide × 11 in high\)/);
  assert.match(challenge.prompt, /0\.5 in of blank white margin.*7\.5 in wide × 10 in high safe area/);
  assert.ok(challenge.prompt.includes(bridge.mission));
  assert.ok(challenge.prompt.includes(bridge.materials));
  assert.match(challenge.prompt, /Time available: 20 minutes.*Skill focus: Measuring and comparing.*change just one feature.*blank table/s);
  assert.match(form, /<div class="ai-byok" hidden="">/);
  assert.match(form, /role="tab" aria-selected="true" aria-controls="ai-image-panel"[^>]*>Image generation<\/button>/);
  assert.match(form, /role="tab" aria-selected="false" aria-controls="ai-math-panel"[^>]*>Math worksheet<\/button>/);
  assert.match(form, /role="tab" aria-selected="false" aria-controls="ai-neighbors-panel"[^>]*>Number Neighbors<\/button>/);
  assert.equal((form.match(/name="apiKey"/g) ?? []).length, 1);
  assert.ok(form.indexOf('Shared AI settings') < form.indexOf('role="tablist" aria-label="BYOK activities"'));
  assert.match(form, /role="tabpanel" aria-labelledby="ai-image-tab"/);
  const math = renderToStaticMarkup(createElement(MathWorksheet, { questions: [{ left: 9, right: 2, operation: '-' }] }));
  assert.match(math, /9 − 2 = /);
  assert.match(math, /Answer key<\/summary><ol><li>7<\/li>/);
  assert.match(form, /aria-pressed="true">All<\/button>/);
  for (const label of ['Text', 'Image', 'Other']) {
    assert.ok(form.includes(`aria-pressed="false">${label}</button>`));
  }
  for (const label of ['Additional instructions', 'Cognizant nsDeploy', 'Direct API', 'OpenAI API key', 'Verify key', 'Google Gemini', 'Anthropic Claude', 'Mozilla.ai Otari', '$0.25 in / $2.00 out per 1M tokens']) {
    assert.ok(form.includes(label), `Missing form control: ${label}`);
  }
  assert.equal(form.match(/type="password"/g)?.length, 1);
  assert.equal(form.match(/name="provider"/g)?.length, 1);
  const imageStep = { step: 1, provider: 'Google Gemini', model: 'image-model', task: 'image', url: 'https://example.test', body: {} };
  const renderReview = (busy, ...steps) => renderToStaticMarkup(createElement(RequestReview, {
    busy, approving: null, onApprove() {}, review: { session: 'test', templates: [], notices: [], steps }
  }));
  assert.doesNotMatch(renderReview(true, { ...imageStep, state: 'waiting' }), /<progress/);
  assert.match(renderReview(true, { ...imageStep, state: 'sent' }), /<progress aria-label="Generating the picture…"><\/progress>/);
  assert.match(renderReview(true, { ...imageStep, state: 'finished' }), /<progress aria-label="Preparing your worksheets…"><\/progress>/);
  assert.doesNotMatch(renderReview(true, { ...imageStep, state: 'finished' }, { ...imageStep, step: 2, state: 'waiting' }), /<progress/);
  const paused = renderReview(true, { ...imageStep, task: 'drawing', state: 'finished', output: { text: '<example>', truncated: false } },
    { ...imageStep, step: 2, task: 'review', state: 'waiting' });
  assert.match(paused, /Reported token usage.*Waiting for approval · Worksheet safety review.*Approve and send this request/);
  assert.match(paused, /Model response · Line art generation.*&lt;example&gt;/);
  const mathReview = renderReview(false,
    { ...imageStep, task: 'math-draft', state: 'finished', usage: { total: 20 }, output: { text: 'draft', truncated: false } },
    { ...imageStep, step: 2, task: 'math', state: 'finished', usage: { total: 30 }, output: { text: 'checked problems', truncated: false } });
  assert.match(mathReview, /Math worksheet generation · 50 total/);
  assert.match(mathReview, /Model response · Math worksheet draft<\/summary>.*>draft<\/pre>/);
  assert.match(mathReview, /Model response · Math worksheet generation<\/summary>.*>checked problems<\/pre>/);
  assert.doesNotMatch(renderReview(false, { ...imageStep, state: 'sent' }), /<progress/);
  const response = await fetch(`${origin}/api/colouring/generate`, {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...input, type: 'both' })
  });
  const body = await response.json();
  assert.equal(response.status, 200, body.error);
  assert.deepEqual(body.images.map(({ type }) => type), ['full', 'half']);
});

test('catalog verification rejects bad keys and groups listed models without inference calls', async (t) => {
  const { catalog, calls } = await setup(t, (url) => ({ planning: { openrouter: { url } } }), (call, response) => {
    if (call.url === '/v1/key') {
      response.statusCode = call.auth === 'Bearer rejected' ? 401 : 200;
      response.end('{}');
    } else if (call.url === '/v1/models') {
      response.end(JSON.stringify({ data: [
        { id: 'example/free', pricing: { prompt: '0', completion: '0', request: '0' } },
        { id: 'example/paid', pricing: { prompt: '0', completion: '0.00001' } },
        { id: 'example/unspecified', pricing: { request: '0' } },
        { id: 'openai/embedding-v3' }
      ] }));
    } else if (call.url === '/v1/images/models') {
      response.end(JSON.stringify({ data: [{ id: 'example/drawing' }] }));
    } else return false;
    return true;
  });
  assert.equal((await catalog('openrouter', 'rejected')).status, 403);
  assert.equal(calls.length, 1, 'A rejected key must not be treated as valid because the public catalog responds.');
  const catalogResult = await catalog('openrouter', 'accepted');
  assert.equal(catalogResult.status, 200);
  assert.deepEqual(await catalogResult.json(), {
    verified: true,
    models: [
      { id: 'example/drawing', kind: 'image', tier: 'unknown' },
      { id: 'example/free', kind: 'text', tier: 'free', price: { input: 0, output: 0 } },
      { id: 'example/paid', kind: 'text', tier: 'billable', price: { input: 0, output: 10 } },
      { id: 'example/unspecified', kind: 'text', tier: 'unknown' },
      { id: 'openai/embedding-v3', kind: 'other', tier: 'unknown' }
    ]
  });
  assert.deepEqual(calls.slice(0, 2).map(({ url }) => url), ['/v1/key', '/v1/key']);
  assert.deepEqual(calls.slice(2).map(({ url }) => url).sort(), ['/v1/images/models', '/v1/models']);
});

test('OpenRouter image price lookup keeps USD per image separate from USD per million tokens', async (t) => {
  const { base, calls } = await setup(t, (url) => ({ planning: { openrouter: { url } } }), (call, response) => {
    if (call.url !== '/v1/images/models/example/drawing/endpoints') return false;
    response.end(JSON.stringify({ endpoints: [{ pricing: [
      { billable: 'input_text', unit: 'token', cost_usd: .000002 },
      { billable: 'output_image', unit: 'image', cost_usd: .05 }
    ] }] }));
    return true;
  });
  const response = await fetch(`${base}/api/colouring/models`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer catalog-key' },
    body: JSON.stringify({ provider: 'openrouter', model: 'example/drawing' })
  });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { id: 'example/drawing', kind: 'image', tier: 'billable', price: { input: 2, perImage: .05 } });
  assert.equal(calls.length, 1);
});

test('catalog uses native Claude authentication and classifies Gemini models by output', async (t) => {
  const { catalog, calls } = await setup(t, (url) => ({ planning: { anthropic: { url }, gemini: { url } } }),
    (call, response) => {
      if (!call.url.startsWith('/v1/models')) return false;
      response.end(JSON.stringify({ data: [
        { id: 'gpt-image-2.6-flare' },
        { id: 'gpt-5-mini' },
        { name: 'models/gemini-4-hydrogen', supportedGenerationMethods: ['generateContent'] },
        { name: 'models/gemini-4-neon', supportedGenerationMethods: ['generateContent'] },
        { name: 'models/gemini-embedding-2', supportedGenerationMethods: ['embedContent'] }
      ] }));
      return true;
    });
  const claude = await catalog('anthropic', 'claude-catalog-key');
  assert.equal(claude.status, 200);
  assert.equal(calls[0].auth, undefined);
  assert.equal(calls[0].apiKey, 'claude-catalog-key');
  const gemini = await catalog('gemini', 'gemini-catalog-key');
  assert.equal(calls[1].geminiKey, 'gemini-catalog-key');
  assert.equal(calls[1].auth, undefined);
  const { models } = await gemini.json();
  assert.ok(models.some(({ id, tier }) => id === 'gemini-4-hydrogen' && tier === 'free'));
  assert.ok(models.some(({ id, tier }) => id === 'gemini-4-neon' && tier === 'billable'));
  assert.ok(models.some(({ id, kind }) => id === 'gemini-embedding-2' && kind === 'other'));
  const openai = await catalog('openai');
  const openAiModels = (await openai.json()).models;
  assert.deepEqual(openAiModels.find(({ id }) => id === 'gpt-image-2.6-flare'), {
    id: 'gpt-image-2.6-flare', kind: 'image', tier: 'billable', price: { input: 5, imageOutput: 30 }
  });
  assert.ok(openAiModels.some(({ id, kind }) => id === 'gpt-5-mini' && kind === 'text'));
});

test('a text model creates printable line art using only the chosen provider', async (t) => {
  const { generate, calls } = await setup(t, (url) => ({ apiKey: '', planning: { gemini: { url } } }), (call, response) => {
    if (!call.url.endsWith(':generateContent')) return false;
    const text = call.body.systemInstruction.parts[0].text.startsWith('Check') ? 'SAFE' : shapes;
    geminiReply(response, { text: 'Internal thought', thought: true }, { text });
    return true;
  });
  const response = await generate({ ...input, provider: 'gemini', model: 'models/gemini-4-neon' }, { Authorization: 'Bearer gemini-key' });
  const result = await response.json();
  assert.equal(response.status, 200, result.error);
  assert.equal(calls.length, 2);
  assert.ok(calls.every(({ auth, geminiKey, url }) => !auth && geminiKey === 'gemini-key' && url === '/v1/models/gemini-4-neon:generateContent'));
  const [image] = result.images;
  assert.match(image.src, /^data:image\/svg\+xml;base64,/);
  assert.match(Buffer.from(image.src.split(',')[1], 'base64').toString(), /<path d="M 100 200/);
});

test('a custom native model ID uses the selected provider and a single credential', async (t) => {
  const { generate, calls } = await setup(t, (url) => ({ apiKey: '', planning: { gemini: { url } } }), (call, response) => {
    if (!call.url.endsWith('/interactions')) return false;
    response.end(JSON.stringify({
      output_image: { type: 'image', data: 'unusable preview payload' },
      steps: [{ type: 'model_output', content: [{ type: 'image', data: pixel }] }]
    }));
    return true;
  });
  const response = await generate({ ...input, provider: 'gemini', model: 'custom-renderer', output: 'image', type: 'half' }, { Authorization: 'Bearer gemini-key' });
  const result = await response.json();
  assert.equal(response.status, 200, result.error);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, '/v1/interactions');
  assert.equal(calls[0].geminiKey, 'gemini-key');
  assert.equal(calls[0].auth, undefined);
  assert.equal(calls[0].body.model, 'custom-renderer');
  assert.match(calls[0].body.input[0].text, /visibly unfinished/);
  assert.equal(result.images[0].src, `data:image/png;base64,${pixel}`);
});

test('Gemini review distinguishes usable image output from a text-only response with usage', async (t) => {
  const logs = [];
  const key = 'unit-test-gemini-key';
  const outputText = 'private provider response';
  const { base } = await setup(t, (url) => ({ debug: true, planning: { gemini: { url } } }), ({ body }, response) => {
    const output = body.model === 'text-only' ? [{ type: 'text', text: outputText }] : [{ type: 'image', data: pixel }];
    response.end(JSON.stringify({
      status: 'completed', outputs: output,
      usage: { total_input_tokens: 367, total_output_tokens: 18027, total_tokens: 18394 }
    }));
    return true;
  }, (line) => logs.push(line));

  for (const model of ['text-only', 'image-model']) {
    const events = [];
    let session;
    const request = { ...input, provider: 'gemini', output: 'image', model };
    for await (const event of reviewEvents(await reviewRequest(base, request, key))) {
      events.push(event);
      if (event.type === 'template') session = event.session;
      if (event.type === 'request') assert.equal((await approveStep(base, session, event.request.step)).status, 200);
    }
    assert.deepEqual(events.map(({ type }) => type), ['template', 'request', 'usage', model === 'text-only' ? 'error' : 'result']);
    assert.deepEqual(events[2].usage, { input: 367, output: 18027, total: 18394 });
    if (model === 'text-only') assert.match(events[3].error, /Gemini returned text only/);
    else assert.equal(events[3].images[0].src, `data:image/png;base64,${pixel}`);
  }

  assert.ok(logs.every((line) => [key, input.objects, input.instructions, outputText, pixel].every((secret) => !line.includes(secret))));
  const records = logs.map((line) => JSON.parse(line.slice('[PlaySpark AI] '.length)))
    .filter(({ event }) => event !== 'worksheet.awaiting_approval' && event !== 'worksheet.request_approved');
  assert.deepEqual(records.slice(0, 4).map(({ event }) => event), ['worksheet.started', 'image.response', 'gemini.output', 'worksheet.failed']);
  assert.equal(new Set(records.slice(0, 4).map(({ run }) => run)).size, 1);
  assert.equal(records[2].textParts, 1);
  assert.equal(records[6].imageFormat, 'image/png');
  assert.equal(records[7].images, 1);
});

test('worksheet shape data cannot inject markup or bypass the suitability check', async (t) => {
  const { generate } = await setup(t, (url) => ({ planning: { gemini: { url } } }), (call, response) => {
    if (!call.url.endsWith(':generateContent')) return false;
    const { text: content } = call.body.contents[0].parts[0];
    const answer = call.body.systemInstruction.parts[0].text.startsWith('Check') ? 'UNSUITABLE'
      : content.includes('invalid shape') ? JSON.stringify([{ type: 'path', d: 'M 10 20" onload="evil()' }]) : shapes;
    geminiReply(response, { text: answer });
    return true;
  });
  const headers = { Authorization: 'Bearer gemini-key' };
  const request = { ...input, provider: 'gemini', model: 'gemini-4-neon' };
  assert.equal((await generate({ ...request, objects: 'invalid shape' }, headers)).status, 502);
  const rejected = await generate(request, headers);
  assert.equal(rejected.status, 422);
  assert.deepEqual(Object.keys(await rejected.json()), ['error']);
});

test('Gemma is sent one user prompt and compatible text responses can contain structured content parts', async (t) => {
  const { generate, calls } = await setup(t, (url) => ({ planning: { gemini: { url }, compatible: { url } } }), (call, response) => {
    if (call.url.endsWith(':generateContent')) {
      const { text } = call.body.contents[0].parts[0];
      geminiReply(response, { text: text.startsWith('Check') ? 'SAFE' : shapes });
      return true;
    }
    if (call.url === '/v1/chat/completions') {
      const text = call.body.messages[0].content.startsWith('Check') ? 'SAFE' : JSON.stringify({ shapes: JSON.parse(shapes) });
      response.end(JSON.stringify({ choices: [{ message: { content: [{ type: 'text', text }] } }] }));
      return true;
    }
    return false;
  });
  const headers = { Authorization: 'Bearer test-key' };
  const gemma = await generate({ ...input, provider: 'gemini', model: 'gemma-4-31b-it' }, headers);
  assert.equal(gemma.status, 200);
  assert.ok(calls.every(({ body }) => !body.systemInstruction && body.contents.length === 1));
  const compatible = await generate({ ...input, provider: 'compatible', model: 'workspace-text-model' }, headers);
  assert.equal(compatible.status, 200);
  assert.match((await compatible.json()).images[0].src, /^data:image\/svg\+xml;base64,/);
});

test('Gemini errors distinguish a model mismatch, rejected key, and quota without echoing the provider body', async (t) => {
  const { generate, calls } = await setup(t, (url) => ({ planning: { gemini: { url } } }), (call, response) => {
    if (!call.url.endsWith(':generateContent')) return false;
    const failure = call.url.includes('missing') ? [404, 'NOT_FOUND']
      : call.url.includes('invalid-key') ? [400, 'API_KEY_INVALID'] : [429, 'RESOURCE_EXHAUSTED'];
    response.statusCode = failure[0];
    response.end(JSON.stringify({ error: { status: failure[1], message: 'secret from upstream' } }));
    return true;
  });
  const headers = { Authorization: 'Bearer unit-test-key' };
  for (const [model, status, hint] of [
    ['gemini-missing', 400, /HTTP 404.*Reload the catalog/],
    ['gemini-invalid-key', 403, /HTTP 400.*Check the API key/],
    ['gemini-full-quota', 429, /HTTP 429.*quota/]
  ]) {
    const response = await generate({ ...input, provider: 'gemini', model }, headers);
    assert.equal(response.status, status);
    const { error } = await response.json();
    assert.match(error, hint);
    assert.doesNotMatch(error, /secret from upstream|unit-test-key/);
  }
  assert.equal(calls.length, 3);
});

test('native REST providers use their own endpoints and reject hosted image URLs', async (t) => {
  const providers = ['grok', 'otari', 'openrouter', 'together', 'compatible'];
  const { generate, calls } = await setup(t, (url) => ({
    apiKey: '',
    planning: Object.fromEntries(providers.map((id) => [id, { url }]))
  }), (call, response) => {
    if (!['/v1/images', '/v1/images/generations'].includes(call.url)) return false;
    const data = call.body.model === 'remote-output' ? { url: 'https://example.invalid/image.png' } : { b64_json: pixel };
    response.end(JSON.stringify({ data: [data] }));
    return true;
  });
  for (const provider of providers) {
    const response = await generate({ ...input, provider, output: 'image', model: 'my-native-model' }, { Authorization: `Bearer ${provider}-key` });
    const result = await response.json();
    assert.equal(response.status, 200, result.error);
    assert.equal(calls.at(-1).url, provider === 'openrouter' ? '/v1/images' : '/v1/images/generations');
    assert.equal(calls.at(-1).auth, `Bearer ${provider}-key`);
    assert.equal(calls.at(-1).body.model, 'my-native-model');
    assert.equal(result.images[0].src, `data:image/png;base64,${pixel}`);
  }
  const rejected = await generate({ ...input, provider: 'compatible', output: 'image', model: 'remote-output' },
    { Authorization: 'Bearer gateway-key' });
  assert.equal(rejected.status, 502);
  assert.equal(calls.length, providers.length + 1);
});

test('Otari forwards GPT Image requests without the legacy response_format field', async (t) => {
  const { generate, calls } = await setup(t, (url) => ({ planning: { otari: { url } } }), (call, response) => {
    if (call.url !== '/v1/images/generations') return false;
    if (Object.hasOwn(call.body, 'response_format')) {
      response.statusCode = 400;
      response.end(JSON.stringify({ detail: 'response_format is unsupported for GPT Image models.' }));
    } else response.end(JSON.stringify({ data: [{ b64_json: pixel }] }));
    return true;
  });
  for (const model of ['openai/gpt-image-2.6-flare', 'openai:gpt-image-2.6-flare']) {
    const response = await generate({ ...input, provider: 'otari', model }, { Authorization: 'Bearer test-otari-key' });
    const body = await response.json();
    assert.equal(response.status, 200, body.error);
    assert.equal(calls.at(-1).body.model, model);
    assert.equal(calls.at(-1).body.size, '1024x1536');
    assert.equal(calls.at(-1).body.output_format, 'png');
    assert.equal(body.images[0].src, `data:image/png;base64,${pixel}`);
  }
  assert.equal(calls.filter(({ url }) => url === '/v1/images/generations').length, 2);
});

test('Otari blocks a Qwen image dispatch when only DashScope is listed and lets the user pin an image-capable offering', async (t) => {
  let hasAlternative = false;
  const selector = 'image-gateway:qwen-image';
  const { base, generate, calls } = await setup(t, (url) => ({ planning: { otari: { url } } }), (call, response) => {
    if (call.url === '/v1/catalog/models/alibaba/qwen-image') {
      response.end(JSON.stringify({ offerings: [
        { provider_type: 'dashscope', selector: 'dashscope:qwen-image', endpoints: ['/images/generations'] },
        ...(hasAlternative ? [{ provider_type: 'openai', selector, endpoints: ['/images/generations'] }] : [])
      ] }));
      return true;
    }
    if (call.url === '/v1/images/generations') {
      response.end(JSON.stringify({ data: [{ b64_json: pixel }] }));
      return true;
    }
    return false;
  });
  const headers = { Authorization: 'Bearer otari-key', 'Content-Type': 'application/json' };
  const model = 'alibaba/qwen-image';
  const request = { ...input, provider: 'otari', model, output: 'image' };
  const unavailable = await generate(request, headers);
  assert.equal(unavailable.status, 422);
  assert.match((await unavailable.json()).error, /no provider that can generate images/);
  assert.ok(calls.every(({ url }) => url.startsWith('/v1/catalog/')));

  hasAlternative = true;
  const result = await fetch(`${base}/api/colouring/models`, {
    method: 'POST', headers, body: JSON.stringify({ provider: 'otari', model })
  });
  assert.deepEqual(await result.json(), { availability: 'available', needsPinnedRoute: true, selectors: [selector] });
  const mixed = await generate(request, headers);
  assert.equal(mixed.status, 422);
  assert.match((await mixed.json()).error, /Choose an image-capable Otari route/);
  assert.ok(calls.every(({ url }) => url.startsWith('/v1/catalog/')));

  const pinned = await generate({ ...request, model: selector }, headers);
  assert.equal(pinned.status, 200);
  assert.equal(calls.at(-1).body.model, selector);
  assert.ok(calls.every(({ auth }) => auth === 'Bearer otari-key'));
});

test('Otari image errors include the safe diagnostic and request ID', async (t) => {
  const secret = 'unit-test-otari-secret';
  const { generate, calls } = await setup(t, (url) => ({ planning: { otari: { url } } }), (call, response) => {
    if (call.url !== '/v1/images/generations') return false;
    const notConfigured = call.body.model === 'unconfigured-image';
    response.statusCode = notConfigured ? 424 : 400;
    response.setHeader('Otari-Request-ID', 'otari-req_123');
    response.end(JSON.stringify({
      detail: notConfigured ? 'Provider not configured.' : `Unsupported image parameter near ${secret} https://example.invalid/private`
    }));
    return true;
  });
  const headers = { Authorization: `Bearer ${secret}` };
  const invalid = await generate({ ...input, provider: 'otari', model: 'unit-image-model' }, headers);
  assert.equal(invalid.status, 400);
  const { error } = await invalid.json();
  assert.match(error, /unit-image-model \(HTTP 400\)/);
  assert.match(error, /Unsupported image parameter/);
  assert.match(error, /Otari request ID otari-req_123/);
  assert.doesNotMatch(error, /unit-test-otari-secret|example\.invalid/);
  const unavailable = await generate({ ...input, provider: 'otari', model: 'unconfigured-image' }, headers);
  assert.equal(unavailable.status, 502);
  assert.match((await unavailable.json()).error, /HTTP 424.*upstream provider credentials/);
  assert.equal(calls.length, 2);
});

test('Otari offers a pinned route for approval after an unsupported upstream and records the serving selector', async (t) => {
  const model = 'alibaba/qwen-image';
  const selectedRoute = 'image-host:Qwen/Qwen-Image';
  const { base, generate, calls } = await setup(t, (url) => ({ planning: { otari: { url } } }), (call, response) => {
    if (call.url === '/v1/catalog/models/alibaba/qwen-image') {
      response.end(JSON.stringify({ offerings: [
        { provider_type: 'openai', selector: 'chat-host:qwen-image', endpoints: ['/images/generations'] },
        { provider_type: 'openai', selector: selectedRoute, endpoints: ['/images/generations'] }
      ] }));
      return true;
    }
    if (call.url !== '/v1/images/generations') return false;
    if (call.body.model === model) {
      response.statusCode = 400;
      response.setHeader('Otari-Error-Provider', 'chat-host');
      response.setHeader('Otari-Request-ID', 'failed-request');
      response.end(JSON.stringify({ detail: "Provider doesn't support image generation." }));
      return true;
    }
    response.setHeader('Otari-Provider', 'image-host');
    response.setHeader('Otari-Model', 'Qwen/Qwen-Image');
    response.setHeader('Otari-Request-ID', 'successful-request');
    response.end(JSON.stringify({ data: [{ b64_json: pixel }] }));
    return true;
  });
  const request = { ...input, provider: 'otari', model, output: 'image', count: 2 };
  const rejected = await generate(request, { Authorization: 'Bearer otari-key' });
  assert.equal(rejected.status, 400);
  assert.match((await rejected.json()).error, /chat-host.*image-host:Qwen\/Qwen-Image/);
  assert.equal(calls.filter(({ url }) => url === '/v1/images/generations').length, 1);

  calls.length = 0;
  let session;
  const approved = [];
  let notice;
  let result;
  for await (const event of reviewEvents(await reviewRequest(base, request, 'otari-key'))) {
    if (event.type === 'template') session = event.session;
    if (event.type === 'notice') notice = event.message;
    if (event.type === 'request') {
      assert.equal(calls.filter(({ url }) => url === '/v1/images/generations').length, approved.length);
      approved.push(event.request.model);
      assert.equal((await approveStep(base, session, event.request.step)).status, 200);
    }
    if (event.type === 'error' || event.type === 'result') result = event;
  }
  assert.match(notice, /chat-host.*failed-request.*image-host:Qwen\/Qwen-Image/);
  assert.deepEqual(approved, [model, selectedRoute, selectedRoute]);
  assert.equal(result.type, 'result', JSON.stringify(result));
  assert.deepEqual(result.images.map(({ otariRoute }) => otariRoute), Array(2).fill({
    model, selector: selectedRoute, requestId: 'successful-request'
  }));
  const pinned = await generate({ ...request, otariRoute: selectedRoute, count: 1 }, { Authorization: 'Bearer otari-key' });
  assert.equal(pinned.status, 200);
  assert.equal(calls.at(-1).body.model, selectedRoute);
  assert.equal((await pinned.json()).images[0].otariRoute.model, model);
});

test('Otari catalog uses advertised image routes and explains a region mismatch', async (t) => {
  const { catalog } = await setup(t, (url) => ({ planning: { otari: { url } } }), (call, response) => {
    if (call.url !== '/v1/models') return false;
    if (call.auth === 'Bearer wrong-region') response.statusCode = 421;
    response.end(JSON.stringify({ data: [
      { id: 'worksheet-renderer', endpoints: ['/images/generations', '/images/edits'] },
      { id: 'image-describer', endpoints: ['/chat/completions'] }
    ] }));
    return true;
  });
  const result = await catalog('otari', 'right-region');
  assert.equal(result.status, 200);
  assert.deepEqual((await result.json()).models.map(({ id, kind }) => [id, kind]),
    [['image-describer', 'text'], ['worksheet-renderer', 'image']]);
  const rejected = await catalog('otari', 'wrong-region');
  assert.equal(rejected.status, 400);
  assert.match((await rejected.json()).error, /different region.*AI_OTARI_BASE_URL/);
});

test('nsDeploy runs its real agent graph with the configured model and request key', {
  skip: !process.env.AI_NSDEPLOY_RUNTIME && 'Set AI_NSDEPLOY_RUNTIME to run the real Engine integration.'
}, async (t) => {
  const { calls, generate } = await setup(t, (url) => ({
    nsdeployRuntime: process.env.AI_NSDEPLOY_RUNTIME,
    planning: { otari: { url: `${url}/planner` } }
  }), (call, response) => {
    if (!call.url.endsWith('/chat/completions')) return false;
    if (!call.body.stream) {
      const content = call.body.messages[0].content.startsWith('Check') ? 'SAFE' : shapes;
      response.end(JSON.stringify({ choices: [{ message: { content } }] }));
      return true;
    }
    const { messages, model, tools = [] } = call.body;
    if (!tools.length) {
      stream(response, model, { content: 'Leave the rear wheel as a blank opening.' });
    } else {
      const completed = messages.filter(({ role }) => role === 'tool').length;
      if (completed >= 2) {
        stream(response, model, { content: 'Centre the car on the road, leaving the rear wheel as a blank opening.' });
      } else {
        const name = completed === 0 ? 'worksheet_illustrator' : 'worksheet_reviewer';
        stream(response, model, { tool_calls: [{
          index: 0, id: `agent_${completed}`, type: 'function', function: { name, arguments: '{"request":"Age five, half-drawn car"}' }
        }] }, 'tool_calls');
      }
    }
    return true;
  });
  const result = await generate({ ...input, type: 'half', engine: 'nsdeploy' }, { Authorization: 'Bearer byo-ns-test' });
  const body = await result.json();
  assert.equal(result.status, 200, JSON.stringify({ body, requests: calls.map(({ url, body }) => ({
    url, tools: body.tools?.map(({ function: tool }) => tool.name), roles: body.messages?.map(({ role }) => role)
  })) }));
  assert.equal(body.images[0].type, 'half');
  const models = calls.filter(({ url }) => url === '/v1/chat/completions');
  assert.equal(models.length, 5);
  assert.ok(models.every(({ body }) => body.model === 'gpt-5-mini'));
  assert.ok(calls.every(({ auth }) => auth === 'Bearer byo-ns-test'));
  assert.match(calls.find(({ url }) => url === '/v1/images/generations').body.prompt, /leaving the rear wheel as a blank opening/);

  calls.length = 0;
  const otherProvider = await generate({
    ...input, type: 'half', engine: 'nsdeploy', provider: 'otari', model: 'openai/custom-planner'
  }, { Authorization: 'Bearer otari-only' });
  assert.equal(otherProvider.status, 200, JSON.stringify(await otherProvider.json()));
  const alternateCalls = calls.filter(({ url }) => url.endsWith('/chat/completions'));
  assert.equal(alternateCalls.length, 7);
  assert.ok(alternateCalls.every(({ url, auth, body }) =>
    url === '/v1/planner/chat/completions' && auth === 'Bearer otari-only' && body.model === 'openai/custom-planner'));
  assert.ok(!calls.some(({ url }) => ['/v1/moderations', '/v1/images/generations'].includes(url)));
});

test('nsDeploy uses native Gemini function calls and replays signatures and function IDs', {
  skip: !process.env.AI_NSDEPLOY_RUNTIME && 'Set AI_NSDEPLOY_RUNTIME to run the real Engine integration.'
}, async (t) => {
  const { generate, calls } = await setup(t, (url) => ({
    nsdeployRuntime: process.env.AI_NSDEPLOY_RUNTIME, planning: { gemini: { url } }
  }), (call, response) => {
    if (!call.url.endsWith(':generateContent')) return false;
    const system = call.body.systemInstruction.parts[0].text;
    if (!call.body.tools) {
      const text = system.startsWith('Create a child-friendly') ? shapes : system.startsWith('Check the worksheet brief')
        ? 'SAFE' : 'Leave the rear wheel as a blank opening.';
      geminiReply(response, { text });
      return true;
    }
    const history = call.body.contents.flatMap(({ parts }) => parts);
    const completed = history.filter((part) => part.functionResponse).length;
    if (completed >= 2) {
      geminiReply(response, { text: 'Centre the car and leave the rear wheel blank.' });
    } else {
      const name = completed === 0 ? 'worksheet_illustrator' : 'worksheet_reviewer';
      geminiReply(response, {
        functionCall: { id: `gemini-call-${completed}`, name, args: { request: 'Car and road for age five.' } },
        thoughtSignature: `signature-${completed}`
      });
    }
    return true;
  });
  const result = await generate({
    ...input, engine: 'nsdeploy', provider: 'gemini', model: 'gemini-4-neon', type: 'half'
  }, { Authorization: 'Bearer gemini-planning-key' });
  const body = await result.json();
  assert.equal(result.status, 200, JSON.stringify(body));
  assert.match(body.images[0].src, /^data:image\/svg\+xml;base64,/);
  assert.equal(calls.length, 7);
  assert.ok(calls.every(({ url, auth, geminiKey }) =>
    url === '/v1/models/gemini-4-neon:generateContent' && !auth && geminiKey === 'gemini-planning-key'));
  const coordinator = calls.filter(({ body }) => body.tools);
  assert.equal(coordinator.length, 3);
  const replay = coordinator.at(-1).body.contents.flatMap(({ parts }) => parts);
  assert.deepEqual(replay.filter(({ functionCall }) => functionCall).map(({ thoughtSignature }) => thoughtSignature),
    ['signature-0', 'signature-1']);
  assert.deepEqual(replay.filter(({ functionResponse }) => functionResponse).map(({ functionResponse }) => functionResponse.id),
    ['gemini-call-0', 'gemini-call-1']);
});
