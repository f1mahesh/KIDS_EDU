import type { Conversation, Engine } from '@litert-lm/core'
import type { RollSummary } from './tips'

type Request = { file: File; summary: RollSummary; runtime: string }
type Reply = { stage: 'model' | 'thinking' | 'tip' | 'error'; tip?: string }
const worker = self as unknown as {
  onmessage: (event: MessageEvent<Request>) => void;
  postMessage: (reply: Reply) => void;
  Module?: { locateFile: (filename: string) => string }
}

worker.onmessage = async ({ data }) => {
  let sdk: typeof import('@litert-lm/core') | undefined
  let engine: Engine | undefined
  let conversation: Conversation | undefined
  let tip: string | undefined
  try {
    // The SDK loads its WASM glue via importScripts, which needs a classic worker.
    // Keep runtime imports dynamic so Vite's development worker also stays classic.
    sdk = await import('@litert-lm/core')
    const { tipChoices, selectTip } = await import('./tips')
    // importScripts gives Emscripten the worker URL as its default path.
    worker.Module = { locateFile: filename => new URL(filename, data.runtime).href }
    await sdk.loadLiteRtLm(data.runtime)
    worker.postMessage({ stage: 'model' })
    engine = await sdk.Engine.create({ model: data.file, backend: sdk.Backend.GPU, mainExecutorSettings: { maxNumTokens: 768 } })
    worker.postMessage({ stage: 'thinking' })
    conversation = await engine.createConversation({
      preface: { extra_context: { enable_thinking: false } },
      sessionConfig: { maxOutputTokens: 12 }
    })
    const choices = tipChoices(data.summary)
    const prompt = `Pick the one most helpful tip for a beginner's next bowling roll. Reply with only 1, 2, or 3.
Last roll stats: ${JSON.stringify(data.summary)}
Target position is signed, with zero at center. Power is on a scale from zero to one.
${choices.map((choice, index) => `${index + 1}. ${choice}`).join('\n')}`
    const response = await conversation.sendMessage(prompt)
    const content = response.content
    const answer = typeof content === 'string' ? content : content?.flatMap(part => part.type === 'text' ? [part.text] : []).join('') ?? ''
    tip = selectTip(choices, answer)
  } catch {
    // The UI keeps its roll summary available when the model cannot run.
  } finally {
    await conversation?.delete().catch(() => undefined)
    await engine?.delete().catch(() => undefined)
    try { sdk?.unloadLiteRtLm() } catch { /* Worker termination releases its runtime. */ }
    delete worker.Module
    worker.postMessage(tip ? { stage: 'tip', tip } : { stage: 'error' })
  }
}
