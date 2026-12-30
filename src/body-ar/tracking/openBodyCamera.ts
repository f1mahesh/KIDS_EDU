export function openBodyCamera(rear: boolean, players = 1) {
  return navigator.mediaDevices.getUserMedia({
    audio: false,
    video: {
      facingMode: rear ? { exact: 'environment' } : 'user',
      width: { ideal: players > 1 ? 960 : 640 },
      height: { ideal: players > 1 ? 540 : 480 },
      frameRate: { ideal: 30 }
    }
  })
}
