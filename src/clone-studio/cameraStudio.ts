import { FilesetResolver, ImageSegmenter, PoseLandmarker, type NormalizedLandmark } from '@mediapipe/tasks-vision';
import { openBodyCamera } from '../body-ar/tracking/openBodyCamera';
import { initialSettings, type StudioSettings } from './settings';
import { canvas2d, EchoFrames, paintBackdrop, paintClones, paintMagic, previewFigure } from './stage';

type Delegate = 'GPU' | 'CPU';
type VisionTask<T> = { detector: T; canvas: HTMLCanvasElement; delegate: Delegate };
export type CameraStatus = { phase: 'idle' | 'loading' | 'live' | 'error'; message: string };
export const cameraOff: CameraStatus = { phase: 'idle', message: 'Start your camera to step onto the stage.' };

type Session = {
  rear: boolean;
  stream?: MediaStream;
  segmenter?: VisionTask<ImageSegmenter>;
  pose?: VisionTask<PoseLandmarker>;
  lastVideoTime: number;
  nextFrame: number;
  lastPose: number;
  poseRequest: number;
  stablePose: number;
  handsRaised: boolean;
  showing: boolean;
  recovering: boolean;
  readyMessage?: string;
  frameDeadline?: number;
};

const visionBase = new URL(`${import.meta.env.BASE_URL}vision/`, document.baseURI).href;
let fileset: ReturnType<typeof FilesetResolver.forVisionTasks> | undefined;

function withTimeout<T>(promise: Promise<T>, milliseconds: number, closeLate?: (value: T) => void) {
  return new Promise<T>((resolve, reject) => {
    let expired = false;
    const timer = window.setTimeout(() => {
      expired = true;
      reject(new Error('Loading timed out'));
    }, milliseconds);
    promise.then((value) => {
      window.clearTimeout(timer);
      if (expired) closeLate?.(value);
      else resolve(value);
    }, (error: unknown) => {
      window.clearTimeout(timer);
      reject(error);
    });
  });
}

async function createTask<T extends { close(): void }>(delegate: Delegate,
  create: (assets: Awaited<NonNullable<typeof fileset>>, canvas: HTMLCanvasElement) => Promise<T>): Promise<VisionTask<T>> {
  const canvas = document.createElement('canvas');
  const pending = fileset ??= FilesetResolver.forVisionTasks(`${visionBase}wasm`);
  const assets = await withTimeout(pending, 6000).catch((error: unknown) => {
    if (fileset === pending) fileset = undefined;
    throw error;
  });
  const detector = await withTimeout(create(assets, canvas), 15000, (late) => late.close());
  return { detector, canvas, delegate };
}

function createSegmenter(delegate: Delegate) {
  return createTask(delegate, (assets, canvas) => ImageSegmenter.createFromOptions(assets, {
    canvas,
    baseOptions: { modelAssetPath: `${visionBase}selfie_segmenter.tflite`, delegate },
    runningMode: 'VIDEO', outputCategoryMask: false, outputConfidenceMasks: true,
  }));
}

function createPose(delegate: Delegate) {
  return createTask(delegate, (assets, canvas) => PoseLandmarker.createFromOptions(assets, {
    canvas,
    baseOptions: { modelAssetPath: `${visionBase}pose_landmarker_lite.task`, delegate },
    runningMode: 'VIDEO', numPoses: 1, outputSegmentationMasks: false,
  }));
}

function cameraError(error: unknown) {
  switch (error instanceof DOMException ? error.name : '') {
    case 'NotAllowedError':
    case 'SecurityError': return 'Camera access is blocked. Allow it in your browser settings, then try again.';
    case 'NotFoundError':
    case 'OverconstrainedError': return 'We couldn’t find that camera. Connect a camera and try again.';
    case 'NotReadableError':
    case 'AbortError': return 'The camera is busy. Close other apps using it and try again.';
    default: return 'The camera couldn’t start. Check your device and try again.';
  }
}

function handsUp(pose: NormalizedLandmark[] | undefined, wasRaised: boolean) {
  const joints = [pose?.[11], pose?.[12], pose?.[15], pose?.[16]];
  if (!joints.every((joint) => joint && joint.visibility >= .45)) return false;
  const [leftShoulder, rightShoulder, leftWrist, rightWrist] = joints as NormalizedLandmark[];
  const margin = wasRaised ? .005 : .035;
  return leftWrist.y < leftShoulder.y - margin && rightWrist.y < rightShoulder.y - margin;
}

export class CameraStudio {
  private readonly display: CanvasRenderingContext2D;
  private readonly input = canvas2d();
  private readonly cutout = canvas2d();
  private readonly mask = canvas2d();
  private readonly echo = new EchoFrames();
  private readonly figures = previewFigure();
  private readonly motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  private readonly resize: ResizeObserver;
  private maskPixels?: ImageData;
  private settings = initialSettings;
  private session?: Session;
  private photo?: HTMLCanvasElement;
  private rear = false;
  private reward = -Infinity;
  private frameId = 0;
  private dirty = true;
  private disposed = false;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly video: HTMLVideoElement,
    private readonly status: (status: CameraStatus) => void, private readonly magicStatus: (message: string) => void) {
    const display = canvas.getContext('2d', { alpha: false });
    if (!display) throw new Error('Canvas is unavailable');
    this.display = display;
    this.resize = new ResizeObserver(() => { this.dirty = true; });
    this.resize.observe(canvas);
    this.motion.addEventListener('change', this.redraw);
    window.addEventListener('pagehide', this.stop);
    this.frameId = requestAnimationFrame(this.frame);
  }

  private readonly redraw = () => { this.dirty = true; };

  configure(settings: StudioSettings, photo?: HTMLCanvasElement) {
    if (!settings.echo && this.settings.echo) this.echo.clear();
    const magicChanged = this.settings.magic !== settings.magic;
    this.settings = settings;
    this.photo = photo;
    this.dirty = true;
    if (magicChanged && this.session) this.updateMagic(this.session);
  }

  get rearFacing() { return this.rear; }

  start = (rear: boolean) => { void this.open(rear); };

  flip = () => {
    if (this.session?.showing) void this.open(!this.rear, this.rear);
  };

  private async open(rear: boolean, previous?: boolean, readyMessage?: string) {
    this.release();
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      this.status({ phase: 'error', message: 'Open Clone Studio in a camera-capable browser on HTTPS or localhost.' });
      return;
    }
    const session: Session = {
      rear, lastVideoTime: -1, nextFrame: 0, lastPose: -Infinity, poseRequest: 0,
      stablePose: 0, handsRaised: false, showing: false, recovering: false, readyMessage,
    };
    this.session = session;
    this.status({ phase: 'loading', message: previous === undefined ? 'Waiting for camera permission…' : 'Switching cameras…' });
    let stream: MediaStream;
    try {
      // A stopped session can still receive permission later. Release its stream immediately.
      stream = await openBodyCamera(rear);
      if (this.session !== session) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      session.stream = stream;
      const track = stream.getVideoTracks()[0];
      if (track?.readyState !== 'live') throw new DOMException('Camera unavailable', 'NotReadableError');
      track.addEventListener('ended', () => {
        if (this.session === session) this.fail('The camera stopped. Start it again when you’re ready.');
      }, { once: true });
      this.video.srcObject = stream;
      this.status({ phase: 'loading', message: 'Starting your camera…' });
      await withTimeout(this.video.play(), 8000);
    } catch (error) {
      if (this.session !== session) return;
      if (previous !== undefined) await this.open(previous, undefined,
        rear ? 'The back camera is unavailable. Your front camera is still on.' : 'The front camera is unavailable. Your back camera is still on.');
      else this.fail(cameraError(error));
      return;
    }
    if (this.session !== session) return;
    this.rear = rear;
    this.status({ phase: 'loading', message: 'Loading the clone effect…' });
    await this.loadSegmenter(session, 'GPU');
  }

  private showPicture(session: Session, message: string) {
    if (session.showing) return;
    session.showing = true;
    window.clearTimeout(session.frameDeadline);
    this.status({ phase: 'live', message: session.readyMessage ?? message });
    session.readyMessage = undefined;
  }

  private async loadSegmenter(session: Session, delegate: Delegate) {
    try {
      const task = await createSegmenter(delegate);
      if (this.session !== session) { task.detector.close(); return; }
      session.segmenter = task;
      session.recovering = false;
      session.lastVideoTime = -1;
      session.frameDeadline = window.setTimeout(() => {
        if (this.session === session && document.visibilityState === 'visible') this.fail('No camera picture arrived. Try starting the camera again.');
      }, 10000);
      task.canvas.addEventListener('webglcontextlost', (event) => {
        event.preventDefault();
        if (this.session === session && session.segmenter === task) this.recover(session);
      }, { once: true });
      if (this.settings.magic && !session.pose) this.updateMagic(session);
    } catch {
      if (this.session !== session) return;
      if (delegate === 'GPU') {
        this.status({ phase: 'loading', message: 'Starting the clone effect with CPU mode…' });
        await this.loadSegmenter(session, 'CPU');
      } else {
        this.fail('The clone effect couldn’t load. Try again or open Clone Studio in a browser with WebGL support.');
      }
    }
  }

  private recover(session: Session) {
    if (session.recovering) return;
    if (session.segmenter?.delegate !== 'GPU') {
      this.fail('The clone effect stopped. Try restarting the camera or switching browsers.');
      return;
    }
    session.recovering = true;
    session.showing = false;
    window.clearTimeout(session.frameDeadline);
    this.status({ phase: 'loading', message: 'Graphics were interrupted. Switching to CPU mode…' });
    const previous = session.segmenter;
    session.segmenter = undefined;
    previous.detector.close();
    this.echo.clear();
    this.dirty = true;
    void this.loadSegmenter(session, 'CPU');
  }

  private updateMagic(session: Session) {
    const request = ++session.poseRequest;
    session.pose?.detector.close();
    session.pose = undefined;
    session.handsRaised = false;
    session.stablePose = 0;
    this.reward = -Infinity;
    if (this.settings.magic && session.segmenter) void this.loadMagic(session, request, session.segmenter.delegate);
    else this.magicStatus('');
  }

  private async loadMagic(session: Session, request: number, delegate: Delegate) {
    const current = () => this.session === session && session.poseRequest === request;
    this.magicStatus('Loading hands-up magic…');
    try {
      const task = await createPose(delegate);
      if (!current()) { task.detector.close(); return; }
      session.pose = task;
      session.lastPose = -Infinity;
      task.canvas.addEventListener('webglcontextlost', (event) => {
        event.preventDefault();
        if (current() && session.pose === task) this.recoverMagic(session);
      }, { once: true });
      this.magicStatus('Lift both hands above your shoulders.');
    } catch {
      if (!current()) return;
      if (delegate === 'GPU') await this.loadMagic(session, request, 'CPU');
      else this.magicStatus('Magic couldn’t load. Turn it off and on to retry.');
    }
  }

  private recoverMagic(session: Session) {
    const task = session.pose;
    session.pose = undefined;
    task?.detector.close();
    if (task?.delegate === 'GPU') void this.loadMagic(session, ++session.poseRequest, 'CPU');
    else this.magicStatus('Magic was interrupted. Turn it off and on to retry.');
  }

  private segment(session: Session, time: number) {
    const task = session.segmenter;
    if (!task || this.video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || !this.video.videoWidth
      || session.lastVideoTime === this.video.currentTime || time < session.nextFrame) return;
    session.lastVideoTime = this.video.currentTime;
    const scale = Math.min(1, 480 / Math.max(this.video.videoWidth, this.video.videoHeight));
    const width = Math.max(1, Math.round(this.video.videoWidth * scale));
    const height = Math.max(1, Math.round(this.video.videoHeight * scale));
    for (const { canvas } of [this.input, this.cutout]) {
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
    }
    this.input.drawImage(this.video, 0, 0, width, height);

    try {
      // Callback masks belong to MediaPipe. Read them here and release every wrapper before returning.
      task.detector.segmentForVideo(this.input.canvas, time, (result) => {
        try {
          const foreground = result.confidenceMasks?.[1] ?? result.confidenceMasks?.[0];
          if (!foreground) throw new Error('Person confidence mask unavailable');
          const { width: mw, height: mh } = foreground;
          if (!this.maskPixels || this.maskPixels.width !== mw || this.maskPixels.height !== mh) {
            this.mask.canvas.width = mw;
            this.mask.canvas.height = mh;
            this.maskPixels = this.mask.createImageData(mw, mh);
          }
          const confidence = foreground.getAsFloat32Array();
          const pixels = this.maskPixels.data;
          for (let i = 0; i < confidence.length; i++) {
            // Remove low-confidence haze while keeping a soft transition at the edges.
            pixels[i * 4 + 3] = (confidence[i] - .22) * 425;
          }
          this.mask.putImageData(this.maskPixels, 0, 0);
          this.cutout.clearRect(0, 0, width, height);
          this.cutout.drawImage(this.input.canvas, 0, 0);
          this.cutout.save();
          try {
            this.cutout.globalCompositeOperation = 'destination-in';
            this.cutout.filter = 'blur(2px)';
            this.cutout.drawImage(this.mask.canvas, 0, 0, width, height);
          } finally {
            this.cutout.restore();
          }
        } finally {
          result.confidenceMasks?.forEach((mask) => mask.close());
          result.categoryMask?.close();
        }
      });
    } catch {
      this.recover(session);
      return;
    }
    if (this.session !== session || session.segmenter !== task) return;
    if (this.settings.echo) this.echo.push(this.cutout.canvas);
    this.showPicture(session, 'Step back a little so your hands fit in the picture.');
    this.dirty = true;
    if (session.pose && time - session.lastPose >= 110) this.checkPose(session, time);
    // Leave time for input and paint when inference takes longer than a display frame.
    session.nextFrame = Math.max(time + (task.delegate === 'CPU' ? 38 : 28), performance.now() + 8);
  }

  private checkPose(session: Session, time: number) {
    session.lastPose = time;
    try {
      session.pose?.detector.detectForVideo(this.input.canvas, time, (result) => {
        const raised = handsUp(result.landmarks[0], session.handsRaised);
        session.stablePose = raised === session.handsRaised ? 0 : session.stablePose + 1;
        if (session.stablePose < 2) return;
        session.handsRaised = raised;
        session.stablePose = 0;
        if (raised) {
          this.reward = time;
          this.magicStatus('Magic! Lower your hands to play again.');
        } else this.magicStatus('Lift both hands above your shoulders.');
      });
    } catch {
      this.recoverMagic(session);
    }
  }

  private paint(time: number) {
    const size = this.canvas.getBoundingClientRect();
    const scale = Math.min(window.devicePixelRatio || 1, 1.75, 1440 / Math.max(1, size.width, size.height));
    const width = Math.max(1, Math.round(size.width * scale));
    const height = Math.max(1, Math.round(size.height * scale));
    if (this.canvas.width !== width) this.canvas.width = width;
    if (this.canvas.height !== height) this.canvas.height = height;
    const live = Boolean(this.session?.showing);
    const room = live && this.settings.backdrop === 'none';
    const reduced = this.motion.matches;
    const mirror = !this.session?.rear;
    paintBackdrop(this.display, this.settings.backdrop, reduced ? 0 : time, this.photo,
      room ? this.input.canvas : undefined, mirror);
    paintClones(this.display, this.settings, live ? this.cutout.canvas : undefined, this.figures, this.echo, mirror, room);
    paintMagic(this.display, time - this.reward, reduced);
  }

  private readonly frame = (time: number) => {
    if (this.disposed) return;
    this.frameId = requestAnimationFrame(this.frame);
    if (this.session) this.segment(this.session, time);
    const rewardActive = time - this.reward < 1350;
    if (!this.dirty && !rewardActive && (this.settings.backdrop !== 'aurora' || this.motion.matches)) return;
    // Redraw once after the reward expires, even if the camera delivers no new frames.
    this.dirty = rewardActive;
    this.paint(time);
  };

  private release() {
    const session = this.session;
    this.session = undefined;
    window.clearTimeout(session?.frameDeadline);
    session?.stream?.getTracks().forEach((track) => track.stop());
    this.video.pause();
    this.video.srcObject = null;
    session?.segmenter?.detector.close();
    session?.pose?.detector.close();
    this.echo.clear();
    for (const { canvas } of [this.input, this.cutout, this.mask]) canvas.width = canvas.height = 1;
    this.maskPixels = undefined;
    this.magicStatus('');
    this.reward = -Infinity;
    this.dirty = true;
  }

  private fail(message: string) {
    this.release();
    this.paint(performance.now());
    this.status({ phase: 'error', message });
  }

  readonly stop = () => {
    this.release();
    this.paint(performance.now());
    this.status(cameraOff);
  };

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    this.resize.disconnect();
    this.motion.removeEventListener('change', this.redraw);
    window.removeEventListener('pagehide', this.stop);
    this.release();
    this.canvas.width = this.canvas.height = 1;
  }
}
