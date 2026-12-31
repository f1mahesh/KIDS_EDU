import { Euler, MathUtils, Quaternion, Vector3, type PerspectiveCamera, type WebGLRenderer } from 'three';

export type View = 'table' | 'camera' | 'webcam' | 'xr';
type OrientationAPI = typeof DeviceOrientationEvent & {
  requestPermission?: () => Promise<PermissionState>;
};

const backCamera = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);
const screenAxis = new Vector3(0, 0, 1);
const up = new Vector3(0, 1, 0);
const cameraUnavailable = 'Camera unavailable. Let’s play in 3D Table Mode.';
const placementUnavailable = 'Room placement is unavailable. Let’s play in 3D Table Mode.';

// Touchscreen laptops can expose both a coarse pointer and a working gyro.
export function handheld() {
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

async function allowMotion() {
  const orientation = window.DeviceOrientationEvent as OrientationAPI | undefined;
  if (!orientation) return false;
  try {
    // iOS requires this call directly inside the tap, before any camera awaits.
    return !orientation.requestPermission || await orientation.requestPermission() === 'granted';
  } catch {
    return false;
  }
}

/** Owns media and tracking. SpaceScene owns the draw loop and the table camera. */
export class RoomCamera {
  private active?: AbortController;
  private disposed = false;
  private session?: XRSession;
  private hitSource?: XRHitTestSource;
  private reticle?: HTMLButtonElement;
  private readonly surface = new Vector3();
  private readonly lastHit = new Vector3();
  private frames = 0;
  private readonly angles = new Euler(0, 0, 0, 'YXZ');
  private readonly correction = new Quaternion();
  private readonly origin = new Quaternion();
  private readonly target = new Quaternion();
  private screenAngle?: number;
  private lastUpdate = 0;

  constructor(
    private renderer: WebGLRenderer,
    private camera: PerspectiveCamera,
    private video: HTMLVideoElement,
    private overlay: HTMLElement,
    private onMode: (mode: View, message?: string) => void,
    private onPlace: (origin: Vector3, yaw: number) => void,
  ) {
    window.addEventListener('pagehide', this.stop);
  }

  static async supportsXR() {
    try {
      return !!(window.isSecureContext && await navigator.xr?.isSessionSupported('immersive-ar'));
    } catch {
      return false;
    }
  }

  get tracked() {
    return this.screenAngle !== undefined;
  }

  recenter(angle = 0) {
    this.camera.quaternion.setFromAxisAngle(up, -angle);
    this.screenAngle = undefined;
  }

  // A swipe remains useful when the sensor sends stale or intermittent readings.
  pan(radians: number) {
    const offset = this.correction.setFromAxisAngle(up, radians);
    this.camera.quaternion.premultiply(offset);
    if (this.tracked) {
      this.origin.premultiply(offset);
      this.target.premultiply(offset);
    }
  }

  private orient = ({ alpha, beta, gamma }: DeviceOrientationEvent) => {
    if (alpha == null || beta == null || gamma == null) return;
    if (!Number.isFinite(alpha + beta + gamma)) return;
    const angle = window.screen.orientation?.angle ?? window.orientation ?? 0;
    const rad = MathUtils.DEG2RAD;
    this.angles.set(beta * rad, alpha * rad, -gamma * rad);
    this.target.setFromEuler(this.angles).multiply(backCamera)
      .multiply(this.correction.setFromAxisAngle(screenAxis, -angle * rad));
    if (angle !== this.screenAngle) {
      // Start on the current view, including when switching screen orientation.
      this.screenAngle = angle;
      this.origin.copy(this.target).invert().premultiply(this.camera.quaternion);
      this.lastUpdate = performance.now();
    }
    this.target.premultiply(this.origin);
  };

  async start(rear: boolean) {
    if (this.disposed || this.session) return;
    this.release();
    if (!navigator.mediaDevices?.getUserMedia) {
      this.onMode('table', cameraUnavailable);
      return;
    }
    this.active = new AbortController();
    const { signal } = this.active;
    const mobile = handheld();
    const motion = rear && mobile && await allowMotion();
    if (signal.aborted) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: rear ? { exact: 'environment' } : 'user' } });
      const close = () => stream.getTracks().forEach(track => track.stop());
      if (signal.aborted) return close();
      signal.addEventListener('abort', close, { once: true });
      const track = stream.getVideoTracks()[0];
      if (!track || track.readyState === 'ended') throw new Error('No video track');
      const facing = track.getSettings?.().facingMode;
      // Mirror player-facing webcam play. The room camera must keep sensor
      // and video directions aligned with the physical room.
      const playerView = facing ? facing === 'user' : !rear;
      this.video.classList.toggle('mirrored', playerView);
      track.addEventListener('ended', () => this.fallback(cameraUnavailable), { signal });
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) this.stop();
      }, { signal });
      this.video.muted = true;
      this.video.playsInline = true;
      this.video.srcObject = stream;
      await this.video.play();
      if (signal.aborted) return;
      this.camera.position.set(0, 0, 0);
      this.camera.quaternion.identity();
      if (playerView) {
        this.onMode('webcam', 'Click or tap a planet or its name on screen.');
        return;
      }
      if (motion) {
        window.addEventListener('deviceorientation', this.orient, { signal });
        // Some browsers expose the API but send only empty events.
        const timeout = window.setTimeout(() => {
          if (!this.tracked && !signal.aborted) {
            window.removeEventListener('deviceorientation', this.orient);
            this.onMode('camera', 'Swipe or use the arrows. Tap a planet or its name.');
          }
        }, 1600);
        signal.addEventListener('abort', () => clearTimeout(timeout), { once: true });
      }
      this.onMode('camera', motion ? 'Turn or swipe. Tap a planet or its name.' : 'Swipe or use the arrows. Tap a planet or its name.');
    } catch {
      if (!signal.aborted) this.fallback(cameraUnavailable);
    }
  }

  async startXR() {
    if (this.disposed || this.session) return;
    // Release the ordinary camera before asking ARCore for exclusive access.
    this.release();
    this.active = new AbortController();
    const { signal } = this.active;
    try {
      const session = await navigator.xr?.requestSession('immersive-ar', {
        requiredFeatures: ['hit-test', 'dom-overlay'],
        domOverlay: { root: this.overlay },
      });
      if (!session) throw new Error('WebXR unavailable');
      if (signal.aborted) {
        await session.end();
        return;
      }
      this.session = session;
      session.addEventListener('end', () => {
        // Three restores the original framebuffer and projection in its own end handler.
        this.session = undefined;
        queueMicrotask(() => { if (!signal.aborted) this.fallback(); });
      }, { once: true, signal });
      this.overlay.addEventListener('beforexrselect', event => event.preventDefault(), { signal });
      const viewer = await session.requestReferenceSpace('viewer');
      if (signal.aborted) return;
      const source = await session.requestHitTestSource?.({ space: viewer });
      if (!source) throw new Error('Surface detection unavailable');
      if (signal.aborted) {
        source.cancel();
        return;
      }
      this.hitSource = source;
      this.renderer.xr.enabled = true;
      this.renderer.xr.setReferenceSpaceType('local');
      await this.renderer.xr.setSession(session);
      if (signal.aborted) return;
      const space = this.renderer.xr.getReferenceSpace();
      if (!space) throw new Error('No local reference space');
      space.addEventListener('reset', this.beginPlacement, { signal });
      this.beginPlacement();
    } catch {
      if (!signal.aborted) this.fallback(placementUnavailable);
    }
  }

  private beginPlacement = () => {
    this.frames = 0;
    this.reticle?.remove();
    const button = this.reticle = document.createElement('button');
    button.type = 'button';
    button.disabled = true;
    button.textContent = 'Aim';
    button.style.cssText = `
      position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);
      width:84px;height:84px;padding:0;border-radius:50%;border:3px solid white;
      background:#09364999;color:white;font:inherit;font-weight:800;pointer-events:auto;
      box-shadow:0 2px 10px #00203240;`;
    button.onclick = () => {
      if (button.disabled || this.reticle !== button) return;
      const eye = this.renderer.xr.getCamera().position;
      const yaw = Math.atan2(eye.x - this.surface.x, eye.z - this.surface.z);
      button.remove();
      this.reticle = undefined;
      this.onPlace(this.surface.clone(), yaw);
    };
    this.overlay.append(button);
    this.onMode('xr', 'Aim at a clear floor. Tap Place when ready.');
  };

  update(frame?: XRFrame) {
    if (this.tracked) {
      const now = performance.now();
      this.camera.quaternion.slerp(this.target, 1 - Math.exp((this.lastUpdate - now) / 60));
      this.lastUpdate = now;
    }
    if (!frame || !this.reticle || !this.hitSource || frame.session !== this.session) return;
    const space = this.renderer.xr.getReferenceSpace();
    if (!space) return;
    const pose = frame.getHitTestResults(this.hitSource)[0]?.getPose(space);
    // The second column is the surface normal. Ignore walls and unstable hits.
    if (pose && pose.transform.matrix[5] > .9) {
      this.surface.fromArray(pose.transform.matrix, 12);
      this.frames = this.surface.distanceToSquared(this.lastHit) < .005 ? this.frames + 1 : 1;
      this.lastHit.copy(this.surface);
    } else {
      this.frames = 0;
    }
    const ready = this.frames >= 4;
    if (ready === this.reticle.disabled) {
      this.reticle.disabled = !ready;
      this.reticle.textContent = ready ? 'Place' : 'Aim';
      this.reticle.style.background = ready ? '#006c60' : '#09364999';
    }
  }

  private release() {
    this.active?.abort();
    this.active = undefined;
    this.screenAngle = undefined;
    this.video.classList.remove('mirrored');
    if (this.video.srcObject) {
      this.video.pause();
      this.video.srcObject = null;
    }
    this.reticle?.remove();
    this.reticle = undefined;
    try {
      this.hitSource?.cancel();
    } catch {
      // An interrupted session may already have invalidated its hit source.
    }
    this.hitSource = undefined;
    this.renderer.xr.enabled = false;
    const session = this.session;
    this.session = undefined;
    return session?.end().catch(() => undefined);
  }

  private fallback(message?: string) {
    const ending = this.release();
    const restore = () => {
      if (!this.disposed && !this.active) this.onMode('table', message);
    };
    if (ending) void ending.then(restore);
    else restore();
  }

  stop = () => this.fallback();

  dispose() {
    this.disposed = true;
    window.removeEventListener('pagehide', this.stop);
    void this.release();
  }
}
