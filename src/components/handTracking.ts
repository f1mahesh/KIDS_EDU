import type { HandLandmarker } from '@mediapipe/tasks-vision';
import type { KidAppBridge } from '../types/kidapp';

type Point = { x: number; y: number };
const tips = [4, 8, 12, 16, 20];
export type Hand = { palm: Point; tips: Point[]; raised: boolean[]; seen: number; fist: boolean };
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

// The video is mirrored and uses object-fit: contain. Keep the full camera
// image visible so that stretching to either edge still works in portrait.
export function cameraFrame(width: number, height: number, video: HTMLVideoElement) {
  const scale = Math.min(width / video.videoWidth, height / video.videoHeight);
  const w = video.videoWidth * scale, h = video.videoHeight * scale;
  return { x: (width - w) / 2, y: (height - h) / 2, width: w, height: h };
}

export class HandTracker {
  hands: (Hand | undefined)[] = [undefined, undefined];

  sample(landmarks: Point[][], now: number) {
    // Ignore a few dropped frames, then let go of missing hands.
    this.hands = this.hands.map(hand => hand && now - hand.seen < 220 ? hand : undefined);
    const incoming = landmarks.filter(hand => hand.length >= 21).map(hand => {
      const mirror = (index: number) => ({ x: 1 - hand[index].x, y: hand[index].y });
      return { palm: mirror(9), tips: tips.map(mirror), raised: raisedFingers(hand), seen: now, fist: isFist(hand) };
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

export function trackHands(
  app: Pick<KidAppBridge, 'openMotionCamera' | 'createHandLandmarker'>,
  video: HTMLVideoElement, signal: AbortSignal, fallback: () => void
) {
  const tracker = new HandTracker();
  let stream: MediaStream | undefined;
  let detector: HandLandmarker | undefined;
  let lastFrame = -1, lastTime = -Infinity;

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
      stream = await app.openMotionCamera({ frameRate: 30 });
      if (signal.aborted) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      stream.getVideoTracks().forEach(track => track.addEventListener('ended', fallback));
      video.srcObject = stream;
      await video.play();
      if (signal.aborted) return;
      detector = await app.createHandLandmarker(2);
      if (signal.aborted) detector.close();
    } catch {
      if (!signal.aborted) fallback();
    }
  }

  signal.addEventListener('abort', stop, { once: true });
  // Strict Mode can tear down the first effect immediately on mount.
  queueMicrotask(start);
  return (now: number) => {
    if (!detector || video.readyState < 2) return;
    if (lastFrame === video.currentTime && now - lastTime > 220) return;
    if (lastFrame !== video.currentTime && now - lastTime >= 32) {
      lastTime = now;
      lastFrame = video.currentTime;
      try {
        tracker.sample(detector.detectForVideo(video, now).landmarks, now);
      } catch {
        fallback();
        return;
      }
    }
    return tracker.hands;
  };
}
