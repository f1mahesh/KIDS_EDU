import { planningProviders } from './contracts/models.ts';

export function readConfig(env = process.env) {
  return {
    debug: env.AI_DEBUG !== '0',
    apiKey: env.OPENAI_API_KEY?.trim() ?? '',
    providerUrl: 'https://api.openai.com/v1',
    imageModel: env.AI_IMAGE_MODEL?.trim() || 'gpt-image-2.6-flare',
    chatModel: env.AI_CHAT_MODEL?.trim() || 'gpt-5-mini',
    moderationModel: 'omni-moderation-latest',
    planning: Object.fromEntries(planningProviders.map(({ id }) => {
      const prefix = `AI_${id.toUpperCase()}`;
      return [id, {
        key: env[`${prefix}_API_KEY`]?.trim(),
        model: env[`${prefix}_MODEL`]?.trim(),
        url: ['compatible', 'otari'].includes(id) ? env[`${prefix}_BASE_URL`]?.trim().replace(/\/+$/, '') : undefined
      }];
    })),
    nsdeployRuntime: env.AI_NSDEPLOY_RUNTIME?.trim(),
    allowedOrigins: (env.AI_ALLOWED_ORIGINS ?? '').split(',').map((origin) => origin.trim()).filter(Boolean)
  };
}
