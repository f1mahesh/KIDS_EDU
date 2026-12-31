import { frequency, type Pitch } from './keys'
const roots = [
  { file: 'piano-d4.wav', hz: 292 },
  { file: 'piano-gs4.wav', hz: 415 },
  { file: 'piano-d5.wav', hz: 587 }
]

export class PianoSound {
  private context?: AudioContext
  private output?: GainNode
  private samples = new Map<string, AudioBuffer>()
  private voices = new Set<AudioScheduledSourceNode>()
  private disposed = false

  unlock() {
    try {
      if (this.disposed) return
      if (!this.context) {
        this.context = new AudioContext()
        this.output = this.context.createGain()
        this.output.gain.value = .55
        const limiter = this.context.createDynamicsCompressor()
        this.output.connect(limiter).connect(this.context.destination)
        const ctx = this.context
        for (const { file } of roots) {
          const url = new URL(`${import.meta.env.BASE_URL}glow-strings/${file}`, document.baseURI)
          void fetch(url).then(r => {
            if (!r.ok) throw new Error('Sample unavailable')
            return r.arrayBuffer()
          }).then(bytes => ctx.decodeAudioData(bytes)).then(buffer => {
            if (!this.disposed) this.samples.set(file, buffer)
          }).catch(() => {})
        }
      }
      if (this.context.state === 'suspended') void this.context.resume().catch(() => {})
    } catch { /* Visual play remains available without Web Audio. */ }
  }

  play(note: Pitch, delay = 0) {
    const ctx = this.context
    if (!ctx || !this.output || ctx.state !== 'running') return
    const at = ctx.currentTime + delay
    const hz = frequency(note)
    const root = roots.reduce((nearest, candidate) =>
      Math.abs(Math.log(hz / candidate.hz)) < Math.abs(Math.log(hz / nearest.hz)) ? candidate : nearest)
    const buffer = this.samples.get(root.file)
    const gain = ctx.createGain()
    gain.connect(this.output)
    const sources: AudioScheduledSourceNode[] = []
    if (buffer) {
      const source = ctx.createBufferSource()
      source.buffer = buffer
      source.playbackRate.value = hz / root.hz
      gain.gain.value = .72
      source.connect(gain)
      sources.push(source)
    } else {
      // A soft, decaying piano-like tone is ready while recordings load.
      gain.gain.setValueAtTime(0, at)
      gain.gain.linearRampToValueAtTime(.22, at + .008)
      gain.gain.exponentialRampToValueAtTime(.0001, at + 1.25)
      for (const [ratio, level] of [[1, 1], [2, .36], [3, .13], [4.01, .045]]) {
        const source = ctx.createOscillator()
        const partial = ctx.createGain()
        partial.gain.value = level
        source.frequency.value = hz * ratio
        source.connect(partial).connect(gain)
        source.addEventListener('ended', () => partial.disconnect(), { once: true })
        sources.push(source)
      }
    }
    let remaining = sources.length
    for (const source of sources) {
      this.voices.add(source)
      source.onended = () => {
        this.voices.delete(source)
        source.disconnect()
        if (--remaining === 0) gain.disconnect()
      }
      source.start(at)
      if (!buffer) source.stop(at + 1.3)
    }
  }

  stop() {
    for (const voice of this.voices) {
      try { voice.stop() } catch { /* Already ended. */ }
    }
    this.voices.clear()
  }

  dispose() {
    this.disposed = true
    this.stop()
    this.output?.disconnect()
    if (this.context) void this.context.close().catch(() => {})
    this.context = undefined
    this.samples.clear()
  }
}
