import { randomUUID } from 'node:crypto';
import { ActivityError, providerError, responseDiagnostic } from '../errors.mjs';
import { geminiContent, geminiText } from '../gemini.mjs';
import { postModel, responsePreviewLimit, tokenUsage } from '../model-request.mjs';

const relayPath = '/internal/nsdeploy/worksheet/';

function nativeRequest(messages, declarations, calls) {
  const system = [];
  const contents = [];
  for (const message of messages) {
    if (message.role === 'system') {
      if (typeof message.content === 'string') system.push({ text: message.content });
      continue;
    }
    const role = message.role === 'assistant' ? 'model' : 'user';
    const parts = [];
    if (message.role === 'tool') {
      const call = calls.get(message.tool_call_id)?.functionCall;
      if (!call) throw new ActivityError(502, 'nsDeploy did not identify the matching Gemini function call.');
      parts.push({ functionResponse: {
        ...(call.id && { id: call.id }), name: call.name, response: { output: message.content }
      } });
    } else {
      if (typeof message.content === 'string' && message.content) parts.push({ text: message.content });
      for (const tool of message.tool_calls ?? []) {
        const part = calls.get(tool.id);
        if (!part) throw new ActivityError(502, 'nsDeploy lost a Gemini function call from the worksheet plan.');
        parts.push(part);
      }
    }
    if (!parts.length) continue;
    if (contents.at(-1)?.role === role) contents.at(-1).parts.push(...parts);
    else contents.push({ role, parts });
  }
  return {
    ...(system.length && { systemInstruction: { parts: system } }),
    contents,
    ...(declarations.length && { tools: [{ functionDeclarations: declarations }] })
  };
}

async function forwardCompatible(session, task, body, signal, response, send) {
  const { provider, review } = session;
  const isMath = session.task === 'math';
  const request = await postModel(provider, `${provider.url}/chat/completions`, body, {
    headers: { Authorization: `Bearer ${provider.key}` }, signal, task, review
  });
  if (!request.response.ok) {
    const diagnostic = await responseDiagnostic(request.response);
    // Let nsDeploy retry without stream usage metadata when the endpoint rejects that option.
    if (request.response.status === 400 && body.stream_options && /stream_options|include_usage/i.test(diagnostic)) {
      return send(response, 400, { error: 'stream_options is unavailable for this provider.' });
    }
    throw providerError(provider, request.response.status, isMath ? 'nsDeploy math worksheet generation' : 'nsDeploy worksheet planning', diagnostic);
  }
  if (!body.stream) {
    const result = await request.json();
    if (isMath) request.output(result?.choices?.[0]?.message?.content);
    return send(response, 200, result);
  }
  if (!request.response.headers.get('Content-Type')?.includes('text/event-stream') || !request.response.body) {
    request.report(null);
    throw new ActivityError(502, 'The planning provider did not return a streaming response.');
  }
  const decoder = new TextDecoder();
  let remainder = '';
  let usage = null;
  let output = '';
  response.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' });
  try {
    for await (const chunk of request.response.body) {
      const lines = (remainder + decoder.decode(chunk, { stream: true })).split('\n');
      remainder = lines.pop() ?? '';
      for (const line of lines) {
        const data = line.startsWith('data:') ? line.slice(5).trim() : '';
        if (!data || data === '[DONE]') continue;
        try {
          const event = JSON.parse(data);
          usage = tokenUsage(event) ?? usage;
          const content = event?.choices?.[0]?.delta?.content;
          if (isMath && typeof content === 'string' && output.length <= responsePreviewLimit) {
            output += content.slice(0, responsePreviewLimit + 1 - output.length);
          }
        } catch {
          // Heartbeats and non-JSON stream events have no token usage.
        }
      }
      response.write(chunk);
    }
    request.report(usage);
    request.output(output);
    response.end();
  } catch (error) {
    request.report(usage);
    response.destroy(error);
  }
}

export function createWorksheetRelay() {
  const sessions = new Map();
  return {
    matches(url) {
      return url?.startsWith(relayPath);
    },
    open(origin, provider, signal, review, tools, task) {
      const token = randomUUID();
      const session = { provider, signal, review, tools, task, calls: new Map(), error: null };
      sessions.set(token, session);
      return {
        url: `${origin}${relayPath}${token}`,
        token,
        error: () => session.error,
        close: () => sessions.delete(token)
      };
    },
    async handle(request, response, readJson, send) {
      const token = request.url.slice(relayPath.length).split('/')[0];
      const session = sessions.get(token);
      if (!session || request.method !== 'POST' || request.url !== `${relayPath}${token}/chat/completions` ||
          request.headers.authorization !== `Bearer ${token}`) {
        return send(response, 404, { error: 'Worksheet relay not found.' });
      }
      const disconnected = new AbortController();
      response.once('close', () => disconnected.abort());
      const signal = AbortSignal.any([session.signal, disconnected.signal]);
      try {
        const body = await readJson(request, 128 * 1024);
        const { model, messages, tools = [] } = body;
        if (model !== session.provider.model || !Array.isArray(messages) || !Array.isArray(tools)) {
          throw new ActivityError(400, 'Invalid request from the worksheet planner.');
        }
        const declarations = tools.map(({ function: tool }) => {
          if (!session.tools.has(tool?.name)) throw new ActivityError(400, 'Unknown worksheet function.');
          return { name: tool.name, description: tool.description, parametersJsonSchema: tool.parameters };
        });
        // The math coordinator declares the writer tool. The writer itself has no tools.
        const task = session.task === 'math' && !declarations.length ? 'math-draft' : session.task;
        if (session.provider.id !== 'gemini') return await forwardCompatible(session, task, body, signal, response, send);
        const parts = await geminiContent(session.provider, nativeRequest(messages, declarations, session.calls), signal,
          task, session.review);
        const toolCalls = [];
        for (const part of parts) {
          if (!part.functionCall) continue;
          const { name, args } = part.functionCall;
          if (!declarations.some((tool) => tool.name === name)) {
            throw new ActivityError(502, 'Gemini returned an unknown worksheet planning function.');
          }
          const id = randomUUID();
          // Reuse the native part verbatim on the next turn, including any thought signature.
          session.calls.set(id, part);
          toolCalls.push({ index: toolCalls.length, id, type: 'function', function: { name, arguments: JSON.stringify(args ?? {}) } });
        }
        const content = geminiText(parts);
        const delta = { ...(content && { content }), ...(toolCalls.length && { tool_calls: toolCalls }) };
        response.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' });
        response.end(`data: ${JSON.stringify({ model, choices: [{
          index: 0, delta, finish_reason: toolCalls.length ? 'tool_calls' : 'stop'
        }] })}\n\ndata: [DONE]\n\n`);
      } catch (error) {
        session.error = error;
        if (disconnected.signal.aborted) return;
        send(response, error instanceof ActivityError ? error.status : 502, {
          error: error instanceof ActivityError ? error.message : 'The worksheet model request failed.'
        });
      }
    }
  };
}
