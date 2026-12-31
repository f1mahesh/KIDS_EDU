import type { FilesetResolver, HandLandmarker, PoseLandmarker } from '@mediapipe/tasks-vision';
import { playerHasOpenPalm } from './palm';

type Request = { visionUrl: string } | { frame: ImageBitmap; now: number; palm: boolean };
type Vision = { FilesetResolver: typeof FilesetResolver; PoseLandmarker: typeof PoseLandmarker; HandLandmarker: typeof HandLandmarker };
const scope = self as unknown as Pick<Worker, 'onmessage' | 'postMessage'>;
let pose: PoseLandmarker | undefined;
let hands: HandLandmarker | undefined;

scope.onmessage = async ({ data }: MessageEvent<Request>) => {
  try {
    if ('visionUrl' in data) {
      const vision: Vision = await import(/* @vite-ignore */ `${data.visionUrl}vision_bundle.mjs`);
      const wasm = await vision.FilesetResolver.forVisionTasks(`${data.visionUrl}wasm`);
      pose = await vision.PoseLandmarker.createFromOptions(wasm, {
        baseOptions: { modelAssetPath: `${data.visionUrl}pose_landmarker_lite.task`, delegate: 'CPU' },
        canvas: new OffscreenCanvas(1, 1),
        runningMode: 'VIDEO',
        numPoses: 1
      });
      try {
        hands = await vision.HandLandmarker.createFromOptions(wasm, {
          baseOptions: { modelAssetPath: `${data.visionUrl}hand_landmarker.task`, delegate: 'CPU' },
          canvas: new OffscreenCanvas(1, 1), runningMode: 'VIDEO', numHands: 2
        });
      } catch { /* Pose and button start remain available. */ }
      scope.postMessage({ type: 'ready', palmAvailable: !!hands });
      return;
    }
    const points = pose?.detectForVideo(data.frame, data.now).landmarks[0];
    let palm = false;
    if (data.palm && hands && points) {
      try {
        const result = hands.detectForVideo(data.frame, data.now);
        palm = playerHasOpenPalm(points, result.landmarks, result.worldLandmarks, data.frame.width / data.frame.height);
      } catch { /* A missed hand frame resets the hold. */ }
    }
    scope.postMessage({ type: 'pose', points, palm, now: data.now });
  } catch {
    scope.postMessage({ type: 'error' });
  } finally {
    if ('frame' in data) data.frame.close();
  }
};
