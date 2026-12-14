import type { HandLandmarker } from '@mediapipe/tasks-vision';
import type { SpaceHost } from './register';

export type Steering = { turn: number; climb: number };
type Point = { x: number; y: number };

export function handSteering(hands: readonly (readonly Point[])[]): Steering & { point?: Point } {
  if (!hands.length) return { turn: 0, climb: 0 };
  const point = { x: 0, y: 0 };
  for (const hand of hands) {
    point.x += 1 - (hand[0].x + hand[9].x) / 2;
    point.y += (hand[0].y + hand[9].y) / 2;
  }
  point.x /= hands.length;
  point.y /= hands.length;
  const axis = (offset: number, deadZone: number, full: number) =>
    Math.abs(offset) <= deadZone ? 0 : Math.sign(offset) * Math.min(1, (Math.abs(offset) - deadZone) / (full - deadZone));
  return { point, turn: axis(point.x - .5, .12, .37), climb: axis(.5 - point.y, .13, .35) };
}

export function startHandFlight(
  host: SpaceHost, video: HTMLVideoElement, marker: HTMLElement,
  status: (text: string) => void, steer: (input: Steering) => void, signal: AbortSignal
) {
  let stream: MediaStream | undefined;
  let model: HandLandmarker | undefined;
  let frame = 0;
  let lastVideoTime = -1;
  let lastCheck = 0;
  let lastSeen = -Infinity;
  let closed = false;

  function close() {
    if (closed) return;
    closed = true;
    signal.removeEventListener('abort', close);
    cancelAnimationFrame(frame);
    stream?.getTracks().forEach(track => {
      track.removeEventListener('ended', fallback);
      track.stop();
    });
    model?.close();
    video.srcObject = null;
    marker.hidden = true;
    steer(handSteering([]));
  }

  function fallback() {
    if (closed) return;
    close();
    status('Camera unavailable. Drag the flight pad or use the arrow keys.');
  }

  function track(now: number) {
    if (closed || !model) return;
    frame = requestAnimationFrame(track);
    if (video.readyState < 2 || video.currentTime === lastVideoTime || now - lastCheck < 55) return;
    lastCheck = now;
    lastVideoTime = video.currentTime;
    try {
      const input = handSteering(model.detectForVideo(video, now).landmarks);
      if (!input.point) {
        if (now - lastSeen > 160) {
          steer(input);
          marker.hidden = true;
          status('Show your hands in the camera preview.');
        }
        return;
      }
      lastSeen = now;
      const { point } = input;
      marker.style.left = `${point.x * 100}%`;
      marker.style.top = `${point.y * 100}%`;
      marker.hidden = false;
      status('Move wide to steer. Center your hands to fly straight.');
      steer(input);
    } catch {
      fallback();
    }
  }

  async function open() {
    status('Waiting for the camera. You can fly with the pad or arrow keys.');
    try {
      const camera = await navigator.mediaDevices.getUserMedia({
        audio: false, video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }
      });
      if (closed) {
        camera.getTracks().forEach(track => track.stop());
        return;
      }
      stream = camera;
      stream.getVideoTracks().forEach(track => track.addEventListener('ended', fallback));
      video.srcObject = stream;
      await video.play();
      if (closed) return;
      const detector = await host.createHandLandmarker(2, true);
      if (closed) {
        detector.close();
        return;
      }
      model = detector;
      frame = requestAnimationFrame(track);
    } catch {
      fallback();
    }
  }

  signal.addEventListener('abort', close, { once: true });
  if (signal.aborted) close();
  else void open();
}
