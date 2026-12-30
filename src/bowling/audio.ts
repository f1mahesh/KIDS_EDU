import { getKidApp } from '../types/kidapp'
import { clamp, deck, type Delivery, type Shot } from './lane'
import hardwood from './sounds/hardwood.wav'
import roll from './sounds/roll.wav'
import pins from './sounds/pins.wav'

type Clip = { url: string; download?: Promise<ArrayBuffer | undefined>; decoding?: boolean; buffer?: AudioBuffer }
const clips: Record<'hardwood' | 'roll' | 'pins', Clip> = {
  hardwood: { url: hardwood }, roll: { url: roll }, pins: { url: pins }
}
let context: AudioContext | undefined

export function defaultBowlingSound() {
  return !getKidApp()?.AudioEngine?.isMuted()
}

export function preloadBowlingAudio() {
  for (const clip of Object.values(clips)) {
    if (clip.buffer) continue
    clip.download ??= fetch(clip.url).then(response => {
      if (!response.ok) throw new Error('Audio file unavailable.')
      return response.arrayBuffer()
    }).catch(() => {
      clip.download = undefined
      return undefined
    })
    const audio = context
    if (!audio || clip.decoding) continue
    clip.decoding = true
    void clip.download.then(async bytes => {
      if (bytes) clip.buffer = await audio.decodeAudioData(bytes.slice(0))
    }).catch(() => {
      clip.download = undefined
    }).finally(() => { clip.decoding = false })
  }
}

export function unlockBowlingAudio() {
  try {
    if (!context || context.state === 'closed') {
      context = getKidApp()?.AudioEngine?.getContext() ?? (typeof AudioContext === 'function' ? new AudioContext() : undefined)
    }
    if (context && context.state !== 'running') void context.resume().catch(() => {})
    preloadBowlingAudio()
  } catch {
    // Browsers without Web Audio can still play the game.
  }
}

type Voice = { source: AudioBufferSourceNode; volume: GainNode; filter: BiquadFilterNode; pan?: StereoPannerNode }

export class BowlingAudio {
  private rolling?: Voice
  private readonly voices = new Set<Voice>()

  release({ start, power }: Shot) {
    this.play('hardwood', start * .58, .60 + power * .26, .81 + power * .17)
  }

  follow(ball: Delivery, power: number) {
    if (ball.hit || ball.z >= 12.82 || ball.done) {
      this.finishRoll()
      return
    }
    const voice = this.rolling ??= this.play('roll', ball.x * .62, .001, .72 + power * .63, true)
    if (!voice) return
    const now = voice.source.context.currentTime
    const distance = clamp(ball.z / deck, 0, 1)
    const surface = ball.gutter ? .64 : 1
    voice.volume.gain.setTargetAtTime((.65 - distance * .37) * surface, now, .035)
    voice.filter.frequency.setTargetAtTime((2800 - distance * 1600) * surface, now, .07)
    voice.pan?.pan.setTargetAtTime(ball.x * .62, now, .045)
  }

  impact(x: number, power: number) {
    this.finishRoll()
    this.play('pins', x * .42, .55 + power * .28, .91 + power * .15)
  }

  gutter(x: number) {
    this.play('hardwood', x * .54, .42, .70)
  }

  finishRoll() {
    if (!this.rolling) return
    this.fade(this.rolling, .095)
    this.rolling = undefined
  }

  stop() {
    for (const voice of this.voices) this.fade(voice, .025)
    this.rolling = undefined
  }

  private fade(voice: Voice, seconds: number) {
    const now = voice.source.context.currentTime
    voice.volume.gain.cancelScheduledValues(now)
    voice.volume.gain.setTargetAtTime(0, now, seconds / 4)
    voice.source.stop(now + seconds)
  }

  private play(cue: keyof typeof clips, position: number, volume: number, rate: number, loop = false): Voice | undefined {
    const audio = context
    const buffer = clips[cue].buffer
    if (!audio || audio.state !== 'running' || !buffer) return
    const source = audio.createBufferSource()
    const gain = audio.createGain()
    const filter = audio.createBiquadFilter()
    const pan = audio.createStereoPanner?.()
    source.buffer = buffer
    source.loop = loop
    source.playbackRate.value = rate
    gain.gain.value = volume
    filter.type = 'lowpass'
    filter.frequency.value = loop ? 2800 : 10000
    source.connect(filter).connect(gain)
    if (pan) {
      pan.pan.value = clamp(position, -1, 1)
      gain.connect(pan).connect(audio.destination)
    } else {
      gain.connect(audio.destination)
    }
    const voice = { source, volume: gain, filter, pan }
    this.voices.add(voice)
    source.onended = () => {
      this.voices.delete(voice)
      source.disconnect()
      filter.disconnect()
      gain.disconnect()
      pan?.disconnect()
    }
    source.start()
    return voice
  }
}
