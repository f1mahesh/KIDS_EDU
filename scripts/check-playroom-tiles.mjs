// Run after npm run build. Camera requests are captured and denied by the browser fixture.
import { chromium, expect } from '@playwright/test'
import { preview } from 'vite'
import { getMotionGuide } from '../src/components/motionGuides.ts'

const server = await preview({ preview: { host: '127.0.0.1', port: 5304 } })
let browser
try {
  browser = await chromium.launch({ executablePath: process.env.PLAYSPARK_CHROME || undefined })
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.addInitScript(() => {
    window.cameraRequests = []
    navigator.mediaDevices.getUserMedia = async ({video}) => {
      window.cameraRequests.push(video.facingMode)
      throw new DOMException('Test camera unavailable', 'NotAllowedError')
    }
  })
  const url = server.resolvedUrls.local[0]
  await page.goto(url)
  await page.locator('.ba-card').first().waitFor()
  await page.getByRole('button', {name:'AI Activity Maker'}).click()
  const source = page.locator('section:not(#playroom-favorites) > :is(.ps-grid,.ps-covers), .ps-body-ar > .ps-grid')
  const tiles = source.locator('.ps-tile')
  const hearts = source.locator('.ps-tile-favorite')
  const total = await tiles.count()
  expect(total).toBeGreaterThan(40)
  await expect(hearts).toHaveCount(total)
  for (const heart of await hearts.all()) await heart.click()
  const saved = page.locator('#playroom-favorites')
  await expect(saved.locator('.ps-tile')).toHaveCount(total)
  await page.reload()
  await expect(saved.locator('.ps-tile')).toHaveCount(total)
  await expect(saved.locator('[aria-pressed="true"]')).toHaveCount(total)
  const btn = (scope,name) => scope.getByRole('button', {name,exact:true})
  const dialog = page.locator('dialog.ba-ui[open]')
  const catalog = await page.evaluate(() => Object.values(window.KidApp.ACTIVITY_BY_ID).map(a => a.id))
  const motion = catalog.filter(getMotionGuide)
  for (const id of motion) {
    const card = saved.locator('button[data-id="' + id + '"]')
    await card.click()
    await expect(btn(dialog,'Use rear camera')).toBeVisible()
    await btn(dialog,'Close').click()
  }
  for (const tile of await saved.locator('button.ba-card').all()) {
    await tile.click()
    await btn(dialog,'Use rear camera').click()
    await expect(btn(dialog,'Use front camera')).toBeVisible()
    await btn(dialog,'Close').click()
  }
  expect(await page.evaluate(() => window.cameraRequests)).toEqual([])
  for (const entry of ['clone-studio','ar-lab']) {
    await saved.locator('a[href*="' + entry + '.html"]').click()
    await btn(dialog,'Use rear camera').click()
    await btn(dialog,'Use camera').click()
    await btn(dialog,'Start camera').click()
    await expect.poll(() => page.evaluate(() => window.cameraRequests)).toEqual([{exact:'environment'}])
    await page.goto(url)
    await expect(saved.locator('.ps-tile')).toHaveCount(total)
  }
  await page.setViewportSize({width:1280,height:800})
  const legacy = saved.getByRole('button', {name:'Draw Letters',exact:true})
  await legacy.click()
  await btn(dialog,'Use rear camera').click()
  await btn(dialog,'Use camera').click()
  await btn(dialog,'Start camera').click()
  await expect(dialog.getByRole('alert')).toBeVisible()
  await dialog.getByLabel('Grown-up check. What is 4 + 5?').fill('9')
  await btn(dialog,'Start camera').click()
  await expect.poll(() => page.evaluate(() => window.cameraRequests)).toContainEqual({exact:'environment'})
  await page.goto(url)
  await btn(saved,'Favorite Dinosaur Mirror').click()
  await expect(saved.locator('[data-id="dino"]')).toHaveCount(0)
  await expect(btn(page,'Favorite Dinosaur Mirror')).toHaveAttribute('aria-pressed','false')
  expect(errors).toEqual([])
  console.log(`Verified ${total} favorite tiles, ${motion.length} motion launchers and front/rear camera controls.`)
} finally {
  await browser?.close()
  await server.close()
}
