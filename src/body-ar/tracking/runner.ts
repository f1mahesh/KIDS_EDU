import type { GestureRecognizer, PoseLandmarker } from '@mediapipe/tasks-vision'
import type { Detection, Setup, Vision } from './worker'

/** At most one camera frame in flight. Slow devices skip frames instead of queuing stale poses. */
export class Runner {
  private closed = false
  private worker?: Worker
  private failed?: Error
  private fallback?: PoseLandmarker
  private recognizer?: GestureRecognizer
  private stopWorker?: () => void
  private lastTime = -Infinity
  private lastVideoTime = -1
  private busy = false
  private interval = 33
  private latest?: Detection

  async start(setup: Setup) {
    if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined' ||
      typeof createImageBitmap === 'undefined') return this.startFallback(setup)
    try {
      this.worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'classic' })
    } catch {
      return this.startFallback(setup)
    }
    const worker = this.worker
    return new Promise<void>((resolve, reject) => {
      const timeout = window.setTimeout(() => this.stopWorker?.(), 9000)
      this.stopWorker = () => {
        window.clearTimeout(timeout)
        worker.terminate()
        this.worker = undefined
        this.stopWorker = undefined
        this.busy = false
        if (this.closed) return resolve()
        this.startFallback(setup).then(resolve, error => {
          // A failure after the worker signalled ready surfaces on the next sample.
          this.failed = error
          reject(error)
        })
      }
      worker.onerror = worker.onmessageerror = () => this.stopWorker?.()
      worker.onmessage = ({ data }: MessageEvent<'ready' | 'failed' | Detection>) => {
        if (worker !== this.worker) return
        if (data === 'failed') return this.stopWorker?.()
        if (data === 'ready') {
          window.clearTimeout(timeout)
          resolve()
        } else {
          this.interval = Math.max(33,Math.min(135,this.interval*.8+(performance.now()-this.lastTime)*.24))
          this.latest = data
          this.busy = false
        }
      }
      worker.postMessage(setup)
    })
  }

  private async startFallback({ base, options, gestures }: Setup) {
    this.interval = 65
    const vision: Vision = await import(/* @vite-ignore */ base + 'vision_bundle.mjs')
    const wasm = await vision.FilesetResolver.forVisionTasks(base + 'wasm')
    if (this.closed) return
    const detector = await vision.PoseLandmarker.createFromOptions(wasm, options)
    if (this.closed) return detector.close()
    this.fallback = detector
    if (gestures) {
      try {
        const recognizer = await vision.GestureRecognizer.createFromOptions(wasm, gestures)
        if (this.closed) recognizer.close()
        else this.recognizer = recognizer
      } catch (error) {
        this.fallback?.close()
        this.fallback = undefined
        throw error
      }
    }
  }

  private async send(source: HTMLVideoElement | HTMLCanvasElement, now: number, worker: Worker) {
    this.busy = true
    let frame: ImageBitmap | undefined
    try {
      frame = await createImageBitmap(source)
      if (this.worker !== worker) return
      worker.postMessage({ frame, now }, [frame])
      frame = undefined
    } catch {
      if (this.worker === worker) this.stopWorker?.()
    } finally {
      frame?.close()
    }
  }

  read(video: HTMLVideoElement, now: number, source: HTMLVideoElement | HTMLCanvasElement = video) {
    if (this.failed) throw this.failed
    const elapsed = now - this.lastTime
    if (this.busy && elapsed > 3000) this.stopWorker?.()
    if (!this.busy && video.readyState >= 2 && video.currentTime !== this.lastVideoTime && elapsed >= this.interval) {
      this.lastVideoTime = video.currentTime
      this.lastTime = now
      if (this.worker) void this.send(source, now, this.worker)
      else if (this.fallback) {
        const start = performance.now()
        const gestures = this.recognizer?.recognizeForVideo(source, now)
        this.fallback.detectForVideo(source, now, ({ landmarks, worldLandmarks, segmentationMasks }) => {
          const masks = segmentationMasks?.map(m => ({
            width: m.width, height: m.height, pixels: m.getAsFloat32Array().slice()
          }))
          this.latest = { landmarks, worldLandmarks, masks, capturedAt: now, gestures }
        })
        this.interval = Math.max(60, Math.min(150, (performance.now() - start) * 3))
      }
    }
    const result = this.latest
    this.latest = undefined
    return result
  }

  dispose() {
    this.closed = true
    this.stopWorker?.()
    this.fallback?.close()
    this.recognizer?.close()
    this.recognizer = undefined
    this.fallback = this.latest = undefined
  }
}
