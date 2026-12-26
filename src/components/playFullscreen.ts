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
