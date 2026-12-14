import type { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';

type Request = { visionUrl: string } | { frame: ImageBitmap; now: number };
type Vision = { FilesetResolver: typeof FilesetResolver; PoseLandmarker: typeof PoseLandmarker };
const scope = self as unknown as Pick<Worker, 'onmessage' | 'postMessage'>;
let pose: PoseLandmarker | undefined;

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
      scope.postMessage({ type: 'ready' });
      return;
    }
    const points = pose?.detectForVideo(data.frame, data.now).landmarks[0];
    scope.postMessage({ type: 'pose', points, now: data.now });
  } catch {
    scope.postMessage({ type: 'error' });
  } finally {
    if ('frame' in data) data.frame.close();
  }
};
