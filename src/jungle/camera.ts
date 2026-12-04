import type { FilesetResolver, HandLandmarker, PoseLandmarker } from '@mediapipe/tasks-vision';
import { handAction, Steps } from './gestures';
import type { SafariHost } from './register';

type Vision = { FilesetResolver: typeof FilesetResolver; PoseLandmarker: typeof PoseLandmarker };
const visionPath = `${import.meta.env.BASE_URL}vision/`;

export class SafariCamera {
  private stream?: MediaStream;
  private pose?: PoseLandmarker;
  private hands?: HandLandmarker;
  private closed = false;
  private lastFrame = -1;
  private lastScan = -Infinity;
  private steps = new Steps();
  private pinch = true;
  private palmSince = 0;

  constructor(private video: HTMLVideoElement, private host: SafariHost, private status: (text: string) => void,
    private fallback: () => void) {}

  async open() {
    this.status('Waiting for camera permission…');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }
      });
      if (this.closed) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      this.stream = stream;
      stream.getVideoTracks()[0]?.addEventListener('ended', this.fallback, { once: true });
      this.video.srcObject = stream;
      await this.video.play();
      if (this.closed) return;
      this.status('Loading movement controls…');
      const moduleUrl = new URL(`${visionPath}vision_bundle.mjs`, document.baseURI).href;
      const vision: Vision = await import(/* @vite-ignore */ moduleUrl);
      if (this.closed) return;
      const wasm = await vision.FilesetResolver.forVisionTasks(`${visionPath}wasm`);
      if (this.closed) return;
      const pose = await vision.PoseLandmarker.createFromOptions(wasm, {
        baseOptions: { modelAssetPath: `${visionPath}pose_landmarker_lite.task`, delegate: 'CPU' },
        runningMode: 'VIDEO',
        numPoses: 1
      });
      if (this.closed) {
        pose.close();
        return;
      }
      this.pose = pose;
      const hands = await this.host.createHandLandmarker(1, true);
      if (this.closed) hands.close();
      else {
        this.hands = hands;
        this.status('Stand still for a moment, then walk in place.');
      }
    } catch {
      if (!this.closed) this.fallback();
    }
  }

  sample(now: number, phase: 'walk' | 'search' | 'found', actions: {
    step: () => void; look: (shift: number) => void; photo: () => void; continue: () => void;
  }) {
    if (!this.pose || !this.hands || this.video.readyState < 2 ||
        now - this.lastScan < 67 || this.lastFrame === this.video.currentTime) return;
    this.lastScan = now;
    this.lastFrame = this.video.currentTime;
    try {
      if (phase === 'walk') {
        const state = this.steps.sample(this.pose.detectForVideo(this.video, now).landmarks[0] ?? [], now);
        const instructions = {
          tracking: 'Step back until the camera sees both feet.',
          calibrate: 'Stand still for a moment.',
          ready: 'Walk in place or hold Walk.',
          step: 'Walk in place or hold Walk.'
        };
        this.status(instructions[state]);
        if (state === 'step') actions.step();
        return;
      }
      const hand = this.hands.detectForVideo(this.video, now).landmarks[0];
      if (!hand) {
        this.palmSince = 0;
        this.pinch = true;
        this.status(phase === 'found' ? 'Show an open palm or tap Continue.' : 'Show one hand to look around.');
        return;
      }
      const { x, pinch, open } = handAction(hand, this.video.videoWidth / this.video.videoHeight);
      if (phase === 'search') {
        this.status('Move your hand to look. Pinch to take a photo.');
        const offset = x - .5;
        if (Math.abs(offset) > .09) actions.look(Math.max(-.10, Math.min(.10, offset * .33)));
        if (pinch < .31 && !this.pinch) {
          this.pinch = true;
          actions.photo();
        }
        if (pinch > .47) this.pinch = false;
      } else {
        this.status('Show an open palm or tap Continue.');
        if (!open) this.palmSince = 0;
        else if (!this.palmSince) this.palmSince = now;
        else if (now - this.palmSince > 650) actions.continue();
      }
    } catch {
      this.fallback();
    }
  }

  reset() {
    this.steps = new Steps();
    this.pinch = true;
    this.palmSince = 0;
  }

  close() {
    this.closed = true;
    this.stream?.getTracks().forEach(track => {
      track.removeEventListener('ended', this.fallback);
      track.stop();
    });
    this.video.srcObject = null;
    this.pose?.close();
    this.hands?.close();
  }
}
