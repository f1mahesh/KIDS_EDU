// Run after npm run build. All camera frames are synthetic.
import { chromium, expect } from '@playwright/test';
import { PNG } from 'pngjs';
import { preview } from 'vite';
import { join } from 'node:path';
import { mkdir } from 'node:fs/promises';
import { mockCamera } from '../src/body-ar/tracking/mockCamera.mjs';

const server = await preview({ preview: { host: '127.0.0.1', port: 5298 } });
const url = new URL('clone-studio.html', server.resolvedUrls.local[0]);
const screenshots = process.env.CLONE_STUDIO_SCREENSHOTS;
let browser;

async function capture(page, name) {
  if (!screenshots) return;
  await mkdir(screenshots, { recursive: true });
  await page.screenshot({ path: join(screenshots, `${name}.png`), fullPage: true });
}

const button = (page, name) => page.getByRole('button', { name, exact: true });
const canvas = (page) => page.getByRole('img', { name: 'Clone stage preview' });
const corner = (page) => canvas(page).evaluate((el) => [...el.getContext('2d').getImageData(0, 0, 1, 1).data]);
const phase = (page) => page.locator('.cs-camera-state');
const expectLive = (page) => expect(phase(page)).toHaveText('Live', { timeout: 35000 });

async function confirmCamera(page) {
  const setup = page.getByRole('dialog', { name: 'Clone Studio' });
  await button(setup, 'Use camera').click();
  await button(setup, 'Start camera').click();
}

async function liveDesktop() {
  const page = await browser.newPage({ viewport: { width: 1360, height: 850 }, acceptDownloads: true });
  page.setDefaultTimeout(12000);
  const requests = [];
  const errors = [];
  page.on('request', (request) => {
    requests.push([new URL(request.url()).origin, request.method()]);
  });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(mockCamera, 1);
  await page.goto(url.href);
  await page.evaluate(() => document.fonts.ready);
  await capture(page, 'desktop');
  await expect(page.getByText('Camera stays on your device')).toBeVisible();
  await expect(button(page, 'Take photo')).toBeDisabled();
  await expect(page.getByLabel('Clone count')).toHaveText('3');
  for (let i = 3; i < 12; i++) await button(page, 'More clones').click();
  await expect(button(page, 'More clones')).toBeDisabled();
  for (let i = 12; i > 1; i--) await button(page, 'Fewer clones').click();
  await expect(button(page, 'Fewer clones')).toBeDisabled();
  await button(page, 'More clones').click();
  await button(page, 'More clones').click();
  await expect(button(page, 'None')).toHaveAttribute('aria-pressed', 'true');
  await button(page, 'Start camera').click();
  await confirmCamera(page);
  await expectLive(page);
  await expect.poll(() => corner(page)).toEqual([236, 230, 222, 255]);
  // The provided tee is blue. Pixels from the lead and its two copies fill all three thirds.
  await expect.poll(() => canvas(page).evaluate((el) => {
    const { width, height } = el;
    const pixels = el.getContext('2d').getImageData(0, 0, width, height).data;
    const thirds = [0, 0, 0];
    for (let x = 0; x < width; x += 3) {
      for (let y = 0; y < height; y += 3) {
        const i = (y * width + x) * 4;
        if (pixels[i] === 23 && pixels[i + 1] === 63 && pixels[i + 2] === 100) thirds[Math.floor(3 * x / width)]++;
      }
    }
    return Math.min(...thirds);
  })).toBeGreaterThan(10);
  await capture(page, 'live');
  console.log('None rendered the live room with two copies.');

  await button(page, 'Mirror').evaluate((control) => control.click());
  await expect(button(page, 'Mirror')).toHaveAttribute('aria-pressed', 'true');
  await button(page, 'Pyramid').evaluate((control) => control.click());
  await expect(button(page, 'Pyramid')).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('switch', { name: 'Echo clones' }).evaluate((control) => control.click());
  await page.getByRole('slider').press('End');
  await expect(page.getByText('20 frames')).toBeVisible();
  console.log('Formation and echo controls passed.');

  const photo = new PNG({ width: 2, height: 2 });
  photo.data.fill(Buffer.from([14, 110, 81, 255]));
  await page.getByLabel('Add a backdrop photo').setInputFiles({
    name: 'backdrop.png', mimeType: 'image/png', buffer: PNG.sync.write(photo),
  });
  await expect(button(page, 'My photo')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => corner(page)).toEqual([14, 110, 81, 255]);
  const normalWidth = (await canvas(page).boundingBox()).width;
  await canvas(page).evaluate((el) => { window.originalStageCanvas = el; });
  await button(page, 'Fullscreen stage').click();
  await expect(page.locator('.cs-stage')).toHaveAttribute('data-expanded', 'true');
  await expect.poll(() => page.evaluate(() => document.fullscreenElement === document.querySelector('.cs-stage'))).toBe(true);
  await expect.poll(async () => (await canvas(page).boundingBox()).width).toBeGreaterThan(normalWidth);
  await expect.poll(() => corner(page)).toEqual([14, 110, 81, 255]);
  expect(await canvas(page).evaluate((el) => el === window.originalStageCanvas)).toBe(true);
  expect(await page.evaluate(() => window.bodyStreams.length)).toBe(1);
  await button(page, 'Exit fullscreen').click();
  await expect(page.locator('.cs-stage')).toHaveAttribute('data-expanded', 'false');
  await expect(button(page, 'My photo')).toHaveAttribute('aria-pressed', 'true');
  await expect(button(page, 'Pyramid')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('switch', { name: 'Echo clones' })).toBeChecked();
  console.log('Fullscreen retained the composited stage, camera stream, and settings.');
  const download = page.waitForEvent('download', { timeout: 12000 });
  await button(page, 'Take photo').click();
  expect((await download).suggestedFilename()).toMatch(/^clone-studio-\d+\.png$/);
  console.log('Room, photo background, and local download passed.');

  await page.getByRole('switch', { name: 'Magic hands-up' }).check();
  await expect(page.getByText('Lift both hands above your shoulders.')).toBeVisible({ timeout: 35000 });
  await page.evaluate(() => { window.bodyMove = 'up'; });
  await expect(page.getByText('Magic! Lower your hands to play again.')).toBeVisible({ timeout: 15000 });
  await page.getByRole('switch', { name: 'Magic hands-up' }).uncheck();
  console.log('Hands-up pose triggered the reward.');

  await button(page, 'Flip camera').click();
  await expectLive(page);
  expect(await page.evaluate(() => window.bodyCameraFacing)).toEqual({ exact: 'environment' });
  expect(await page.evaluate(() => window.bodyStreams[0].getTracks()[0].readyState)).toBe('ended');
  await button(page, 'Stop camera').click();
  await expect(phase(page)).toHaveText('Camera off');
  expect(await page.evaluate(() => window.bodyStreams.every((stream) => !stream.active))).toBe(true);
  expect(requests.filter(([origin, method]) => origin !== url.origin || method !== 'GET')).toEqual([]);
  expect(errors).toEqual([]);
  await page.close();
}

async function mobilePermissionAndShare() {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2,
    hasTouch: true, isMobile: true, reducedMotion: 'reduce', userAgent: 'Clone Studio browser check (iPhone; Mobile)' });
  page.setDefaultTimeout(12000);
  await page.addInitScript(mockCamera, 1);
  await page.addInitScript(() => {
    // Install on first use so this wraps the synthetic camera regardless of init script order.
    window.addEventListener('DOMContentLoaded', () => {
      const open = navigator.mediaDevices.getUserMedia;
      let denied = true;
      navigator.mediaDevices.getUserMedia = async (options) => {
        if (denied) { denied = false; throw new DOMException('Denied', 'NotAllowedError'); }
        return open(options);
      };
    });
    navigator.canShare = ({ files }) => files[0]?.type === 'image/png';
    navigator.share = async ({ files }) => { window.sharedPhoto = files[0].name; };
    HTMLElement.prototype.requestFullscreen = undefined;
  });
  await page.goto(url.href);
  await page.evaluate(() => document.fonts.ready);
  await capture(page, 'mobile');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await page.setViewportSize({ width: 844, height: 390 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(844);
  const start = await button(page, 'Start camera').boundingBox();
  expect(start.y + start.height).toBeLessThanOrEqual(390);
  await page.setViewportSize({ width: 390, height: 844 });
  await button(page, 'Start camera').focus();
  await page.keyboard.press('Enter');
  await confirmCamera(page);
  await expect(page.getByText(/Camera access is blocked/)).toBeVisible();
  await button(page, 'Start camera').click();
  await confirmCamera(page);
  await expectLive(page);
  await button(page, 'Fullscreen stage').click();
  await expect(page.locator('.cs-stage')).toHaveAttribute('data-expanded', 'true');
  await expect.poll(() => corner(page)).toEqual([236, 230, 222, 255]);
  expect(await page.evaluate(() => document.fullscreenElement)).toBe(null);
  await page.keyboard.press('Escape');
  await expect(page.locator('.cs-stage')).toHaveAttribute('data-expanded', 'false');
  await button(page, 'Take photo').click();
  await expect(page.getByRole('dialog', { name: 'Your clone photo' })).toBeVisible();
  await button(page, 'Share photo').click();
  expect(await page.evaluate(() => window.sharedPhoto)).toMatch(/^clone-studio-\d+\.png$/);
  await page.dispatchEvent('body', 'pagehide', { bubbles: true });
  expect(await page.evaluate(() => window.bodyStreams.every((stream) => !stream.active))).toBe(true);
  await page.close();
}

async function graphicsRecovery() {
  const page = await browser.newPage({ viewport: { width: 880, height: 700 } });
  await page.addInitScript(mockCamera, 1);
  await page.addInitScript(() => {
    window.studioContexts = new Set();
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, options) {
      const context = getContext.call(this, type, options);
      if (type === 'webgl2' && context) window.studioContexts.add(context);
      return context;
    };
  });
  await page.goto(url.href);
  await button(page, 'Studio').click();
  await button(page, 'Start camera').click();
  await confirmCamera(page);
  await expectLive(page);
  expect(await page.evaluate(() => {
    const context = Array.from(window.studioContexts).at(-1);
    const extension = context?.getExtension('WEBGL_lose_context');
    extension?.loseContext();
    return Boolean(extension);
  })).toBe(true);
  await expect(page.getByText(/Switching to CPU mode/)).toBeVisible();
  await expectLive(page);
  expect(await page.evaluate(() => window.bodyStreams.length)).toBe(1);
  await button(page, 'Stop camera').click();
  await page.close();
  console.log('WebGL context loss recovered on the CPU.');
}

async function playroomLink() {
  const page = await browser.newPage();
  await page.goto(new URL('./#playroom-move-and-play', url).href);
  const grid = page.locator('.ps-body-ar .ps-grid');
  const tile = grid.getByRole('link', { name: /Clone Studio/ });
  await expect(tile).toBeVisible();
  await button(page, 'Discover').click();
  await expect(tile).toHaveCount(0);
  await button(page, 'Transform').click();
  await tile.scrollIntoViewIfNeeded();
  await expect.poll(() => tile.locator('img').evaluate((img) => img.naturalWidth)).toBe(640);
  await tile.click();
  await expect(page).toHaveURL(url.href + '#play');
  await button(page.getByRole('dialog', {name:'Clone Studio'}), 'Explore studio').click();
  await expect(page.getByRole('heading', { name: 'Clone Studio' })).toBeVisible();
  await page.close();
}

try {
  browser = await chromium.launch({ channel: 'chromium', executablePath: process.env.PLAYSPARK_CHROME || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  await liveDesktop();
  await mobilePermissionAndShare();
  await graphicsRecovery();
  await playroomLink();
  console.log('Clone Studio desktop and mobile checks passed.');
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await browser?.close();
  await new Promise((resolve, reject) => server.httpServer.close((error) => error ? reject(error) : resolve()));
}
