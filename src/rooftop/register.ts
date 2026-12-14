import './rooftop.css';

export type RooftopSounds = {
  pop(): void;
  correct(): void;
  wrong(): void;
  fanfare(): void;
};

type RooftopHost = {
  AudioEngine?: RooftopSounds;
  loadRooftopRescue?: (mount: HTMLElement, camera: boolean, signal: AbortSignal) => Promise<void>;
};

export function registerRooftopRescue() {
  const browser = window as Window & { KidApp?: RooftopHost };
  const app = browser.KidApp ??= {};
  app.loadRooftopRescue = async (mount, camera, signal) => {
    const { startRooftopRescue } = await import('./game');
    if (!signal.aborted) startRooftopRescue(mount, camera, signal, app.AudioEngine);
  };
}
