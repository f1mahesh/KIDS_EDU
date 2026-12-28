// Optional replacements, e.g. 'solar.preview.0': './narration/mars.mp3'
const recordings: Record<string, string> = {}

export class LabAudio {
  private context?: AudioContext
  private clip?: HTMLAudioElement
  private token = 0
  muted = false

  activate() {
    if (!this.muted && window.AudioContext) {
      try {
        this.context ??= new AudioContext()
        void this.context.resume().catch(() => {})
      } catch { /* Text cues remain available. */ }
    }
  }

  stop() {
    ++this.token
    this.clip?.pause()
    this.clip = undefined
    window.speechSynthesis?.cancel()
  }

  speak(text: string, key?: string, done?: () => void) {
    this.stop()
    if (this.muted) return
    const token = this.token
    const ended = () => { if (token === this.token) done?.() }
    const synthesize = () => {
      if (token !== this.token || !window.speechSynthesis) return
      const line = new SpeechSynthesisUtterance(text)
      line.lang = 'en-US'
      line.rate = .91
      line.pitch = 1.06
      line.onend = ended
      window.speechSynthesis.speak(line)
    }
    if (!key || !recordings[key]) return synthesize()
    const audio = this.clip = new Audio(recordings[key])
    audio.onended = ended
    audio.play().catch(synthesize)
  }

  chime() {
    const ctx = this.context
    if (!ctx || this.muted) return
    const start = ctx.currentTime
    for (const [i, hz] of [523.25, 659.25, 783.99].entries()) {
      const t = start + i * .085
      const bell = ctx.createOscillator(), gain = ctx.createGain()
      bell.frequency.value = hz
      gain.gain.setValueAtTime(.0001, t)
      gain.gain.exponentialRampToValueAtTime(.065, t + .022)
      gain.gain.exponentialRampToValueAtTime(.0001, t + .75)
      bell.connect(gain).connect(ctx.destination)
      bell.start(t)
      bell.stop(t + .76)
    }
  }

  silence(muted: boolean) {
    this.muted = muted
    if (muted) {
      this.stop()
      void this.context?.suspend().catch(() => {})
    } else this.activate()
  }

  dispose() {
    this.stop()
    void this.context?.close().catch(() => {})
  }
}
