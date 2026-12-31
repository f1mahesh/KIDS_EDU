export function openBodyCamera(rear: boolean, players = 1, fullFrame = false) {
  return navigator.mediaDevices.getUserMedia({
    audio: false,
    video: {
      facingMode: rear ? { exact: 'environment' } : 'user',
      width: { ideal: fullFrame || players > 1 ? 960 : 640 },
      height: { ideal: fullFrame ? 720 : players > 1 ? 540 : 480 },
      ...(fullFrame ? { aspectRatio: { ideal: 4 / 3 } } : {}),
      frameRate: { ideal: fullFrame ? 24 : 30 }
    }
  })
}
