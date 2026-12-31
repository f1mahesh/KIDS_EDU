// Downsample microphone input to the 16 kHz mono windows used by YAMNet.
class RunnerCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.window = new Float32Array(15600);
    this.index = 0;
    this.phase = 0;
    this.sum = 0;
    this.count = 0;
  }

  process(inputs) {
    const channels = inputs[0];
    if (!channels?.length || !channels[0].length) return true;
    for (let i = 0; i < channels[0].length; i++) {
      let sample = 0;
      for (const channel of channels) sample += channel[i] / channels.length;
      this.sum += sample;
      this.count++;
      this.phase += 16000;
      while (this.phase >= sampleRate) {
        this.phase -= sampleRate;
        this.window[this.index++] = this.sum / this.count;
        this.sum = 0;
        this.count = 0;
        if (this.index === this.window.length) {
          this.port.postMessage(this.window, [this.window.buffer]);
          this.window = new Float32Array(15600);
          this.index = 0;
        }
      }
    }
    return true;
  }
}
registerProcessor('runner-capture', RunnerCapture);
