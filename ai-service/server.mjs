import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { readConfig } from './config.mjs';
import { buildColouringPrompt, validateColouring } from './colouring.mjs';
import { ActivityError } from './errors.mjs';
import { openAiClient } from './openai.mjs';
import { runWorksheetNetwork } from './nsdeploy/adapter.mjs';
import { createWorksheetRelay } from './nsdeploy/worksheet-relay.mjs';
import { providerCredential, validatePlan } from './planning.mjs';
import { loadCatalog, loadOpenRouterImagePrice, loadOtariImageRoutes } from './catalog.mjs';
import { looksLikeImageModel, modelIdPattern, nativeImageModels } from './contracts/models.ts';
import { generateNative } from './native-art.mjs';
import { drawWithTextModel, vectorInstructions } from './vector-art.mjs';
import { createRequestReviews } from './request-review.mjs';
import { generateMath, mathBrief, mathPreview, validateMath, validateMathQuestions } from './math.mjs';
import { neighborTimeoutMs, nextNeighborPuzzle, validateNeighborAttempts } from './number-neighbors.mjs';

async function worksheetNetwork(name, front, task, tools) {
  const file = `${name}.hocon`;
  const graph = await readFile(new URL(`./nsdeploy/${file}`, import.meta.url), 'utf8');
  return { name, front, task, tools: new Set(tools), file, graph, path: `/internal/nsdeploy/${name}` };
}
const [colouringNetwork, mathNetwork] = await Promise.all([
  worksheetNetwork('colouring', 'worksheet_coordinator', 'planning', ['worksheet_illustrator', 'worksheet_reviewer']),
  worksheetNetwork('math', 'math_coordinator', 'math', ['math_problem_writer'])
]);
const unsuitable = 'Choose a different subject or instructions for a children’s worksheet.';

function localNetwork(server, network) {
  const { address, family, port } = server.address();
  const hostname = family === 'IPv6' ? `[${address === '::' ? '::1' : address}]` : address === '0.0.0.0' ? '127.0.0.1' : address;
  return { url: `http://${hostname}:${port}${network.path}`, tools: network.tools, task: network.task };
}

async function readJson(request, maxBytes = 8192) {
  if (Number(request.headers['content-length']) > maxBytes) throw new ActivityError(413, 'The activity request is too large.');
  const chunks = [];
  let size = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > maxBytes) {
      request.resume();
      throw new ActivityError(413, 'The activity request is too large.');
    }
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new ActivityError(400, 'The activity request must be valid JSON.');
  }
}

function send(response, status, data) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(data));
}

export function createAiServer(config = readConfig(), writeLog = console.info) {
  const worksheetRelay = createWorksheetRelay();
  const reviews = createRequestReviews();
  let inFlight = 0;
  let catalogInFlight = 0;
  let recentStarts = [];
  let recentCatalogs = [];
  const server = createServer(async (request, response) => {
    const { method, url, headers } = request;
    if (worksheetRelay.matches(url)) return worksheetRelay.handle(request, response, readJson, send);

    // The engine loads only the locally configured agent graphs.
    if (method === 'GET') {
      for (const network of [colouringNetwork, mathNetwork]) {
        if (url === `${network.path}/agent-manifest.json`) return send(response, 200, {
          networks: [{ name: network.name, hocon: network.file, front_man: network.front }],
          llm_router: { base_url: config.providerUrl, byok_router: config.providerUrl, mock: false },
          allowed_peers: []
        });
        if (url === `${network.path}/${network.file}`) {
          response.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
          return response.end(network.graph);
        }
      }
    }
    const isCatalog = url === '/api/colouring/models';
    const isApproval = url === '/api/colouring/approve';
    const isReview = url === '/api/colouring/review';
    const isNeighbors = url === '/api/colouring/number-neighbors';
    if (!isCatalog && !isApproval && !isReview && !isNeighbors && url !== '/api/colouring/generate') {
      return send(response, 404, { error: 'AI endpoint not found.' });
    }

    const origin = headers.origin;
    if (origin) {
      const sameOrigin = origin === `http://${headers.host}` || origin === `https://${headers.host}`;
      if (!sameOrigin && !config.allowedOrigins.includes(origin)) {
        return send(response, 403, { error: 'This site cannot access the AI service.' });
      }
      response.setHeader('Access-Control-Allow-Origin', origin);
      response.setHeader('Vary', 'Origin');
    }
    if (method === 'OPTIONS') {
      response.writeHead(204, {
        'Access-Control-Allow-Methods': 'POST',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization'
      });
      return response.end();
    }
    if (method !== 'POST') {
      response.setHeader('Allow', 'POST, OPTIONS');
      return send(response, 405, { error: 'Use POST to generate an activity.' });
    }
    if (headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
      return send(response, 415, { error: 'Send activity data as JSON.' });
    }

    let started = false;
    let catalogStarted = false;
    let review;
    let log;
    const disconnected = new AbortController();
    response.once('close', () => disconnected.abort());
    const timeout = isNeighbors ? neighborTimeoutMs : isCatalog || isApproval ? 20_000 : 600_000;
    const signal = AbortSignal.any([disconnected.signal, AbortSignal.timeout(timeout)]);
    try {
      const body = await readJson(request);
      if (isApproval) {
        if (!reviews.approve(body?.session, body?.step, origin)) {
          return send(response, 409, { error: 'That request is no longer waiting for approval.' });
        }
        return send(response, 200, { approved: true });
      }
      const authorization = headers.authorization;
      const byok = authorization && /^Bearer ([!-~]{1,512})$/i.exec(authorization)?.[1];
      if (authorization !== undefined && !byok) throw new ActivityError(400, 'The supplied AI credential is invalid.');
      const now = Date.now();
      if (isCatalog) {
        const credential = providerCredential(config, body?.provider, byok);
        recentCatalogs = recentCatalogs.filter((time) => time > now - 60_000);
        if (catalogInFlight >= 4 || recentCatalogs.length >= 20) {
          throw new ActivityError(429, 'Too many model catalog requests. Try again in a minute.');
        }
        catalogStarted = true;
        catalogInFlight += 1;
        recentCatalogs.push(now);
        if (body.model !== undefined) {
          if (credential.id === 'otari') return send(response, 200, await loadOtariImageRoutes(credential, body.model, signal));
          if (credential.id !== 'openrouter') throw new ActivityError(400, 'This provider does not publish a separate image rate endpoint.');
          return send(response, 200, await loadOpenRouterImagePrice(credential, body.model, signal));
        }
        return send(response, 200, await loadCatalog(credential, signal));
      }
      if (isNeighbors) {
        if (!byok) throw new ActivityError(400, 'Add a shared API key to use the Number Neighbors tutor.');
        const attempts = validateNeighborAttempts(body?.attempts);
        const provider = providerCredential(config, body?.provider, byok);
        const model = body.model || provider.defaultModel;
        if (typeof model !== 'string' || !modelIdPattern.test(model) || looksLikeImageModel(model)) {
          throw new ActivityError(400, 'Choose a text model for Number Neighbors.');
        }
        recentStarts = recentStarts.filter((time) => time > now - 60_000);
        if (inFlight >= 2 || recentStarts.length >= 8) {
          throw new ActivityError(429, 'The AI studio is busy. Wait a moment before trying again.');
        }
        started = true;
        inFlight += 1;
        recentStarts.push(now);
        return send(response, 200, { puzzle: await nextNeighborPuzzle({ ...provider, model }, attempts, signal) });
      }
      const isMath = isReview && body?.activity === 'math';
      const input = isMath ? validateMath(body) : validateColouring(body);
      if (headers['x-planning-api-key'] !== undefined || body?.planningProvider || body?.planningModel || body?.imageModel) {
        throw new ActivityError(400, 'Reload the studio and select one provider and model for the worksheet.');
      }
      const provider = providerCredential(config, input.provider, byok);
      const model = input.model || (provider.id === 'openai' && input.output !== 'text' ? config.imageModel
        : input.output === 'image' ? nativeImageModels[provider.id]?.[0] : provider.defaultModel);
      if (!model) throw new ActivityError(400, `Choose a model for ${provider.label}.`);
      if (isMath && looksLikeImageModel(model)) throw new ActivityError(400, 'Choose a text model for the math worksheet.');
      const isNative = input.output === 'image' ||
        (input.output === 'auto' && (looksLikeImageModel(model) || (provider.id === 'openai' && !input.model)));
      if (isNative && !Object.hasOwn(nativeImageModels, provider.id)) {
        throw new ActivityError(400, `${provider.label} uses text models to draw worksheets. Choose a text model or select a provider with native image generation.`);
      }
      if (input.engine === 'nsdeploy' && !config.nsdeployRuntime) {
        throw new ActivityError(503, 'nsDeploy is unavailable. Set AI_NSDEPLOY_RUNTIME on the AI service to enable it.');
      }
      const plannerModel = isNative ? provider.defaultModel : model;
      if (input.engine === 'nsdeploy' && !plannerModel) {
        throw new ActivityError(400, 'Configure a default text model for this provider to use nsDeploy with native images, or select Direct API.');
      }
      recentStarts = recentStarts.filter((time) => time > now - 60_000);
      if (inFlight >= 2 || recentStarts.length >= 8) {
        response.setHeader('Retry-After', '60');
        throw new ActivityError(429, 'The AI studio is busy. Wait a moment before trying again.');
      }
      started = true;
      inFlight += 1;
      recentStarts.push(now);

      if (config.debug) {
        const run = randomUUID().slice(0, 8);
        const modelLabel = modelIdPattern.test(model) && !model.includes(provider.key) ? model : '[redacted]';
        log = (event, fields) => writeLog(`[PlaySpark AI] ${JSON.stringify({ run, event, provider: provider.id, model: modelLabel, ...fields })}`);
        log('worksheet.started', { engine: input.engine, output: isNative ? 'image' : 'text', count: input.count, type: isMath ? 'math' : input.type });
      }

      if (isMath) {
        review = reviews.open(response, origin, signal, [{ title: 'Math worksheet', prompt: mathPreview(input) }], log);
        const selected = { ...provider, model, log };
        const questions = input.engine === 'nsdeploy'
          ? validateMathQuestions(await runWorksheetNetwork(config, localNetwork(server, mathNetwork), selected,
            mathBrief(input), worksheetRelay, signal, review), input)
          : await generateMath(selected, input, signal, review);
        log?.('worksheet.completed', { questions: questions.length });
        return review.end({ type: 'math-result', questions });
      }

      if (provider.id === 'otari' && isNative && !input.otariRoute) {
        const routes = await loadOtariImageRoutes(provider, model, signal);
        if (routes.availability === 'unavailable') {
          throw new ActivityError(422, `Your Otari catalog lists no provider that can generate images for ${model}. Select another image model or render line art with an Otari text model.`);
        }
        if (routes.needsPinnedRoute) {
          throw new ActivityError(422, `Otari lists mixed image support for ${model}. Choose an image-capable Otari route in Model & API key before sending the request.`);
        }
      }
      const types = input.type === 'both' ? ['full', 'half'] : [input.type];
      if (isReview) {
        review = reviews.open(response, origin, signal, types.map((type) => ({
          title: type === 'full' ? 'Colour the picture' : 'Complete the drawing',
          prompt: isNative ? buildColouringPrompt(input, type) : `${vectorInstructions}\n\nWorksheet data\n${JSON.stringify({
            age: input.age, objects: input.objects, instructions: input.instructions, type, count: input.count
          }, null, 2)}`
        })), log);
      }
      const openai = provider.id === 'openai' ? openAiClient({ ...config, imageModel: model }, provider.key, signal, review) : null;
      if (openai && await openai.moderate([input.objects, input.instructions].filter(Boolean).join('\n'))) {
        throw new ActivityError(422, unsuitable);
      }
      const images = [];
      let nativeModel = input.otariRoute || model;
      for (const type of types) {
        signal.throwIfAborted();
        const brief = { age: input.age, objects: input.objects, instructions: input.instructions, type };
        const direction = input.engine === 'nsdeploy'
          ? validatePlan(await runWorksheetNetwork(config, localNetwork(server, colouringNetwork),
            { ...provider, model: plannerModel }, brief, worksheetRelay, signal, review), provider) : '';
        if (openai && direction && await openai.moderate(direction)) throw new ActivityError(422, unsuitable);
        if (isNative && openai) {
          const batch = await openai.generate(buildColouringPrompt(input, type, direction), input.count);
          for (const src of batch) {
            if (await openai.moderate([{ type: 'image_url', image_url: { url: src } }])) {
              throw new ActivityError(422, 'A generated picture did not pass the suitability check. Try a different prompt.');
            }
            images.push({ type, src });
          }
          continue;
        }
        for (let index = 0; index < input.count; index += 1) {
          if (isNative) {
            const image = await generateNative({ ...provider, model: nativeModel }, buildColouringPrompt(input, type, direction), signal, review, log);
            const otariRoute = image.otariRoute && { ...image.otariRoute, model };
            if (review && otariRoute) nativeModel = otariRoute.selector;
            images.push({ type, src: image.src, ...(otariRoute && { otariRoute }) });
          } else {
            const src = await drawWithTextModel({ ...provider, model, log }, { ...brief, direction, page: index + 1 }, signal, review);
            images.push({ type, src });
          }
        }
      }
      log?.('worksheet.completed', { images: images.length });
      if (review) review.end({ type: 'result', images });
      else send(response, 200, { images });
    } catch (error) {
      log?.('worksheet.failed', { reason: disconnected.signal.aborted ? 'disconnected' : signal.aborted ? 'timeout'
        : error instanceof ActivityError ? 'activity_error' : 'unexpected_error', status: error instanceof ActivityError ? error.status : undefined });
      if (disconnected.signal.aborted) return;
      if (review) {
        return review.end({
          type: 'error',
          error: error instanceof ActivityError ? error.message : signal.aborted
            ? 'The request review expired. Review the worksheet again.' : 'The AI service could not complete this activity. Try again.'
        });
      }
      if (error instanceof ActivityError) send(response, error.status, { error: error.message });
      else if (signal.aborted) send(response, 504, { error: isNeighbors ? 'The tutor took too long. Try again.'
        : isCatalog ? 'The model catalog took too long. Try again.' : 'Generation took too long. Try fewer pictures.' });
      else send(response, 502, { error: isCatalog ? 'The model catalog is unavailable. Try again.' : 'The AI service could not complete this activity. Try again.' });
    } finally {
      review?.close();
      if (started) inFlight -= 1;
      if (catalogStarted) catalogInFlight -= 1;
    }
  });
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const host = process.env.AI_HOST || '127.0.0.1';
  const port = Number(process.env.AI_PORT || 3001);
  createAiServer().listen(port, host, () => console.log(`PlaySpark AI listening on ${host}:${port}`));
}
