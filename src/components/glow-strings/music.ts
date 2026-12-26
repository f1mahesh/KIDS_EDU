import type { KidAppBridge } from '../../types/kidapp';

export const instruments = ['Harp', 'Bells', 'Guitar', 'Piano'] as const;
export type Instrument = typeof instruments[number];

// Measured fundamentals in Hz. Use nearby recordings so the attacks and
// resonances stay recognizable even at the extremes of the pitch bend.
const samples: Record<Instrument, [string, number][]> = {
  Harp: [['harp-d4', 292], ['harp-a4', 437], ['harp-c5', 520]],
  Bells: [['bells-g5', 788], ['bells-c6', 1054]],
  Guitar: [['guitar-d3', 147], ['guitar-a3', 222], ['guitar-d4', 295]],
  Piano: [['piano-d4', 292], ['piano-gs4', 415], ['piano-d5', 587]]
};
const registers = { Harp: 1, Bells: 2, Guitar: .5, Piano: 1 };
const buffers = new Map<string, AudioBuffer>();
const pending = new Set<string>();

async function preload(ctx: AudioContext, file: string) {
  if (buffers.has(file) || pending.has(file)) return;
  pending.add(file);
  try {
    const response = await fetch('./glow-strings/' + file + '.wav');
    if (response.ok) buffers.set(file, await ctx.decodeAudioData(await response.arrayBuffer()));
  } catch {
    // A slow connection or incomplete offline pack can still use the synth.
  } finally {
    pending.delete(file);
  }
}

export function pitch(finger: number, tension: number) {
  return [261.63, 293.66, 329.63, 392, 440][finger] * 2 ** (tension * 5 / 12);
}

export function sampleFor(instrument: Instrument, finger: number, tension: number) {
  const hz = pitch(finger, tension) * registers[instrument];
  const [file, root] = samples[instrument].reduce((a, b) => hz > Math.sqrt(a[1] * b[1]) ? b : a);
  return { file, root, hz };
}

type Voice = { source: AudioScheduledSourceNode; gain: GainNode; bend: AudioParam; factor: number };

export function liveStrings(audio: KidAppBridge['AudioEngine'], blocked: (value: boolean) => void) {
  const voices = new Map<number, Voice>();
  let context: AudioContext | null = null;
  let output: DynamicsCompressorNode | undefined;

  function stateChanged() {
    if (context?.state !== 'running') silence();
    blocked(context?.state !== 'running');
  }

  function prepare() {
    const ctx = audio.getContext();
    if (!ctx) return null;
    if (ctx !== context) {
      dispose();
      context = ctx;
      output = ctx.createDynamicsCompressor();
      output.threshold.value = -10;
      output.knee.value = 8;
      output.ratio.value = 6;
      output.attack.value = .003;
      output.release.value = .18;
      output.connect(ctx.destination);
      ctx.addEventListener('statechange', stateChanged);
      for (const bank of Object.values(samples)) {
        for (const [file] of bank) void preload(ctx, file);
      }
      stateChanged();
    }
    return ctx;
  }

  function release(finger: number) {
    const voice = voices.get(finger);
    if (!voice) return;
    voices.delete(finger);
    const { gain, source } = voice;
    const now = source.context.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setTargetAtTime(0, now, .01);
    source.stop(now + .05);
  }

  function silence() {
    for (const finger of voices.keys()) release(finger);
  }

  function dispose() {
    silence();
    context?.removeEventListener('statechange', stateChanged);
    output?.disconnect();
    context = null;
    output = undefined;
  }

  function play(finger: number, tension: number, instrument: Instrument) {
    const ctx = prepare();
    if (!ctx || !output) return;
    release(finger);
    const now = ctx.currentTime;
    const { file, root, hz } = sampleFor(instrument, finger, tension);
    const sample = buffers.get(file);
    const gain = ctx.createGain();
    let voice: Voice;
    if (sample) {
      const player = ctx.createBufferSource();
      player.buffer = sample;
      player.playbackRate.value = hz / root;
      gain.gain.value = instrument === 'Bells' ? .36 : .48;
      voice = { source: player, gain, bend: player.playbackRate, factor: registers[instrument] / root };
    } else {
      // Give immediate feedback on the first tap even before decoding finishes.
      const osc = ctx.createOscillator();
      osc.type = instrument === 'Bells' ? 'sine' : 'triangle';
      osc.frequency.value = hz;
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(.19, now + .008);
      gain.gain.exponentialRampToValueAtTime(.0001, now + 1.8);
      voice = { source: osc, gain, bend: osc.frequency, factor: registers[instrument] };
    }
    voices.set(finger, voice);
    const { source } = voice;
    source.connect(gain).connect(output);
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
      if (voices.get(finger) === voice) voices.delete(finger);
    };
    source.start(now);
    if (!sample) source.stop(now + 1.8);
  }

  function bend(finger: number, tension: number) {
    const voice = voices.get(finger);
    if (voice) voice.bend.setTargetAtTime(pitch(finger, tension) * voice.factor, voice.source.context.currentTime, .035);
  }

  return { play, bend, silence, prepare, dispose };
}
