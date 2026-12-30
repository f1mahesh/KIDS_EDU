import { useEffect, useRef, useState } from 'react'
import { Sparkles } from 'lucide-react'
import { tipChoices, type RollSummary } from './tips'

export type { RollSummary } from './tips'
type Status = 'idle' | 'runtime' | 'model' | 'thinking' | 'tip' | 'error'
const progress = { runtime: 'Starting LiteRT-LM…', model: 'Loading the model on this device…', thinking: 'Choosing a tip…' }
const modelGuide = 'https://huggingface.co/litert-community/gemma-4-E2B-it-litert-lm'

export function Coach({ summary, file, setFile, close }: {
  summary: RollSummary; file?: File; setFile: (file?: File) => void; close: () => void
}) {
  const [status, setStatus] = useState<Status>('idle')
  const [tip, setTip] = useState('')
  const [error, setError] = useState('')
  const worker = useRef<Worker>(null)
  const timeout = useRef<number>(0)
  const hasGPU = 'gpu' in navigator && Boolean(navigator.gpu)
  const busy = status === 'runtime' || status === 'model' || status === 'thinking'
  const direction = Math.abs(summary.target) <= .28 ? 'near center' : summary.target < 0 ? 'left' : 'right'
  const reading = summary.gutter ? 'The ball went into the gutter.' :
    `The ball aimed ${direction} with ${Math.round(summary.power * 100)}% power and knocked down ${summary.pins} ${summary.pins === 1 ? 'pin' : 'pins'}.`

  function end() {
    worker.current?.terminate()
    worker.current = null
    window.clearTimeout(timeout.current)
  }
  useEffect(() => end, [])

  function explain() {
    if (!file || worker.current) return
    try {
      const instance = new Worker(new URL('./coach.worker.ts', import.meta.url), { type: 'classic' })
      worker.current = instance
      setStatus('runtime')
      const fail = () => {
        end()
        setError('The coach could not run with this model and browser. Try a WebGPU-compatible .litertlm file.')
        setStatus('error')
      }
      instance.onerror = instance.onmessageerror = fail
      instance.onmessage = ({ data }: MessageEvent<{ stage: 'model' | 'thinking' | 'tip' | 'error'; tip?: string }>) => {
        if (data.stage === 'error') return fail()
        if (data.stage === 'tip') {
          setTip(data.tip ?? '')
          end()
        }
        setStatus(data.stage)
      }
      timeout.current = window.setTimeout(fail, 120000)
      instance.postMessage({ file, summary, runtime: new URL(import.meta.env.BASE_URL + 'litert-lm/', document.baseURI).href })
    } catch {
      end()
      setError('The browser could not start the coach. The roll summary is still available.')
      setStatus('error')
    }
  }

  return <section className="prism-coach">
    <h2>Explain last roll</h2>
    <p>{reading}</p>
    <div className="prism-tip" aria-live="polite">
      <strong>{status === 'tip' ? 'LiteRT-LM coach' : 'Lane tip'}</strong>
      <p>{status === 'tip' ? tip : tipChoices(summary)[0]}</p>
    </div>
    {hasGPU ? <>
      <label className="prism-file">Local LiteRT-LM model
        <input type="file" accept=".litertlm" disabled={busy} onChange={event => {
          const picked = event.target.files?.[0]
          if (!picked) return
          if (!picked.name.toLowerCase().endsWith('.litertlm') || picked.size === 0) {
            setError('Choose a nonempty .litertlm model file.')
            setStatus('error')
            return
          }
          setFile(picked)
          setStatus('idle')
        }}/>
      </label>
      <p className="prism-model-note">{file ? `Selected ${file.name}` :
        <>Choose a WebGPU model file such as <a href={modelGuide} target="_blank" rel="noreferrer">Gemma 4 E2B</a>. The file can be several GB.</>}</p>
      {busy && <p role="status">{progress[status]}</p>}
      {status === 'error' && <p role="status">{error}</p>}
    </> : <p>The optional coach needs WebGPU. You can use the lane tip on this device.</p>}
    <div className="ba-modes">
      {hasGPU && file && status !== 'tip' && <button type="button" className="ba-primary" disabled={busy} onClick={explain}>
        <Sparkles size={18}/> Ask LiteRT-LM
      </button>}
      <button type="button" onClick={close}>{busy ? 'Cancel and return to lane' : 'Return to lane'}</button>
    </div>
  </section>
}
