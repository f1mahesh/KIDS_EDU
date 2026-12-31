import { chromium, expect } from '@playwright/test';
import { preview } from 'vite';
import { mockCamera } from '../src/body-ar/tracking/mockCamera.mjs';

const server = await preview({ preview: { host: '127.0.0.1', port: 5297 } });
const browser = await chromium.launch({
  executablePath: process.env.PLAYSPARK_CHROME || undefined,
  args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--enable-unsafe-swiftshader']
});
const errors = [];
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, permissions: ['microphone'] });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(`${server.resolvedUrls.local[0]}#playroom-rooftop`);
  await page.getByRole('button', { name: 'Play with buttons' }).click();
  for (const [button, title] of [['Bunny trail', 'Bunny Trail'], ['Jungle run', 'Jungle Butterfly Run']]) {
    await page.getByRole('button', { name: button, exact: true }).click();
    await expect(page.locator('#rr-heading')).toHaveText(title);
    await page.getByRole('button', { name: /Start run/ }).click();
    await expect(page.locator('.rr-game')).toHaveAttribute('data-phase', 'running', { timeout: 12000 });
    if (process.env.PLAYSPARK_CAPTURE) await page.screenshot({ path: `${process.env.PLAYSPARK_CAPTURE}/${button.replaceAll(' ', '-')}.png` });
    await page.keyboard.press('ArrowLeft');
    await expect(page.getByRole('button', { name: 'Left lane' })).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('ArrowUp');
    await page.getByRole('button', { name: 'Pause game' }).click();
    await page.getByRole('button', { name: /Resume/ }).click();
    await page.getByRole('button', { name: 'Pause game' }).click();
    await page.getByRole('button', { name: '← Back' }).click();
    await page.locator('[data-id="rooftop"]').click();
    await page.getByRole('button', { name: 'Play with buttons' }).click();
    await page.getByRole('button', { name: 'Jungle run' }).click();
  }
  await page.getByRole('button', { name: 'Enable clap bonus' }).click();
  await page.getByRole('button', { name: 'Confirm microphone' }).click();
  await expect(page.locator('[data-mic-status]')).toContainText('Microphone on', { timeout: 20000 });
  await page.waitForTimeout(2200);
  await expect(page.locator('[data-mic-status]')).toContainText('Microphone on');
  await page.getByRole('button', { name: /Start run/ }).click();
  await page.getByRole('button', { name: 'Pause game' }).click();
  await expect(page.getByRole('button', { name: 'Enable clap bonus' })).toBeVisible();
  await context.close();

  const camera = await browser.newPage({ viewport: { width: 1100, height: 760 } });
  camera.on('pageerror', error => errors.push(error.message));
  await camera.addInitScript(mockCamera, 1);
  await camera.goto(`${server.resolvedUrls.local[0]}#playroom-rooftop`);
  await camera.getByRole('button', { name: 'Use camera' }).click();
  await camera.getByRole('button', { name: 'Start camera' }).click();
  await camera.getByRole('button', { name: 'Bunny trail' }).click();
  await expect(camera.getByText('Camera ready')).toBeVisible({ timeout: 25000 });
  await expect(camera.getByLabel('Open palm hold progress')).toBeVisible({ timeout: 15000 });
  await expect(camera.getByRole('button', { name: /Start run/ })).toBeEnabled();
  await camera.getByRole('button', { name: /Start run/ }).click();
  await expect(camera.locator('.rr-game')).toHaveAttribute('data-ar', 'true', { timeout: 12000 });
  await expect(camera.locator('.rr-tracker')).toBeVisible();
  if (process.env.PLAYSPARK_CAPTURE) await camera.screenshot({ path: `${process.env.PLAYSPARK_CAPTURE}/camera.png` });
  await camera.getByRole('button', { name: 'Pause game' }).click();
  await expect(camera.locator('.rr-game')).toHaveAttribute('data-ar', 'false');
  await camera.close();
  expect(errors).toEqual([]);
  console.log('Runner themes, controls, audio model and camera overlay passed.');
} finally {
  await browser.close();
  await new Promise(resolve => server.httpServer.close(resolve));
}
