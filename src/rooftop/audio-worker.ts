import { AudioClassifier, FilesetResolver } from '@mediapipe/tasks-audio';

type Request = { base: string } | { samples: Float32Array };
const scope = self as unknown as Pick<Worker, 'onmessage' | 'postMessage'>;
let classifier: AudioClassifier | undefined;

scope.onmessage = async ({ data }: MessageEvent<Request>) => {
  try {
    if ('base' in data) {
      const files = await FilesetResolver.forAudioTasks(`${data.base}rooftop/audio-wasm`);
      classifier = await AudioClassifier.createFromOptions(files, {
        baseOptions: { modelAssetPath: `${data.base}vision/yamnet.tflite` },
        maxResults: 8, scoreThreshold: .2
      });
      scope.postMessage({ type: 'ready' });
    } else {
      const results = classifier?.classify(data.samples, 16000) ?? [];
      const clap = results.some(result => result.classifications.some(head => head.categories.some(category =>
        /^(Clapping|Applause)$/i.test(category.categoryName) && category.score >= .42)));
      scope.postMessage({ type: 'result', clap });
    }
  } catch {
    scope.postMessage({ type: 'error' });
  }
};
