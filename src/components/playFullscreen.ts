type FullscreenDocument = Document & {
  webkitFullscreenElement?: Element;
  webkitExitFullscreen?: () => void;
  webkitFullscreenEnabled?: boolean;
};

const page = document as FullscreenDocument;
export const fullscreenElement = () => page.fullscreenElement ?? page.webkitFullscreenElement;
export const canFullscreen = () => Boolean(page.fullscreenEnabled || page.webkitFullscreenEnabled);

export async function enterFullscreen(target: HTMLElement) {
  if (target.requestFullscreen) await target.requestFullscreen({ navigationUI: 'hide' });
  else (target as HTMLElement & { webkitRequestFullscreen?: () => void }).webkitRequestFullscreen?.();
}

export function exitFullscreen() {
  if (page.exitFullscreen) void page.exitFullscreen().catch(() => {});
  else page.webkitExitFullscreen?.();
}

// The standalone camera pages keep the same root while switching screens.
// Request during the click, before waiting for video, sensors or a React render.
let cameraRoot: HTMLElement | null = null;
export function startCameraFullscreen() {
  const root = document.getElementById('root');
  if (!root || fullscreenElement()) return;
  cameraRoot = root;
  void enterFullscreen(root).then(() => {
    // A denied camera or quick Back can beat the fullscreen transition.
    if (cameraRoot !== root && fullscreenElement() === root) exitFullscreen();
  }).catch(() => {
    // The camera view still fills the browser viewport.
  });
}

export function endCameraFullscreen() {
  if (cameraRoot && fullscreenElement() === cameraRoot) exitFullscreen();
  cameraRoot = null;
}
