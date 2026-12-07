export class ActivityError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function providerError(provider, status, stage, diagnostic = '') {
  const model = provider.model ? ` for ${provider.model}` : '';
  const prefix = `${provider.label} rejected ${stage}${model}${Number.isInteger(status) ? ` (HTTP ${status})` : ''}.`;
  if (status === 402 || /insufficient_quota|billing_not_enabled|billing must be enabled/i.test(diagnostic)) {
    return new ActivityError(402, `${prefix} Check the provider's billing settings and available credits.`);
  }
  if (status === 429 || /RESOURCE_EXHAUSTED|rate_limit_exceeded/i.test(diagnostic)) {
    return new ActivityError(429, `${prefix} Check the quota and rate limits for this model.`);
  }
  if (/user location|unsupported region|location is not supported/i.test(diagnostic)) {
    return new ActivityError(400, `${prefix} This API project or model is unavailable in the request's region.`);
  }
  if (status === 401 || status === 403 || /API_KEY_INVALID|API key not valid/i.test(diagnostic)) {
    return new ActivityError(403, `${prefix} Check the API key, project permissions, and access to the model.`);
  }
  if (/thought[ _-]?signature|function call|tool_choice|tools?.{0,40}not supported|does not support.{0,40}tools?/i.test(diagnostic)) {
    return new ActivityError(422, `${prefix} The model could not complete tool calling. Direct API can use text models without tools.`);
  }
  if (status === 404 || /model_not_found|not supported for generateContent/i.test(diagnostic)) {
    return new ActivityError(400, `${prefix} The endpoint does not serve this model. Reload the catalog and select a model that supports this output.`);
  }
  if (/content_filter|content_policy_violation|safety|prohibited_content/i.test(diagnostic)) {
    return new ActivityError(422, `${prefix} The provider's content check blocked the request. Try another worksheet subject.`);
  }
  return new ActivityError(502, `${prefix} Check model access, output capabilities, or the provider's status.`);
}

export async function responseDiagnostic(response) {
  const body = await response.json().catch(() => null);
  const detail = body?.error ?? body?.detail ?? body;
  const reasons = Array.isArray(detail?.details) ? detail.details.map((item) => item?.reason) : [];
  return [detail?.status, detail?.code, detail?.message, typeof detail === 'string' ? detail : undefined, ...reasons]
    .filter((value) => typeof value === 'string').join(' ');
}
