import type { KidAppBridge } from '../types/kidapp';

export type SafariProfileStore = NonNullable<KidAppBridge['bridge']>['profileStore'];
export type SafariMedia = KidAppBridge['AudioEngine'];
export type SafariHost = {
  AudioEngine: SafariMedia;
  createHandLandmarker: (hands: number, cpuOnly?: boolean) => Promise<import('@mediapipe/tasks-vision').HandLandmarker>;
};

type LoadSafari = (mount: HTMLElement, camera: boolean, profile: SafariProfileStore, signal: AbortSignal) => Promise<void>;

export function registerJungleExplorer() {
  const browser = window as unknown as { KidApp?: SafariHost & { loadJungleExplorer?: LoadSafari } };
  const app = browser.KidApp ??= {} as NonNullable<typeof browser.KidApp>;
  app.loadJungleExplorer = async (mount, camera, profile, signal) => {
    let audio: AudioContext | undefined;
    try {
      if (navigator.userActivation?.isActive) {
        audio = new AudioContext();
        void audio.resume().catch(() => {});
      }
    } catch {
      // The game still supports audio elements and visual clues.
    }
    try {
      const { startSafari } = await import('./safari');
      if (!signal.aborted) {
        await startSafari(mount, camera, profile, app, signal, audio);
        audio = undefined;
      }
    } finally {
      if (audio?.state !== 'closed') void audio?.close().catch(() => {});
    }
  };
}
