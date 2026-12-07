export const responsePreviewLimit = 35_000;

function count(...options) {
  return options.find((value) => Number.isSafeInteger(value) && value >= 0);
}

export function tokenUsage(result) {
  const usage = result?.usageMetadata ?? result?.usage;
  if (!usage) return null;
  const input = count(usage.input_tokens, usage.prompt_tokens, usage.total_input_tokens, usage.promptTokenCount);
  const visible = count(usage.candidatesTokenCount);
  const thought = count(usage.thoughtsTokenCount);
  const output = count(usage.output_tokens, usage.completion_tokens, usage.total_output_tokens,
    visible === undefined && thought === undefined ? undefined : (visible ?? 0) + (thought ?? 0));
  const total = count(usage.total_tokens, usage.totalTokenCount,
    input === undefined || output === undefined ? undefined : input + output);
  return input === undefined && output === undefined && total === undefined ? null : { input, output, total };
}

export async function postModel(provider, url, body, { headers, signal, task, review }) {
  let step;
  const credential = headers.Authorization?.replace(/^Bearer /i, '') ?? headers['x-goog-api-key'];
  const safe = (value) => credential && typeof value === 'string' && value.includes(credential)
    ? value.replaceAll(credential, '[redacted credential]') : value;
  if (review) {
    const endpoint = new URL(url);
    endpoint.username = '';
    endpoint.password = '';
    for (const name of endpoint.searchParams.keys()) {
      if (/key|token|credential|secret|password/i.test(name)) endpoint.searchParams.set(name, '[redacted credential]');
    }
    const visibleBody = JSON.parse(JSON.stringify(body, (_key, value) => safe(value)));
    step = await review.before({
      provider: provider.label, model: safe(provider.model ?? body.model), task, url: safe(endpoint.href), body: visibleBody
    }, signal);
  }
  let reported = false;
  const report = (usage) => {
    if (reported) return;
    reported = true;
    if (step !== undefined) review.usage(step, usage);
  };
  try {
    const response = await fetch(url, {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body), signal, redirect: 'error'
    });
    if (!response.ok) report(null);
    return {
      response,
      report,
      output(text) {
        if (step === undefined || typeof text !== 'string' || !text.trim()) return;
        const visible = safe(text);
        review.output(step, visible.slice(0, responsePreviewLimit), visible.length > responsePreviewLimit);
      },
      async json() {
        try {
          const result = await response.json();
          report(tokenUsage(result));
          return result;
        } catch (error) {
          report(null);
          throw error;
        }
      }
    };
  } catch (error) {
    report(null);
    throw error;
  }
}
