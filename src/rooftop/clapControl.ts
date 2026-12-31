// Optional microphone input. PCM stays in the browser and is discarded after classification.
export class ClapControl {
  private stream?: MediaStream;
  private context?: AudioContext;
  private worker?: Worker;
  private node?: AudioWorkletNode;
  private generation = 0;
  private busy = false;
  private lastClap = -Infinity;
  private timer?: number;

  constructor(private readonly onClap: () => void, private readonly onError: () => void, private readonly onReady: () => void) {}

  async start() {
    const generation = ++this.generation;
    const base = new URL(import.meta.env.BASE_URL, document.baseURI).href;
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof AudioWorkletNode === 'undefined') throw new Error('Unavailable');
      const context = this.context = new AudioContext();
      await context.resume();
      if (generation !== this.generation) return;
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: false });
      if (generation !== this.generation) { stream.getTracks().forEach(track => track.stop()); return; }
      this.stream = stream;
      stream.getAudioTracks()[0]?.addEventListener('ended', () => this.fail(generation), { once: true });
      await context.audioWorklet.addModule(`${base}rooftop/capture-worklet.js`);
      if (generation !== this.generation) return;
      const worker = this.worker = new Worker(new URL('./audio-worker.ts', import.meta.url), { type: 'classic' });
      worker.onerror = () => this.fail(generation);
      worker.onmessage = ({ data }: MessageEvent<{ type: string; clap?: boolean }>) => {
        if (generation !== this.generation) return;
        if (data.type === 'error') { this.fail(generation); return; }
        if (data.type === 'ready') {
          window.clearTimeout(this.timer);
          const node = this.node = new AudioWorkletNode(context, 'runner-capture');
          node.port.onmessage = ({ data: samples }: MessageEvent<Float32Array>) => {
            if (this.busy || this.worker !== worker) return;
            this.busy = true;
            worker.postMessage({ samples }, [samples.buffer]);
          };
          const silent = context.createGain();
          silent.gain.value = 0;
          context.createMediaStreamSource(stream).connect(node).connect(silent).connect(context.destination);
          this.onReady();
        } else if (data.type === 'result') {
          this.busy = false;
          const now = performance.now();
          if (data.clap && now - this.lastClap > 3000) { this.lastClap = now; this.onClap(); }
        }
      };
      worker.postMessage({ base });
      this.timer = window.setTimeout(() => this.fail(generation), 12000);
    } catch { this.fail(generation); }
  }

  private fail(generation: number) {
    if (generation !== this.generation) return;
    this.stop();
    this.onError();
  }

  stop() {
    this.generation++;
    window.clearTimeout(this.timer);
    this.worker?.terminate();
    this.worker = undefined;
    this.node?.disconnect();
    this.node = undefined;
    this.stream?.getTracks().forEach(track => track.stop());
    this.stream = undefined;
    void this.context?.close().catch(() => {});
    this.context = undefined;
    this.busy = false;
  }
}
