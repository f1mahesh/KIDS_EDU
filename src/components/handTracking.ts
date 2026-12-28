import type { HandLandmarker } from '@mediapipe/tasks-vision';
import type { KidAppBridge } from '../types/kidapp';

type Point = { x: number; y: number };
const tips = [4, 8, 12, 16, 20];
const holdTime = (sticky: boolean) => sticky ? 500 : 220;
export type Hand = { palm: Point; tips: Point[]; raised: boolean[]; seen: number; fist: boolean; span?: number };
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

// Measure extension along each finger instead of relying on "up" in the
// image. The thumb opens away from the pinky, across the width of the palm.
export function raisedFingers(hand: Point[]) {
  const span = Math.max(distance(hand[0], hand[9]), distance(hand[5], hand[17]));
  return tips.map(i => {
    const tip = hand[i], joint = hand[i - 2], base = hand[i - 3];
    if (i === 4) {
      return distance(tip, hand[17]) > distance(hand[3], hand[17]) + span * .07 &&
        distance(tip, hand[5]) > span * .32;
    }
    return distance(tip, hand[0]) > distance(joint, hand[0]) + span * .1 &&
      distance(tip, base) > distance(joint, base) * 1.22;
  });
}

// Require the four long fingers to fold toward the wrist. Normal pinches and
// moving the hands together should still be available for making music.
export function isFist(hand: Point[]) {
  return tips.slice(1).every(i => distance(hand[0], hand[i]) < distance(hand[0], hand[i - 3]) * 1.17);
}

export class SceneGesture {
  private since?: number;
  private latched = false;

  update(closed: boolean, now: number) {
    if (!closed) {
      this.since = undefined;
      this.latched = false;
      return false;
    }
    this.since ??= now;
    if (this.latched || now - this.since < 650) return false;
    this.latched = true;
    return true;
  }
}

// Match the centered, object-fit: cover preview exactly. Cropping before
// recognition keeps people outside the player's view out of the detector.
export function cameraCrop(sourceW: number, sourceH: number, width: number, height: number, zoom: number) {
  const scale = Math.max(width / sourceW, height / sourceH) * zoom;
  const w = width / scale, h = height / scale;
  return { x: (sourceW - w) / 2, y: (sourceH - h) / 2, width: w, height: h };
}

// The palm detector scales its input down. On a very wide or tall phone a
// second, tighter search gives distant hands more pixels without moving the
// preview. Keep the successful framing until the player reaches its edge.
export class HandSearch {
  private level = 0;
  private misses = 0;

  window(aspect: number, level = this.level) {
    const scale = level === 2 ? 2 / 3 : 1;
    const width = level ? Math.min(1, 1.15 / aspect) * scale : 1;
    const height = level ? Math.min(1, 1.15 * aspect) * scale : 1;
    return { x: (1 - width) / 2, y: (1 - height) / 2, width, height };
  }

  update(hands: (Hand | undefined)[], now: number, aspect: number) {
    const seen = hands.filter((hand): hand is Hand => hand?.seen === now);
    const atEdge = (area: ReturnType<HandSearch['window']>) => seen.some(hand => hand.tips.some(p =>
      (area.width < 1 && Math.abs(p.x - .5) > area.width * .46) ||
      (area.height < 1 && Math.abs(p.y - .5) > area.height * .46)));
    if (atEdge(this.window(aspect))) {
      this.level = 0;
      this.misses = 0;
    } else if (seen.length === 2) {
      this.misses = 0;
    } else if (++this.misses >= (seen.length ? 5 : 2)) {
      // A one-handed drawing must not lose its brush to a narrower search.
      const next = (this.level + 1) % 3;
      if (!atEdge(this.window(aspect, next))) this.level = next;
      this.misses = 0;
    }
  }
}

// On the rear camera, look beyond the first two detections. Favor nearby,
// centered hands and keep following a player as they stretch to the sides.
export function playerHands(landmarks: Point[][], previous: (Hand | undefined)[], aspect: number, sticky = false) {
  const span = (a: Point, b: Point) =>
    Math.hypot((a.x - b.x) * aspect, a.y - b.y) / Math.min(1, aspect);
  const candidates = landmarks.filter(points => points.length >= 21).map(points => {
    const palm = { x: 1 - points[9].x, y: points[9].y };
    const size = (span(points[0], points[9]) + span(points[5], points[17])) / 2;
    const center = Math.hypot(palm.x - .5, palm.y - .5);
    const tracked = previous.some(hand => hand && distance(hand.palm, palm) < .13);
    const score = size * (1 - .65 * center) * (tracked ? (sticky ? 3 : 1.5) : 1);
    return { points, size, score, tracked };
  });
  const largest = Math.max(0, ...candidates.map(candidate => candidate.size));
  // Don't drop a tracked hand just because its partner moved closer to the lens.
  return candidates.filter(candidate => candidate.size >= (sticky && candidate.tracked ? .025 : Math.max(.04, largest * .48)))
    .sort((a, b) => b.score - a.score).slice(0, 2).map(candidate => candidate.points);
}

export class HandTracker {
  hands: (Hand | undefined)[] = [undefined, undefined];

  sample(landmarks: Point[][], now: number, aspect = 1, rear = false, sticky = false) {
    // Ignore a few dropped frames, then let go of missing hands.
    this.hands = this.hands.map(hand => hand && now - hand.seen < holdTime(sticky) ? hand : undefined);
    const selected = rear ? playerHands(landmarks, this.hands, aspect, sticky) : landmarks.slice(0, 2);
    const incoming = selected.filter(hand => hand.length >= 21).map(hand => {
      const mirror = (index: number) => ({ x: 1 - hand[index].x, y: hand[index].y });
      // Landmark x and y are relative to different dimensions. Measure
      // gestures in square units, especially on a wide mirrored TV.
      const shape = hand.map(p => ({ x: p.x * aspect, y: p.y }));
      const span = (distance(shape[0], shape[9]) + distance(shape[5], shape[17])) / 2;
      return { palm: mirror(9), tips: tips.map(mirror), raised: raisedFingers(shape), seen: now, fist: isFist(shape), span };
    });
    if (!incoming.length) return;

    // Detector order can change on every frame. Match by palm proximity,
    // starting with the two sides of the screen until we have history.
    const cost = (hand: Hand, side: number) => {
      const previous = this.hands[side];
      // A hand reaching across the screen should keep its identity even
      // when its palm gets closer to the far edge than to its last pose.
      return previous ? distance(previous.palm, hand.palm) : .18 + Math.abs(side - hand.palm.x) * .5;
    };
    const [a, b] = incoming;
    const swap = cost(a, 1) + (b ? cost(b, 0) : 0) < cost(a, 0) + (b ? cost(b, 1) : 0);
    incoming.forEach((hand, i) => {
      const side = swap ? 1 - i : i;
      const previous = this.hands[side];
      if (previous) {
        hand.tips.forEach((p, index) => {
          const last = previous.tips[index];
          // Smooth tiny landmark jitter without lagging behind a fast pull.
          const follow = Math.min(1, .28 + 10 * distance(p, last));
          p.x = last.x + (p.x - last.x) * follow;
          p.y = last.y + (p.y - last.y) * follow;
        });
      }
      this.hands[side] = hand;
    });
  }
}

export async function tuneRearCamera(track: MediaStreamTrack) {
  // Some mobile browsers expose neither of these optional controls.
  try {
    const modes = track.getCapabilities?.() as { focusMode?: string[]; exposureMode?: string[] } | undefined;
    const advanced = (['focusMode', 'exposureMode'] as const)
      .filter(name => modes?.[name]?.includes('continuous'))
      .map(name => ({ [name]: 'continuous' }));
    if (advanced.length) await track.applyConstraints({ ...track.getConstraints(), advanced });
  } catch {
    // A working video stream is still usable if a lens rejects a setting.
  }
}

export function trackHands(
  app: Pick<KidAppBridge, 'openMotionCamera' | 'createHandLandmarker'> & Partial<Pick<KidAppBridge, 'motionCameraFacing'>>,
  video: HTMLVideoElement, signal: AbortSignal, fallback: () => void
) {
  const rear = app.motionCameraFacing === 'environment';
  let tracker = new HandTracker();
  let search = new HandSearch();
  let crop: CanvasRenderingContext2D | null = null;
  let framing = '';
  let stream: MediaStream | undefined;
  let detector: HandLandmarker | undefined;
  let lastFrame = -1, lastTime = -Infinity, lastResult = -Infinity;

  function stop() {
    stream?.getTracks().forEach(track => {
      track.removeEventListener('ended', fallback);
      track.stop();
    });
    detector?.close();
    video.srcObject = null;
  }

  async function start() {
    if (signal.aborted) return;
    try {
      stream = await app.openMotionCamera(rear
        ? { width: 1920, height: 1080, frameRate: 30 }
        : { frameRate: 30 });
      if (signal.aborted) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      stream.getVideoTracks().forEach(track => track.addEventListener('ended', fallback));
      if (rear) void tuneRearCamera(stream.getVideoTracks()[0]);
      video.srcObject = stream;
      await video.play();
      if (signal.aborted) return;
      detector = await app.createHandLandmarker(rear ? 4 : 2);
      if (signal.aborted) detector.close();
    } catch {
      if (!signal.aborted) fallback();
    }
  }

  signal.addEventListener('abort', stop, { once: true });
  // Strict Mode can tear down the first effect immediately on mount.
  queueMicrotask(start);
  return (now: number, width: number, height: number, sticky = false) => {
    if (!detector || video.readyState < 2 || !video.videoWidth || !video.videoHeight) return;
    const zoom = Number(video.dataset.zoom) || 1;
    const view = [width, height, video.videoWidth, video.videoHeight, zoom].join('/');
    if (view !== framing) {
      const changed = Boolean(framing);
      framing = view;
      tracker = new HandTracker();
      search = new HandSearch();
      lastFrame = -1;
      // Lift every pen between two different coordinate systems.
      if (changed) return tracker.hands;
    }
    if (lastFrame === video.currentTime && now - lastResult > holdTime(sticky)) return;
    if (lastFrame !== video.currentTime && now - lastTime >= 32) {
      lastTime = now;
      lastFrame = video.currentTime;
      try {
        const aspect = width / height;
        const rect = cameraCrop(video.videoWidth, video.videoHeight, width, height, zoom);
        const area = search.window(aspect);
        rect.x += rect.width * area.x;
        rect.y += rect.height * area.y;
        rect.width *= area.width;
        rect.height *= area.height;
        let input: HTMLCanvasElement | HTMLVideoElement = video;
        if (rect.x > .5 || rect.y > .5) {
          crop ??= document.createElement('canvas').getContext('2d', { alpha: false });
          if (!crop) throw new Error('Camera canvas unavailable');
          input = crop.canvas;
          const scale = Math.min(1, 960 / Math.max(rect.width, rect.height));
          const w = Math.round(rect.width * scale), h = Math.round(rect.height * scale);
          if (input.width !== w || input.height !== h) {
            input.width = w;
            input.height = h;
          }
          crop.drawImage(video, rect.x, rect.y, rect.width, rect.height, 0, 0, w, h);
        }
        const result = detector.detectForVideo(input, now);
        // Stretch only needs positions. A hand turning sideways may have
        // clear fingertips even when its left/right label is uncertain.
        const confident = sticky ? result.landmarks : result.landmarks.filter((_, idx) => {
          const score = result.handedness?.[idx]?.[0]?.score;
          return score === undefined || score >= 0.65;
        });
        const points = area.width === 1 && area.height === 1 ? confident :
          confident.map(hand => hand.map(p => ({
            x: area.x + p.x * area.width, y: area.y + p.y * area.height
          })));
        lastResult = performance.now();
        tracker.sample(points, lastResult, aspect, rear, sticky);
        if (rear) search.update(tracker.hands, lastResult, aspect);
      } catch {
        fallback();
        return;
      }
    }
    return tracker.hands;
  };
}
