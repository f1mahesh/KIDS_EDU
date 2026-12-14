import type { HandLandmarker } from '@mediapipe/tasks-vision';
import './space.css';

export type SpaceHost = {
  createHandLandmarker(hands: number, cpuOnly?: boolean): Promise<HandLandmarker>;
};

export function registerSpaceExplorer() {
  type LoadSpace = (mount: HTMLElement, camera: boolean, signal: AbortSignal) => Promise<void>;
  const browser = window as unknown as { KidApp?: SpaceHost & { loadSpaceExplorer?: LoadSpace } };
  const app = browser.KidApp ??= {} as NonNullable<typeof browser.KidApp>;
  app.loadSpaceExplorer = async (mount, camera, signal) => {
    const { startSpaceExplorer } = await import('./explorer');
    if (!signal.aborted) startSpaceExplorer(mount, camera, app, signal);
  };
}
