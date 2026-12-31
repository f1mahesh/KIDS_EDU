import { chromium, expect } from '@playwright/test'
import { createServer } from 'vite'
import { mockCamera } from '../src/body-ar/tracking/mockCamera.mjs'

const server = await createServer({ server: { host: '127.0.0.1', port: 5298, strictPort: true } })
await server.listen()
const browser = await chromium.launch({ executablePath: process.env.PLAYSPARK_CHROME || undefined })
const errors = []
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  page.on('pageerror', error => errors.push(error.message))
  await page.addInitScript(mockCamera, 1)
  await page.goto('http://127.0.0.1:5298/#playroom-step-piano')
  await expect(page.getByRole('dialog', { name: 'Step Piano' })).toBeVisible({ timeout: 20000 })
  await page.getByRole('button', { name: 'Use keys or touch' }).click()
  await expect(page.getByText('Play C', { exact: true })).toBeVisible()
  await page.getByLabel('Key set').selectOption({ label: 'D major' })
  await expect(page.getByText('Play D', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: /F♯ piano key/ })).toBeVisible()
  await page.getByLabel('Key set').selectOption({ label: 'F major' })
  await expect(page.getByRole('button', { name: /B♭ piano key/ })).toBeVisible()
  await page.getByLabel('Key set').selectOption({ label: 'C major' })
  if (process.env.PLAYSPARK_CAPTURE) await page.screenshot({ path: `${process.env.PLAYSPARK_CAPTURE}/step-piano.png` })
  await page.keyboard.press('5')
  await expect(page.getByText('Try the highlighted note.')).toBeVisible()
  await page.getByRole('button', { name: 'Hear pattern' }).click()
  await expect(page.getByRole('button', { name: 'Hear pattern' })).toBeEnabled({ timeout: 6000 })
  for (const key of ['1','2','3','2','1','3','4','5','4','3','1','3','2','4','5','3','1']) await page.keyboard.press(key)
  await expect(page.getByRole('dialog', { name: 'Concert complete' })).toBeVisible()
  await page.getByRole('button', { name: 'Play again' }).click()
  await page.getByRole('button', { name: 'Pause', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Paused' })).toBeVisible()
  await page.getByRole('dialog', { name: 'Paused' }).getByRole('button', { name: 'Resume' }).click()
  await page.getByRole('button', { name: 'Use camera' }).click()
  await page.getByRole('button', { name: 'Use rear camera' }).click()
  await page.getByRole('button', { name: 'Start camera' }).click()
  await expect.poll(() => page.evaluate(() => window.bodyCameraFacing)).toEqual({exact:'environment'})
  await expect.poll(() => page.locator('.sp-video video').evaluate(video => video.readyState), { timeout: 15000 }).toBeGreaterThanOrEqual(2)
  for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }, { width: 844, height: 390 }]) {
    await page.setViewportSize(viewport)
    const fits = await page.locator('.sp-game').evaluate(el => ({
      height: el.getBoundingClientRect().height, scroll: el.scrollHeight,
      camera: el.querySelector('.sp-video').getBoundingClientRect().bottom,
      bottom: el.getBoundingClientRect().bottom
    }))
    expect(fits.scroll).toBeLessThanOrEqual(fits.height + 1)
    expect(fits.camera).toBeLessThanOrEqual(fits.bottom)
  }
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.getByRole('button', { name: 'Pause', exact: true }).click()
  await expect.poll(() => page.evaluate(() => window.bodyStreams.every(s => !s.active))).toBe(true)
  await page.getByRole('dialog', { name: 'Paused' }).getByRole('button', { name: 'Resume' }).click()
  await page.getByRole('button', { name: 'Use keys' }).click()
  await page.getByRole('button', { name: 'All activities' }).click()
  await expect(page.locator('[data-id="step-piano"]')).toBeVisible()
  await page.getByRole('button', { name: 'Favorite Step Piano' }).click()
  await expect(page.getByRole('region', { name: 'Move & Play' }).getByRole('button', { name: 'Favorite Step Piano' })).toHaveAttribute('aria-pressed', 'true')
  await page.locator('#playroom-favorites [data-id="step-piano"]').click()
  await page.getByRole('button', { name: 'Free play' }).click()
  await page.getByRole('button', { name: 'Use keys or touch' }).click()
  await page.getByRole('button', { name: /E piano key/ }).click()
  await expect(page.getByText('1 notes played')).toBeVisible()
  expect(errors).toEqual([])
  console.log('Step Piano browser flow passed.')
} finally {
  await browser.close()
  await server.close()
}
