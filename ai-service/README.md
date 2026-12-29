# PlaySpark AI Activity Studio

The studio opens from **Ask AI → Image generation** on the Playroom home page. Use the same form to make a full colouring page, a half-drawn worksheet, or both. The picture count applies to each type. **Print A4** lays out one worksheet per page. Each worksheet can be saved in its generated format.

Open **Ask AI → Math worksheet** to test a text model with a prefilled sample of six addition problems up to 20. Change the topic, number range, or question count as needed. **Direct API** sends one request after approval. **Cognizant nsDeploy** uses the local `nsdeploy/math.hocon` graph to draft and check the problems. It needs a text model with function calling and asks for approval before each model request. Both engines validate the returned problems, calculate the answer key, and print the student worksheet. The answer key is available on screen.

Open **Ask AI → Number Neighbors** to practise finding the missing addend in sums up to 20. Pick a starting level, session length and tutor mode. **Practice** generates puzzles locally. **Adaptive AI tutor** uses the shared key and text model to choose a teaching move on **Next**. The server sends up to four recent attempts and validates the model’s move before generating the puzzle. It loads the prompt, recent-attempt limit, and timeout from `number-neighbors.hocon`. If a call fails, the game continues with a practice puzzle. Answers and the session summary are calculated in the game.

## Run locally

1. Use Node.js 22.18 or later and install the existing project dependencies with `npm ci` if needed.
2. Copy `.env.example` to `.env` if you have not set it up. Open **Shared AI settings** above the tabs and choose one provider, key and model. All activities use those settings. When a native image model is selected, math activities use that provider’s default text model. The browser keeps the key in the current tab’s session storage across reloads. Closing the tab, selecting **Clear key**, or switching providers clears the entered key. Worksheets can also use a provider default key from `.env`.
3. In one terminal run `npm run ai:serve`. In another run `npm run dev`. Vite proxies generation to the loopback AI server on port 3001. Set `AI_PORT` in `.env` to use a different port.

**Direct API** sends the worksheet template straight to the selected model. **Cognizant nsDeploy** runs a coordinator, illustrator, and reviewer before generating the worksheet. It uses the selected text model for planning or the same provider’s default text model when you select a native image model. The planning model must support function calling.

Gemini text requests use Google's native REST endpoint. For nsDeploy, the local relay converts the worksheet's function calls to Gemini's format and passes the native function identifiers and thought signatures back on follow-up turns. Choose Direct API for a text model without function calling. Model availability still depends on the selected provider, API project, and supported output.

To enable nsDeploy, clone the [Cognizant AI Lab nsDeploy repository](https://github.com/cognizant-ai-lab/nsdeploy) and set `AI_NSDEPLOY_RUNTIME` to the absolute path to `nsdeploy/runtime/engine.js` in that checkout. Restart the AI service. PlaySpark loads the Engine in Node and serves the included `nsdeploy/colouring.hocon` graph locally. No nsDeploy browser UI, hosted tools, or peer networks are required.

## Providers, models, and pricing

Choose OpenAI, Google Gemini, Anthropic Claude, Mozilla.ai Otari, OpenRouter, xAI Grok, Mistral AI, Groq, DeepSeek, Together AI, Fireworks AI, or an administrator-configured OpenAI-compatible gateway. Provider and model catalog calls use HTTP and require no additional SDK. GitHub Copilot uses a separate [Copilot integration and authentication flow](https://docs.github.com/en/copilot/how-tos/copilot-sdk/auth/authenticate).

Enter a key and leave the field to check it automatically. Use **Verify key & load models** for a recheck or to check a studio default. Catalog and rate lookups send no inference requests. Use **All**, **Text**, **Image**, or **Other** to filter the model list. The worksheet form accepts compatible text and image models. For a custom ID on an image-capable provider, you can specify the output type.

Text models create outlines from validated shapes that the app renders as SVG. The selected text model checks the brief and shapes for child suitability. Native bitmap generation is available through compatible models on OpenAI, Gemini, Otari, OpenRouter, Grok, Together AI, and configured compatible gateways that return inline image data. OpenAI’s native path also checks the generated image through OpenAI moderation. Preview any generated worksheet before sharing it with a child.

## Review requests and token usage

Select **Review worksheet requests** to see the filled worksheet template. The studio then displays each provider request, including planning, generation, and safety checks. **Approve and send this request** sends only the displayed step. Requests built from an earlier model response appear when that response arrives. Authentication headers are omitted. Use **Save request JSON** to inspect attachments in the full request body.

The review panel shows the input, output, and total tokens the provider reports for each request. It also shows separate totals for picture generation and the whole worksheet run. An image batch can report one combined count, and some providers or models omit token usage. Request review uses a streamed response from `/api/colouring/review`. When hosting behind a proxy, allow the response to stream while the user reviews each step.

Models are grouped by published free-tier availability, billable rates, or unavailable pricing. When the provider supplies prices, the menu shows USD input and output rates per million tokens, or per-image charges where applicable. For OpenRouter image models that require an endpoint lookup, fixed rates appear when you select the model. Some rates vary by account, route, or settings. A free-tier label does not confirm remaining free quota. [OpenAI rates](https://developers.openai.com/api/docs/pricing) · [Gemini rates](https://ai.google.dev/gemini-api/docs/pricing) · [Claude rates](https://platform.claude.com/docs/en/about-claude/pricing)

Optional server defaults follow the `AI_<PROVIDER>_API_KEY` and `AI_<PROVIDER>_MODEL` names in `.env.example`. OpenAI uses `OPENAI_API_KEY`, `AI_CHAT_MODEL` and `AI_IMAGE_MODEL`. A custom gateway uses the server’s `AI_COMPATIBLE_BASE_URL` and a bearer key. If the gateway offers a public model catalog, catalog access alone cannot verify the key.

### Otari image generation

Use the exact model ID from your Otari catalog. When its providers have mixed image support, select an **Otari image route** before sending the request. Review shows the exact selector that will be sent. A catalog check can succeed even if the key lacks `inference:run` or the upstream image provider lacks credentials. When Otari rejects a request, the studio shows its HTTP status, diagnostic, and request ID when available. For EU Otari keys, set `AI_OTARI_BASE_URL=https://eu.api.otari.ai/api/v1` on the service and restart it. [Otari API reference](https://github.com/mozilla-ai/otari/blob/main/docs/api-reference.md) · [Otari model catalog](https://github.com/mozilla-ai/otari/blob/main/docs/models.md)

If automatic routing selects an upstream that rejects image generation, the review can offer one pinned route advertised in your catalog. Approve that new request to try it. Successful worksheets show the serving selector and request ID when Otari reports them. You can select the last successful route while the result stays open. For images generated before this information was displayed, use Otari’s request history to find the successful provider and model, then enter its pinned selector as a custom model ID.

## Deployment

Firebase Hosting serves the static frontend. For a hosted studio, serve the AI process separately over HTTPS and proxy `/api/colouring/` on the app origin, or build the frontend with the HTTPS AI origin in `VITE_AI_API_URL` and set `AI_ALLOWED_ORIGINS` to the exact frontend origin on the service. With a shared key, restrict the routes with authentication at the hosting proxy before exposing them publicly. The optional Google sign-in in Grown-ups does not secure these routes. For a BYOK-only deployment, leave the server provider keys unset.

The `npm run ai:serve` terminal prints `[PlaySpark AI]` worksheet diagnostics with a run ID. For Gemini native images, look for `image.response` and `gemini.output`. For line art from text, look for `gemini.text_output` and `worksheet.awaiting_approval` with `task` set to `review`. Approve the safety review in the studio to finish the worksheet. Open **Model response** below the token totals to inspect the text Gemini returned. Terminal logs omit keys, prompts, generated text, and image data. Set `AI_DEBUG=0` in `.env` and restart the service to disable the diagnostics.

Run `npm test` for the mocked provider and existing motion-game tests. When `AI_NSDEPLOY_RUNTIME` is present in the process environment or `.env`, the suite also runs the real Cognizant Engine against a scripted OpenAI-compatible streaming endpoint and verifies both agent calls before image rendering.
