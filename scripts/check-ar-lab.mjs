import {chromium, devices, expect} from '@playwright/test'
import {PNG} from 'pngjs'
import {mkdir, readFile, writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {solar} from '../src/ar-lab/config/quests.ts'

// Run against a dev or preview server. Keeps all browser state in temporary contexts.
const url = process.env.LAB_URL || 'http://127.0.0.1:5189/ar-lab.html'
const manifest = JSON.parse(await readFile('artifacts/ar-lab/evidence.json','utf8'))
const folder = 'artifacts/ar-lab/'+manifest.runId
await mkdir(folder,{recursive:true})
const browser = await chromium.launch({channel:'chromium'})
const errors = []
const metrics = {wrong:0, preview:0, full:0, errors}
async function launch(options={}) {
  const page = await browser.newPage(options)
  page.setDefaultTimeout(6500)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error') errors.push(m.text())})
  page.on('response',response=>{if(response.status()>=400) errors.push(response.url())})
  await page.addInitScript(() => {
    window.lines = []
    if (window.speechSynthesis) window.speechSynthesis.speak = line => window.lines.push(line.text)
    window.chimes = 0
    const create = AudioContext.prototype.createOscillator
    AudioContext.prototype.createOscillator = function() { window.chimes++; return create.call(this) }
  })
  await page.goto(url)
  await page.waitForSelector('[data-friend=earth]')
  return page
}
const find = (page,id) => page.locator('[data-friend="'+id+'"]')
async function gate(page) {
  const sum = page.locator('.equation')
  await expect(sum).toBeVisible()
  await expect(page.locator('[name=license]')).toHaveCount(0)
  await expect(page.locator('body')).not.toContainText('$9.99')
  const [a,b] = (await sum.innerText()).match(/\d+/g).map(Number)
  await sum.locator('input').fill('0')
  await sum.locator('input').press('Enter')
  await expect(page.locator('[role=alert]')).toBeVisible()
  await sum.locator('input').fill(String(a+b))
  await sum.locator('input').press('Enter')
}
async function capture(page,name) {
  await page.screenshot({path:join(folder,name+'.png'),scale:'css'})
}
async function preview(page, mobile) {
  await page.getByRole('button',{name:'3D Table Mode'}).click()
  await capture(page,mobile?'phone':'start')
  await page.locator('.launch').click()
  await expect(page.locator('h1')).toHaveText(solar.preview.prompt)
  await expect.poll(()=>page.evaluate(()=>window.lines.at(-1))).toBe(solar.preview.prompt)
  await page.locator('.small').click()
  if (mobile) await find(page,'earth').tap()
  else {
    const box = await find(page,'earth').boundingBox()
    await page.mouse.click(box.x+box.width/2,box.y-110)
  }
  await expect(page.locator('h1')).toContainText('That’s Earth')
  metrics.wrong++
  await capture(page,mobile?'wrong-phone':'wrong')
  await page.locator('.small').click()
  await expect(page.locator('h1')).toHaveText(solar.preview.prompt)
  await page.getByLabel('Mute',{exact:true}).click()
  const lines = await page.evaluate(()=>window.lines.length)
  if (mobile) await find(page,'mars').tap()
  else {
    const box = await find(page,'mars').boundingBox()
    await page.mouse.click(box.x+box.width/2,box.y-110)
  }
  await expect(page.locator('h1')).toContainText('Great job')
  expect(await page.evaluate(()=>window.lines.length)).toBe(lines)
  expect(await page.evaluate(()=>window.chimes)).toBe(0)
  await expect(page.getByText('You found Mars!')).toBeVisible()
  await page.getByText('Play again').click()
  await page.getByLabel('Unmute',{exact:true}).click()
  await find(page,'mars').focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('h1')).toContainText('Rust')
  expect(await page.evaluate(()=>window.chimes)).toBe(3)
  metrics.preview+=2
  await page.getByText('Finish',{exact:true}).click()
  await page.getByText('Parents · Unlock more').click()
  await gate(page)
  await expect(page.locator('dialog')).toContainText('$9.99')
  await page.locator('[name=license]').fill('not a license')
  await page.getByText('Activate on this device').click()
  await expect(page.locator('[role=alert]')).toBeVisible()
}
async function paid(page) {
  await page.locator('[name=license]').fill('PSAR-12345-ABCDE-67890-FGHIJ')
  await page.getByText('Activate on this device').click()
  await page.locator('[name=child]').fill('Zoe')
  await page.getByText('Ages 7+').click()
  await page.getByText('Save and play').click()
  await page.getByText('Explorer Mode').click()
  await expect(page.locator('h1')).toContainText('Hi, Zoe!')
  await expect.poll(()=>page.evaluate(()=>window.lines.at(-1))).toContain('Hi, Zoe!')
  for (const [key,{targets}] of Object.entries(solar.missions)) {
    for(const [index,id] of targets.entries()){
      if (key==='explorer' && index===1) {
        await page.reload()
        await page.getByText('3D Table Mode').click()
        await page.locator('.launch').click()
        await page.getByText('Explorer Mode').click()
        await expect(page.locator('.score')).toContainText('1 / 9')
      }
      await find(page,id).click()
      await expect(page.locator('h1')).toContainText('Great job, Zoe!')
      metrics.full++
      await page.locator('.actions .primary').click()
    }
    if (key!=='order') await page.locator('dialog .primary').click()
  }
  await page.getByText('See certificate').click()
  await expect(page.locator('.certificate')).toContainText('Zoe')
  await expect(page.locator('.certificate')).toContainText('26 stars')
  await capture(page,'certificate')
  const pdf = await page.pdf({path:join(folder,'certificate.pdf'),preferCSSPageSize:true,printBackground:true})
  const pages = pdf.toString('latin1').match(/\/MediaBox[^\]]+\]/g)
  expect(pages).toHaveLength(1)
  expect(pages[0]).toMatch(/84[12].*59[45]/)
}
async function confirmCamera(page) {
  const setup = page.getByRole('dialog', {name: solar.title})
  await setup.getByRole('button', {name:'Use camera',exact:true}).click()
  await setup.getByRole('button', {name:'Start camera',exact:true}).click()
}
async function simulation(page,desktop=false) {
  await page.evaluate(desktop => {
    window.motionRequested = false
    // On laptops Chromium can deliver real IMU events even with phone emulation.
    // Use only the test's known pose for a deterministic calibration and swipe.
    window.addEventListener('deviceorientation', event => {
      if (event.isTrusted) event.stopImmediatePropagation()
    }, {capture:true})
    DeviceOrientationEvent.requestPermission = async () => {
      window.motionRequested = true
      return 'granted'
    }
    // Deliberately leave the gyro stationary so a swipe must reach Mars.
    const mock = document.createElement('canvas')
    mock.width=desktop ? 1280 : 400
    mock.height=desktop ? 800 : 700
    const ctx = mock.getContext('2d')
    Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async opts=>{
      window.facing = opts.video.facingMode
      const stream = mock.captureStream(15)
      ctx.fillStyle='#536778'
      ctx.fillRect(0,0,mock.width,mock.height)
      ctx.fillStyle='#965564'
      ctx.fillRect(0,0,mock.width/2,mock.height)
      const update = setInterval(() => {
        if (stream.active) ctx.fillRect(0,0,3,3)
        else clearInterval(update)
      },70)
      window.track = stream.getVideoTracks()[0]
      return stream
    }})
  },desktop)
  if (desktop) {
    await page.getByRole('button',{name:'AR Mode',exact:true}).click()
    await page.locator('.launch').click()
    await confirmCamera(page)
    await expect(page.locator('.lab')).toHaveClass(/webcam/)
    expect(await page.evaluate(()=>[window.motionRequested,window.facing])).toEqual([false,'user'])
    await expect(page.locator('.planet-label:visible')).toHaveCount(3)
    await expect(page.locator('.hint')).toContainText('Click or tap')
    await page.waitForTimeout(300)
    await capture(page,'webcam')
    const {data,width}=PNG.sync.read(await readFile(join(folder,'webcam.png')))
    const red = x => data[(width*220+x)*4]
    expect(red(25)).toBeLessThan(red(width-25))
    await page.mouse.click(100,210)
    await expect(page.locator('.hint')).toContainText('Try tapping')
    for (const id of ['earth','sun','mars']) {
      const label = await find(page,id).boundingBox()
      const x = label.x+label.width/2, y = label.y-94
      expect(await page.evaluate(([x,y])=>document.elementFromPoint(x,y)?.tagName,[x,y])).toBe('CANVAS')
      await page.mouse.click(x,y)
      await expect(page.locator('h1')).toContainText(id==='mars'?'Great job':'That’s '+solar.friends[id].name)
    }
    await page.getByText('Finish',{exact:true}).click()
    expect(await page.evaluate(()=>window.track.readyState)).toBe('ended')
    metrics.desktopMirrorAndClicks = true
    // Supply a fingertip on the camera's left, where the *mirrored* Mars is
    // on the screen's right. Keep rendering, dwell timing and picking real.
    await page.route('**/vision/vision_bundle.mjs', route => route.fulfill({
      contentType:'text/javascript',
      body:`
        export const FilesetResolver={forVisionTasks:async()=>({})}
        export const HandLandmarker={createFromOptions:async()=>({
          detectForVideo:()=>({landmarks:[{8:{x:0.21,y:0.48}}]}),
          close:()=>{window.detectorClosed=true}
        })}
      `
    }))
    await page.getByText('Play again').click()
    await page.getByText('Use hands').click()
    await expect(page.locator('.fingertip')).toBeVisible()
    await expect(page.locator('h1')).toContainText('Great job')
    await page.getByText('Finish',{exact:true}).click()
    await expect.poll(()=>page.evaluate(()=>window.detectorClosed)).toBe(true)
    metrics.simulatedFinger = true
    return
  }
  await page.locator('.launch').tap()
  await confirmCamera(page)
  await expect(page.locator('.lab')).toHaveClass(/camera/)
  expect(await page.evaluate(()=>[window.motionRequested,window.facing])).toEqual([true,{exact:'environment'}])
  await page.evaluate(() => window.dispatchEvent(new DeviceOrientationEvent('deviceorientation',{alpha:0,beta:90,gamma:0})))
  await expect(find(page,'earth')).toBeVisible()
  await expect(page.locator('video')).not.toHaveClass(/mirrored/)
  await page.getByLabel('Look right').tap()
  await expect(find(page,'mars')).toBeVisible()
  await page.getByLabel('Look left').tap()
  await expect(find(page,'earth')).toBeVisible()
  await page.mouse.move(304,310)
  await page.mouse.down()
  await page.mouse.move(136,310,{steps:7})
  await page.mouse.up()
  await expect(find(page,'mars')).toBeVisible()
  await capture(page,'camera-simulation')
  const target = await find(page,'mars').boundingBox()
  await page.touchscreen.tap(target.x+target.width/2,target.y-75)
  await expect(page.locator('h1')).toContainText('Great job')
  await page.getByText('Finish',{exact:true}).tap()
  expect(await page.evaluate(()=>window.track.readyState)).toBe('ended')
  await page.getByText('Play again').tap()
  await expect(page.locator('.lab')).toHaveClass(/camera/)
  await page.getByRole('button',{name:'3D Table Mode'}).tap()
  expect(await page.evaluate(()=>window.track.readyState)).toBe('ended')
  await expect(page.locator('.lab')).toHaveClass(/table/)
  metrics.cameraSimulation = true
}
try {
  const desktop = await launch({viewport:{width:1440,height:900}})
  await desktop.mouse.move(520,445)
  await desktop.mouse.down()
  await desktop.mouse.move(650,440,{steps:6})
  await desktop.mouse.up()
  await desktop.getByLabel('Reset view').click()
  await preview(desktop,false)
  await paid(desktop)
  await desktop.close()
  const phone = await launch({...devices['iPhone 13'],reducedMotion:'reduce',deviceScaleFactor:2})
  await phone.evaluate(() => {
    Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:()=>Promise.reject(new Error('Denied'))})
  })
  await phone.locator('.launch').tap()
  await confirmCamera(phone)
  await expect(phone.locator('.hint')).toContainText('Camera unavailable')
  await phone.getByLabel('End quest').tap()
  await preview(phone,true)
  await phone.close()
  const camera = await launch({...devices['iPhone 13']})
  await simulation(camera)
  await camera.close()
  const webcam = await launch({viewport:{width:1280,height:800},serviceWorkers:'block'})
  await simulation(webcam,true)
  await webcam.close()
  const clip = await launch({viewport:{width:960,height:640},recordVideo:{dir:folder,size:{width:960,height:640}}})
  await clip.getByText('3D Table Mode').click()
  await clip.locator('.launch').click()
  await clip.waitForTimeout(300)
  await find(clip,'mars').click()
  await clip.waitForTimeout(1350)
  await clip.getByText('Finish',{exact:true}).click()
  await clip.waitForTimeout(400)
  const video = clip.video()
  await clip.close()
  await video.saveAs(join(folder,'success.webm'))
  await video.delete()
  if (process.env.LAB_PRODUCTION) {
    const offline = await launch()
    expect(await offline.evaluate(()=>window.__THREE_GAME_TEST_HOOKS__)).toBeUndefined()
    await offline.evaluate(()=>navigator.serviceWorker.ready.then(()=>true))
    await offline.waitForLoadState('networkidle')
    await offline.context().setOffline(true)
    await offline.reload()
    await offline.locator('.launch').click()
    await expect(offline.locator('h1')).toHaveText(solar.preview.prompt)
    await offline.close()
    metrics.offlineReload = true
  }
  expect(errors).toEqual([])
} finally {
  console.log(metrics)
  await writeFile(join(folder,'checks.json'),JSON.stringify(metrics,null,2))
  await browser.close()
}
