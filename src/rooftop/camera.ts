import type { FilesetResolver, NormalizedLandmark, PoseLandmarker } from '@mediapipe/tasks-vision';
import { RooftopPose, type RooftopReading } from './pose';

type Vision = { FilesetResolver: typeof FilesetResolver; PoseLandmarker: typeof PoseLandmarker };
type WorkerReply = { type: 'ready' | 'error' } | { type: 'pose'; points?: NormalizedLandmark[]; now: number };

export class RooftopCamera {
  private readonly tracker = new RooftopPose();
  private readonly visionUrl = new URL(`${import.meta.env.BASE_URL}vision/`, document.baseURI).href;
  private reading?: RooftopReading;
  private stream?: MediaStream;
  private worker?: Worker;
  private pose?: PoseLandmarker;
  private frameId?: number;
  private warmupTimer?: number;
  private watchdog?: number;
  private closed = false;
  private opening = false;
  private started = false;
  private busySince?: number;
  private lastResult = -Infinity;
  private lastFrame = -1;
  private lastScan = -Infinity;
  private fallbackInterval = 65;

  constructor(
    private readonly video: HTMLVideoElement,
    private readonly onReading: (reading: RooftopReading) => void,
    private readonly onFailure: () => void
  ) {}

  async open() {
    if (this.closed || this.opening) return;
    this.opening = true;
    this.publish({ lane: 0, duck: false, status: 'calibrating' });
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } }
      });
      if (this.closed) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      this.stream = stream;
      stream.getVideoTracks()[0]?.addEventListener('ended', this.fail, { once: true });
      this.video.srcObject = stream;
      await this.video.play();
      if (!this.closed && !this.startWorker()) await this.prepareFallback();
    } catch {
      this.fail();
    }
  }

  close() {
    this.closed = true;
    this.stopWorker();
    window.clearInterval(this.watchdog);
    if (this.frameId !== undefined) {
      if (this.video.cancelVideoFrameCallback) this.video.cancelVideoFrameCallback(this.frameId);
      else cancelAnimationFrame(this.frameId);
    }
    this.stream?.getTracks().forEach(track => {
      track.removeEventListener('ended', this.fail);
      track.stop();
    });
    if (this.video.srcObject === this.stream) this.video.srcObject = null;
    this.stream = undefined;
    this.pose?.close();
    this.pose = undefined;
  }

  private readonly fail = () => {
    if (this.closed) return;
    this.close();
    this.onFailure();
  };

  private publish(reading: RooftopReading) {
    if (this.reading?.status === reading.status && this.reading.lane === reading.lane && this.reading.duck === reading.duck) return;
    this.reading = reading;
    this.onReading(reading);
  }

  private startWorker() {
    if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined') return false;
    try {
      // This MediaPipe version loads its WASM glue with importScripts in a worker.
      const worker = new Worker(new URL('./pose-worker.ts', import.meta.url), { type: 'classic' });
      this.worker = worker;
      const fallback = () => {
        if (this.worker !== worker) return;
        this.stopWorker();
        void this.prepareFallback();
      };
      worker.onerror = fallback;
      worker.onmessageerror = fallback;
      worker.onmessage = ({ data }: MessageEvent<WorkerReply>) => {
        if (this.worker !== worker) return;
        if (data.type === 'error') {
          fallback();
        } else if (data.type === 'ready') {
          window.clearTimeout(this.warmupTimer);
          this.startScanning();
        } else if (data.type === 'pose') {
          this.busySince = undefined;
          this.applyPose(data.points, data.now);
        }
      };
      worker.postMessage({ visionUrl: this.visionUrl });
      this.warmupTimer = window.setTimeout(fallback, 7000);
      return true;
    } catch {
      this.stopWorker();
      return false;
    }
  }

  private stopWorker() {
    window.clearTimeout(this.warmupTimer);
    this.worker?.terminate();
    this.worker = undefined;
    this.busySince = undefined;
  }

  private async prepareFallback() {
    try {
      const vision: Vision = await import(/* @vite-ignore */ `${this.visionUrl}vision_bundle.mjs`);
      if (this.closed) return;
      const wasm = await vision.FilesetResolver.forVisionTasks(`${this.visionUrl}wasm`);
      if (this.closed) return;
      const pose = await vision.PoseLandmarker.createFromOptions(wasm, {
        baseOptions: { modelAssetPath: `${this.visionUrl}pose_landmarker_lite.task`, delegate: 'CPU' },
        runningMode: 'VIDEO',
        numPoses: 1
      });
      if (this.closed) pose.close();
      else {
        this.pose = pose;
        this.startScanning();
      }
    } catch {
      this.fail();
    }
  }

  private startScanning() {
    if (this.started) return;
    this.started = true;
    this.lastResult = performance.now();
    this.watchdog = window.setInterval(() => {
      const now = performance.now();
      if (now - this.lastResult > 220) this.publish(this.tracker.sample(undefined, now));
      if (this.busySince !== undefined && now - this.busySince > 1500) {
        this.stopWorker();
        void this.prepareFallback();
      }
      // The framing preview is hidden while running, which can starve video frame callbacks.
      if (!document.hidden && now - this.lastScan > 100) this.detect(now);
    }, 120);
    this.queueFrame();
  }

  private queueFrame() {
    if (this.closed) return;
    this.frameId = this.video.requestVideoFrameCallback
      ? this.video.requestVideoFrameCallback(this.scan)
      : requestAnimationFrame(this.scan);
  }

  private readonly scan = (now: number) => {
    this.frameId = undefined;
    if (this.closed) return;
    this.queueFrame();
    if (!document.hidden) this.detect(now);
  };

  private detect(now: number) {
    const gap = this.worker ? 30 : this.fallbackInterval;
    if ((!this.worker && !this.pose) || this.busySince !== undefined || this.video.readyState < 2 ||
        now - this.lastScan < gap || this.lastFrame === this.video.currentTime) return;
    this.lastScan = now;
    this.lastFrame = this.video.currentTime;
    if (this.worker) {
      const worker = this.worker;
      this.busySince = performance.now();
      void this.sendFrame(worker, now);
    } else if (this.pose) {
      const start = performance.now();
      try {
        this.applyPose(this.pose.detectForVideo(this.video, now).landmarks[0], now);
        this.fallbackInterval = Math.min(145, Math.max(65, (performance.now() - start) * 4));
      } catch {
        this.fail();
      }
    }
  }

  private async sendFrame(worker: Worker, now: number) {
    let frame: ImageBitmap | undefined;
    try {
      frame = await createImageBitmap(this.video);
      if (this.worker !== worker) return;
      worker.postMessage({ frame, now }, [frame]);
      frame = undefined;
    } catch {
      if (this.worker !== worker) return;
      this.stopWorker();
      void this.prepareFallback();
    } finally {
      frame?.close();
    }
  }

  private applyPose(points: NormalizedLandmark[] | undefined, now: number) {
    this.lastResult = performance.now();
    this.publish(this.tracker.sample(points, now));
  }
}
