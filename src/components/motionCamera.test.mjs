import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { isMobileDevice } from '../pwa/device.ts';

test('camera choice is available on phones and tablets, including desktop-mode iPads', () => {
  for (const device of [
    { userAgent: 'iPhone' },
    { userAgent: 'Android Mobile' },
    { userAgent: 'Android', maxTouchPoints: 5, userAgentData: { mobile: false } },
    { userAgent: 'Macintosh', platform: 'MacIntel', maxTouchPoints: 5 },
    { userAgent: '', userAgentData: { mobile: true } }
  ]) assert.equal(isMobileDevice(device), true);
});

test('desktop browsers, touch laptops and TVs keep the original camera setup', () => {
  for (const device of [
    { userAgent: 'Macintosh', platform: 'MacIntel', maxTouchPoints: 0 },
    { userAgent: 'Windows NT 10.0', maxTouchPoints: 10 },
    { userAgent: 'Android TV', maxTouchPoints: 0 }
  ]) assert.equal(isMobileDevice(device), false);
});

const motionSession = readFileSync(new URL('../../public/legacy/core/motion-session.js', import.meta.url), 'utf8');

function setup(getUserMedia) {
  const window = {};
  runInNewContext(motionSession, { window, navigator: { mediaDevices: { getUserMedia } } });
  return window.KidApp;
}

test('motion games default to front, then request the selected lens with each game’s video and audio settings', async () => {
  const app = setup(async options => structuredClone(options));
  const front = await app.openMotionCamera();
  assert.equal(front.video.facingMode, 'user');
  assert.equal(front.audio, false);
  app.motionCameraFacing = 'environment';
  const back = await app.openMotionCamera({ width: 320, height: 240, frameRate: 30 });
  assert.deepEqual(back.video, {
    facingMode: { exact: 'environment' }, width: { ideal: 320 }, height: { ideal: 240 }, frameRate: { ideal: 30 }
  });
  const clap = await app.openMotionCamera({ audio: true });
  assert.equal(clap.audio, true);
  assert.deepEqual(clap.video.facingMode, back.video.facingMode);
  app.motionCameraFacing = 'user';
  assert.deepEqual(await app.openMotionCamera(), front);
});

test('leaving a game while the rear camera opens releases the late stream', async () => {
  let stopped = false;
  const app = setup(async () => ({ getTracks: () => [{ stop() { stopped = true; } }] }));
  app.motionCameraFacing = 'environment';
  const game = { motionCapture: {}, video: {} };
  const pending = app.captureMotionStream(game, game.motionCapture);
  app.stopMotionCamera(game);
  assert.equal(await pending, false);
  assert.equal(stopped, true);
  assert.equal(game.stream, null);
});
