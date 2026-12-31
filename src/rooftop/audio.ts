import type { RunnerTheme } from './themes';

export type RunnerSound = 'start' | 'step' | 'lane' | 'jump' | 'pickup' | 'hit' | 'finish' | 'magnet' | 'bird';

// Sounds share the game event clock. Each voice is short and is released after playback.
export class RunnerAudio {
  enabled = true;
  private context?: AudioContext;
  private noise?: AudioBuffer;
  private ambience?: AudioBufferSourceNode;

  constructor(private readonly theme: RunnerTheme) {}

  async unlock() {
    if (!this.enabled) return;
    try {
      this.context ??= new AudioContext();
      if (this.context.state === 'suspended') await this.context.resume();
      if (!this.noise) {
        this.noise = this.context.createBuffer(1, this.context.sampleRate * 2, this.context.sampleRate);
        const data = this.noise.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      }
    } catch { /* Audio is optional on browsers without Web Audio. */ }
  }

  setRunning(running: boolean) {
    const ctx = this.context;
    if (!running || !this.enabled || !ctx || !this.noise) {
      this.ambience?.stop();
      this.ambience = undefined;
      return;
    }
    if (this.ambience) return;
    const source = ctx.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = this.theme === 'jungle' ? 650 : 350;
    const gain = ctx.createGain();
    gain.gain.value = .016;
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.onended = () => { source.disconnect(); filter.disconnect(); gain.disconnect(); };
    source.start();
    this.ambience = source;
  }

  play(event: RunnerSound, lane = 0, variation = 0) {
    const ctx = this.context;
    if (!this.enabled || !ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.max(-.65, Math.min(.65, lane * .55));
    pan.connect(ctx.destination);
    let voices = 0;
    const tone = (frequency: number, end: number, delay: number, duration: number, volume: number, type: OscillatorType = 'sine') => {
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(frequency, t + delay);
      oscillator.frequency.exponentialRampToValueAtTime(end, t + delay + duration);
      gain.gain.setValueAtTime(.0001, t + delay);
      gain.gain.exponentialRampToValueAtTime(volume, t + delay + .012);
      gain.gain.exponentialRampToValueAtTime(.0001, t + delay + duration);
      oscillator.connect(gain).connect(pan);
      voices++;
      oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); if (--voices === 0) pan.disconnect(); };
      oscillator.start(t + delay);
      oscillator.stop(t + delay + duration + .01);
    };
    const rustle = (duration: number, frequency: number, volume: number) => {
      if (!this.noise) return;
      const source = ctx.createBufferSource();
      source.buffer = this.noise;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = frequency;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(volume, t);
      gain.gain.exponentialRampToValueAtTime(.0001, t + duration);
      source.connect(filter).connect(gain).connect(pan);
      voices++;
      source.onended = () => { source.disconnect(); filter.disconnect(); gain.disconnect(); if (--voices === 0) pan.disconnect(); };
      source.start(t, Math.random());
      source.stop(t + duration);
    };
    switch (event) {
      case 'step': rustle(.075, this.theme === 'rooftop' ? 460 : 780, .045); tone(100, 65, 0, .07, .035); break;
      case 'lane': rustle(.10, 1100, .025); break;
      case 'jump': rustle(.14, 1200, .04); tone(230, 580, 0, .19, .08); break;
      case 'pickup': {
        const f = 620 + (variation % 4) * 95;
        tone(f, f * 1.18, 0, .13, .085);
        tone(f * 1.4, f * 1.5, .055, .19, .055);
        break;
      }
      case 'hit': rustle(.19, 240, .12); tone(180, 65, 0, .18, .08, 'triangle'); break;
      case 'start': tone(360, 520, 0, .18, .075); break;
      case 'finish': tone(510, 680, 0, .22, .075); tone(710, 920, .12, .32, .06); break;
      case 'magnet': tone(420, 840, 0, .3, .075); break;
      case 'bird': tone(1100, 1750, 0, .13, .022); tone(1450, 1050, .17, .17, .018); break;
    }
    if (!voices) pan.disconnect();
  }

  dispose() {
    this.setRunning(false);
    void this.context?.close().catch(() => {});
    this.context = undefined;
  }
}
