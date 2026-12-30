// Run after npm run build. No user camera, profile, or network service is needed.
import {chromium,expect} from '@playwright/test'
import {preview} from 'vite'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {PNG} from 'pngjs'
import {activities,defaultSettings,roundActivities} from '../src/body-ar/activities.ts'
import {Round} from '../src/body-ar/game.ts'
import {mockCamera} from '../src/body-ar/tracking/mockCamera.mjs'

const manifest=JSON.parse(await readFile('artifacts/body-ar/evidence.json','utf8'))
const {runId,captures}=manifest
const output='artifacts/body-ar/'+runId
await mkdir(output,{recursive:true})
const server=await preview({preview:{port:5296,host:'127.0.0.1'}})
const url=server.resolvedUrls.local[0]+'#playroom-move-and-play'
const browser=await chromium.launch({channel:'chromium'})
const errors=[],results={runId,rounds:[],captures:[],errors}
const desktop={width:1360,height:850},mobile={width:390,height:844}
const byName=(page,name)=>page.getByRole('button',{name,exact:true})
const activity=(page,id)=>page.locator('[data-id="'+id+'"]')
async function pageFor(viewport,people){
  const page=await browser.newPage({viewport,hasTouch:true,reducedMotion:people===0?'reduce':'no-preference'})
  page.setDefaultTimeout(10000)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{
    if(m.type()==='error'&&!m.text().includes('INFO: Created TensorFlow Lite XNNPACK'))errors.push(m.text())
  })
  page.on('response',r=>{if(r.status()>=400)errors.push(r.url()+' '+r.status())})
  if(people)await page.addInitScript(mockCamera,people)
  else await page.addInitScript(()=>{
    navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('Denied','NotAllowedError')}
  })
  await page.addInitScript(()=>{
    window.spoken=[]
    if(window.speechSynthesis)window.speechSynthesis.speak=t=>window.spoken.push(t.text)
  })
  await page.goto(url)
  await page.locator('.ba-card').first().waitFor()
  await page.evaluate(()=>document.fonts.ready)
  return page
}
async function capture(page,state) {
  const declared=captures.find(c=>c.state===state)
  const path=declared?.report.replace('.json','.png')||output+'/'+state+'.png'
  const image=PNG.sync.read(await page.screenshot({path,scale:'css'}))
  const colors=new Set()
  for(let i=0;i<image.data.length;i+=4*31)colors.add(image.data.readUInt32BE(i))
  expect(colors.size).toBeGreaterThan(100)
  const metrics=await page.evaluate(()=>({
    overflow:document.body.scrollWidth-window.innerWidth,
    height:document.body.scrollHeight,
    canvases:Array.from(document.querySelectorAll('canvas.ba-layer'),c=>[c.width,c.height]),
    game:document.querySelector('[data-game]')?.dataset.game,
    step:document.querySelector('[data-step]')?.dataset.step
  }))
  expect(metrics.overflow).toBeLessThanOrEqual(0)
  if(declared){
    results.captures.push(state)
    await writeFile(declared.report,JSON.stringify({...declared,runId,path,metrics,width:image.width,height:image.height,colors:colors.size,errors},null,2))
  }
}
async function testGames(){
  const page=await pageFor(desktop)
  await capture(page,'hub')
  await expect(page.locator('.ba-card')).toHaveCount(activities.length)
  await byName(page,'Challenge').click()
  const rooftop=activity(page,'rooftop')
  await expect(rooftop).toContainText('Rooftop Rescue')
  await rooftop.click()
  await byName(page,'Play with buttons').click()
  await page.getByRole('button',{name:/Start run/}).click()
  await page.keyboard.press('ArrowLeft')
  await expect(byName(page,'Left lane')).toHaveAttribute('aria-pressed','true')
  await byName(page,'Pause game').click()
  await page.locator('[data-rooftop-exit]').click()
  await expect(rooftop).toBeFocused()
  await expect(byName(page,'Challenge')).toHaveAttribute('aria-pressed','true')
  results.rounds.push('rooftop')
  await byName(page,'Discover').click()
  await expect(page.locator('.ba-card')).toHaveCount(4)
  await byName(page,'All').click()
  for(const a of roundActivities) {
    const settings=defaultSettings(a),game=new Round(settings)
    if(a.id==='robot')await page.setViewportSize(mobile)
    await activity(page,a.id).click()
    await byName(page,'Play with buttons').click()
    const main=page.locator('.ba-session')
    await expect(main).toHaveAttribute('data-game',a.id)
    const advance=async()=>{
      // A screenshot on a busy browser can outlast the success animation.
      // Accept automatic advance only when the exact next step is reached.
      const next=page.locator('.ba-next')
      try{await next.click({timeout:1600})}catch(error){
        if(error.name!=='TimeoutError')throw error
      }
      game.next()
      await expect(main).toHaveAttribute('data-step',String(game.index))
    }
    const press=m=>page.locator('[data-move='+m+']').click()
    if(a.id==='dino'||a.id==='robot'){
      await page.waitForFunction(()=>document.querySelectorAll('.ba-layer')[2].width>300)
      await capture(page,a.id)
      await byName(page,'Pause').click()
      await byName(page,'Crown').click()
      await byName(page,'Resume').click()
      await press('hug')
      await expect(page.locator('.ba-instruction')).toContainText('Try again')
      await page.waitForTimeout(300)
      await capture(page,a.id+'-hug')
      await main.getByRole('button',{name:'Read aloud',exact:true}).click()
      await expect.poll(()=>page.evaluate(()=>window.spoken.length)).toBeGreaterThan(0)
      await main.getByRole('button',{name:'Mute',exact:true}).click()
    }
    if(a.id==='wings'){
      await capture(page,'pattern')
      await press('hug')
      await expect(page.locator('.ba-instruction')).toContainText('first two')
      await byName(page,'Replay pattern').click()
      await expect(page.locator('[data-beat=blank]')).toBeVisible()
    }
    if(a.id==='lava'){
      await page.waitForFunction(()=>document.querySelectorAll('.ba-scene canvas').length>=5)
      await capture(page,'lava')
      await byName(page,'3').tap()
      await expect(page.locator('.ba-instruction')).toContainText('Count each star')
      await byName(page,'3').focus()
      await page.keyboard.press('ArrowLeft')
      await expect(byName(page,'2')).toBeFocused()
      await page.keyboard.press('Enter')
      await expect(page.locator('.ba-next')).toBeVisible()
      game.choose(game.answer)
      await page.waitForTimeout(520)
      await capture(page,'lava-moving')
      await page.waitForTimeout(830)
      await capture(page,'lava-landed')
      await advance()
      await page.setViewportSize(mobile)
      await capture(page,'lava-phone')
      await page.setViewportSize(desktop)
    }
    if(['copy','planets','skeleton','puppet','football','ballet'].includes(a.id)){
      await page.waitForTimeout(150)
      await capture(page,a.id)
    }
    if(a.id==='ballet'){
      await press('openArms')
      await expect(page.locator('.ba-instruction')).toContainText('Try again')
      await byName(page,'Styles').click()
      await byName(page,'Lilac').click()
      await byName(page,'Resume').click()
      const low=page.locator('[data-move=lowOval]')
      await low.focus()
      await page.keyboard.press('Enter')
      await expect(page.locator('.ba-instruction')).toContainText('You made a low oval')
      await capture(page,'ballet-lilac')
      await page.locator('.ba-next').click()
      game.chooseMove(0,'lowOval')
      game.next()
    }
    if(a.id==='letters'){
      await page.locator('[data-target]:not([data-target=C])').first().tap()
      await expect(page.locator('.ba-instruction')).toContainText('Find C')
      await capture(page,'retry')
    }
    while(!game.finished){
      await expect(main).toHaveAttribute('data-step',String(game.index))
      if(game.move) {
        for(let i=0;i<settings.players;i++){
          await press(game.move);game.chooseMove(i,game.move)
        }
      } else {
        const button=page.locator('[data-target="'+game.answer+'"]').first()
        await button.waitFor()
        if(a.id==='letters'){await button.focus();await page.keyboard.press('Enter')}
        else await button.click()
        game.choose(game.answer)
      }
      if(game.index===0 && (a.id==='dino'||a.id==='football')){
        await page.waitForTimeout(145);await capture(page,a.id+'-moving')
        await page.waitForTimeout(295);await capture(page,a.id+'-after')
      }
      if(a.id==='wings' && game.index===4){
        await page.waitForTimeout(780)
        await capture(page,'pattern-garden')
      }
      await advance()
    }
    await expect(page.getByRole('dialog')).toContainText(game.result)
    if(a.id==='letters')await capture(page,'finish')
    await byName(page,'Play again').click()
    await expect(main).toHaveAttribute('data-step','0')
    await byName(page,'All activities').click()
    results.rounds.push(a.id)
    console.log('Completed and replayed',a.id)
  }
  await page.close()
}
async function testDenied(){
  const page=await pageFor(mobile,0)
  await activity(page,'copy').tap()
  await byName(page,'Make your own routine').tap()
  await page.getByLabel('Move 1',{exact:true}).selectOption('hug')
  await byName(page,'Add a move').tap()
  await byName(page,'Use camera').tap()
  await byName(page,'Start camera').tap()
  await expect(page.getByRole('status')).toContainText('denied')
  await expect.poll(()=>page.evaluate(()=>!!document.fullscreenElement)).toBe(false)
  await expect(page.locator('.ba-instruction')).toContainText('Hands together')
  await page.locator('[data-move=hug]').tap()
  await page.locator('.ba-next').tap()
  await page.setViewportSize({width:844,height:390})
  await capture(page,'landscape')
  await byName(page,'Styles').tap()
  await byName(page,'Free play').tap()
  await byName(page,'Resume').tap()
  await page.locator('[data-move=wide]').tap()
  await expect(page.locator('.ba-instruction')).toContainText('Make your own')
  await page.close()
  results.denied=true
}
async function checkCameraScreen(page){
  await expect.poll(()=>page.evaluate(()=>{
    const rect=document.querySelector('.ba-scene video').getBoundingClientRect()
    return rect.x===0 && rect.y===0 && rect.width===innerWidth && rect.height===innerHeight &&
      (!document.fullscreenEnabled || document.fullscreenElement?.id==='root')
  })).toBe(true)
}
async function skeletonCamera(){
  const page=await pageFor(mobile,1)
  await page.addInitScript(()=>{
    const fillText=CanvasRenderingContext2D.prototype.fillText
    const ellipse=CanvasRenderingContext2D.prototype.ellipse
    window.questionMarks=0
    CanvasRenderingContext2D.prototype.fillText=function(text,...args){
      if(text==='?')window.questionMarks++
      return fillText.call(this,text,...args)
    }
    CanvasRenderingContext2D.prototype.ellipse=function(x,y,...args){
      if(this.fillStyle==='#16a09a' && y<innerHeight*.4 && x>innerWidth*.5+15)window.rightWrist=true
      return ellipse.call(this,x,y,...args)
    }
  })
  await page.reload()
  await activity(page,'skeleton').tap()
  await byName(page,'Play with buttons').tap()
  await byName(page,'skull').waitFor()
  await byName(page,'Camera').tap()
  expect(await page.evaluate(()=>window.bodyStreams.length)).toBe(0)
  await byName(page,'Start camera').tap()
  await checkCameraScreen(page)
  await page.waitForFunction(()=>document.querySelector('.ba-scene video').videoWidth && !document.querySelector('.ba-note'))
  await byName(page,'skull').waitFor()
  await capture(page,'skeleton-camera')
  await byName(page,'Fit').tap()
  await expect(page.locator('.ba-scene video')).toHaveCSS('object-fit','contain')
  await byName(page,'Fill').tap()
  await expect(page.locator('.ba-scene video')).toHaveCSS('object-fit','cover')
  await page.evaluate(()=>{window.bodyMove='wave';window.rightWrist=false})
  await expect(page.locator('.ba-scene video')).toHaveCSS('transform','matrix(-1, 0, 0, 1, 0, 0)')
  await expect.poll(()=>page.evaluate(()=>window.rightWrist)).toBe(true)
  await byName(page,'Pause').tap()
  await byName(page,'Use rear camera').tap()
  await page.evaluate(()=>{window.rightWrist=false})
  await byName(page,'Resume camera').tap()
  await expect.poll(()=>page.evaluate(()=>window.bodyCameraFacing)).toEqual({exact:'environment'})
  await expect(page.locator('.ba-scene video')).toHaveCSS('transform','matrix(-1, 0, 0, 1, 0, 0)')
  await expect.poll(()=>page.evaluate(()=>window.rightWrist)).toBe(true)
  await byName(page,'skull').tap()
  await expect(page.locator('.ba-instruction')).toContainText('brain')
  await byName(page,'Buttons').tap()
  await expect.poll(()=>page.evaluate(()=>!!document.fullscreenElement)).toBe(false)
  expect(await page.evaluate(()=>window.questionMarks)).toBe(0)
  await page.close()
  results.skeletonCamera=true
}
async function camera(people) {
  const family=people>1, id=family?'family':'wings'
  const page=await pageFor(family?desktop:mobile,people)
  await activity(page,id).click()
  if(family)await byName(page,'4').click()
  await byName(page,'Use camera').click()
  await byName(page,'Start camera').click()
  const active=()=>page.evaluate(()=>window.bodyStreams.at(-1)?.active)
  await expect.poll(active).toBe(true)
  await checkCameraScreen(page)
  await expect(page.locator('.ba-scene video')).toBeVisible()
  if(family)await expect(page.locator('.ba-scene video')).toHaveCSS('object-fit','contain')
  await page.waitForFunction(()=>document.querySelector('.ba-scene video').videoWidth && !document.querySelector('.ba-note'),undefined,{timeout:25000})
  await page.waitForFunction(()=>{
    const c=document.querySelectorAll('canvas.ba-layer')[2]
    if(!c)return false
    const ctx=c.getContext('2d')
    const pixels=ctx.getImageData(0,0,c.width,c.height).data
    return pixels.some((v,i)=>i%4===3 && v>100)
  })
  await capture(page,id)
  await page.evaluate(v=>window.bodyMove=v,family?'wave':'wide')
  await expect(page.locator('.ba-session')).toHaveAttribute('data-step','1',{timeout:25000})
  await expect.poll(()=>page.evaluate(()=>{
    const c=document.querySelectorAll('canvas.ba-layer')[2]
    return c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((v,i)=>i%4===3 && v>100)
  })).toBe(true)
  await capture(page,id+'-next')
  await byName(page,'Pause').click()
  await expect.poll(active).toBe(false)
  if(!family)await page.getByLabel('Garden background').uncheck()
  await page.mouse.click(2,2)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog',{name:'Paused'})).toBeVisible()
  await expect.poll(active).toBe(false)
  await byName(page,'Resume camera').click()
  await expect.poll(active).toBe(true)
  if(!family){
    await page.waitForFunction(()=>{
      const c=document.querySelectorAll('canvas.ba-layer')[2]
      if(!document.querySelector('.ba-scene video').videoWidth || document.querySelector('.ba-note') || !c)return false
      const ctx=c.getContext('2d')
      // Only look for wings at shoulder height. Earned flowers near the
      // bottom remain visible even while the new tracker is warming up.
      return ctx.getImageData(0,0,1,1).data[3]===0 &&
        ctx.getImageData(0,c.height*.34,c.width,c.height*.17).data.some((v,i)=>i%4===3 && v>100)
    },undefined,{timeout:20000})
    await capture(page,'wings-room')
  }
  await byName(page,'All activities').click()
  await expect.poll(active).toBe(false)
  await expect.poll(()=>page.evaluate(()=>!!document.fullscreenElement)).toBe(false)
  results[id]=people
  await page.close()
  console.log('Live local model passed',id)
}
async function offline(){
  const page=await pageFor(mobile)
  await page.evaluate(async()=>{await navigator.serviceWorker.ready})
  await page.waitForFunction(async()=>!!await caches.match('./index.html'))
  await activity(page,'robot').click()
  await byName(page,'Play with buttons').click()
  await page.waitForFunction(()=>document.querySelectorAll('.ba-layer')[2].width>300)
  await page.context().setOffline(true)
  await page.reload()
  await activity(page,'robot').click()
  await byName(page,'Play with buttons').click()
  await page.waitForFunction(()=>document.querySelectorAll('.ba-layer')[2].width>300)
  await page.close()
  results.offline=true
}
async function balletCamera(){
  const page=await pageFor(mobile,1)
  await activity(page,'ballet').tap()
  await byName(page,'Use camera').tap()
  await byName(page,'Start camera').tap()
  await checkCameraScreen(page)
  await page.waitForFunction(()=>document.querySelector('.ba-scene video').videoWidth>0)
  await page.evaluate(()=>window.bodyMove='lowOval')
  await expect(page.locator('.ba-instruction')).toContainText('You made a low oval',{timeout:20000})
  await capture(page,'ballet-camera')
  await byName(page,'Next').tap()
  await expect(page.locator('.ba-instruction')).toContainText('Round in front')
  await byName(page,'All activities').tap()
  await expect.poll(()=>page.evaluate(()=>window.bodyStreams.at(-1).active)).toBe(false)
  results.balletCamera=true
  await page.close()
}
async function balletSeated(){
  const page=await pageFor({width:320,height:665})
  await page.emulateMedia({reducedMotion:'reduce'})
  await activity(page,'ballet').click()
  await page.getByLabel('Seated play').check()
  await byName(page,'Play with buttons').click()
  await expect(page.locator('[data-move]')).toHaveCount(4)
  await expect(page.locator('.ba-instruction')).toContainText('0 / 4')
  await capture(page,'ballet-seated')
  await page.close()
}
async function lavaCamera(){
  const page=await pageFor(mobile,1)
  await activity(page,'lava').tap()
  await byName(page,'Use camera').tap()
  await byName(page,'Start camera').tap()
  const middle=byName(page,'2')
  await expect(middle).toHaveAttribute('data-selected','true',{timeout:25000})
  await capture(page,'lava-camera')
  await page.evaluate(()=>window.bodyMove='up')
  await expect(page.locator('.ba-session')).toHaveAttribute('data-step','1',{timeout:20000})
  await page.evaluate(()=>{window.bodyMove='rest';window.bodyOffset=86})
  await expect(byName(page,'4')).toHaveAttribute('data-selected','true',{timeout:15000})
  await page.evaluate(()=>window.bodyMove='up')
  await expect(page.locator('.ba-session')).toHaveAttribute('data-step','2',{timeout:20000})
  await byName(page,'Buttons').tap()
  await expect.poll(()=>page.evaluate(()=>window.bodyStreams.at(-1).active)).toBe(false)
  await page.setViewportSize({width:844,height:390})
  await capture(page,'lava-landscape')
  await page.close()
  results.lavaCamera=true
}
async function lessons(){
  const page=await pageFor({width:320,height:568},0)
  await activity(page,'wings').tap()
  await byName(page,'Follow moves').tap()
  await byName(page,'Make your own routine').tap()
  await page.getByLabel('Move 1',{exact:true}).selectOption('hug')
  await byName(page,'Play with buttons').tap()
  await expect(page.locator('.ba-instruction')).toContainText('Hands together')
  await byName(page,'All activities').tap()
  await activity(page,'wings').tap()
  await byName(page,'Free play').tap()
  await byName(page,'Play with buttons').tap()
  await page.locator('[data-move=wide]').tap()
  await expect(page.locator('.ba-instruction')).toContainText('Make your own')
  await byName(page,'All activities').tap()
  await activity(page,'lava').tap()
  await page.getByLabel('Choose a level').selectOption('5')
  await byName(page,'Play with buttons').tap()
  const round=new Round({...defaultSettings(roundActivities.find(a=>a.id==='lava')),level:5})
  while(!round.finished){
    await expect(page.locator('.ba-sum b')).toContainText(round.question.puzzle)
    await byName(page,round.answer).tap()
    await byName(page,'Next').tap()
    round.choose(round.answer)
    round.next()
  }
  await page.getByRole('button',{name:/Next level/}).tap()
  await expect(page.locator('.ba-sum')).toContainText('Find the missing number')
  await capture(page,'missing-number')
  await byName(page,'Camera').tap()
  await byName(page,'Start camera').tap()
  await expect(page.getByRole('status')).toContainText('denied')
  await expect(page.locator('.ba-island')).toHaveCount(3)
  await page.close()
  results.lessons=true
}
try{
  await testGames()
  await lessons()
  await lavaCamera()
  await balletSeated()
  await balletCamera()
  await testDenied()
  await skeletonCamera()
  await camera(1)
  await camera(4)
  await offline()
  expect(results.captures).toHaveLength(captures.length)
  expect(errors).toEqual([])
} finally {
  await writeFile(output+'/results.json',JSON.stringify(results,null,2))
  console.log(results)
  await browser.close()
  server.httpServer.close()
}
