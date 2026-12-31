import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Award, Box, Camera, Check, ChevronLeft, ChevronRight, CircleHelp, Compass, Hand, House,
  LockKeyhole, MapPin, Orbit, Play, RefreshCw, RotateCcw, Scan, Search, Star, Volume2, VolumeX } from 'lucide-react'
import { type Mission, type Quest, missions, round, worlds } from './config/quests'
import { SpaceScene } from './scene/SpaceScene'
import { handheld, RoomCamera, type View } from './scene/RoomCamera'
import { HandPointer, type HandState } from './components/HandPointer'
import { LabAudio } from './utils/audio'
import { demo, hasPass, isMuted, loadProfile, loadProgress, save, type Progress } from './utils/storage'
import { Dialog } from './components/Dialog'
import { ParentalGate } from './components/ParentalGate'
import { UnlockModal } from './components/UnlockModal'
import { Dialog as CameraDialog, PlayModes } from '../components/CameraSetup'
import cover from '../previews/ar-lab.webp'
import { Setup } from './components/Setup'
import { CertificateView } from './components/CertificateView'
import { Sky } from './components/Sky'
import { startCameraFullscreen, endCameraFullscreen } from '../components/playFullscreen'

type Panel = 'gate' | 'unlock' | 'setup' | 'pass' | 'missions' | 'won' | 'certificate' | 'help'
const world = worlds.find(w => w.id === new URLSearchParams(location.search).get('world')) ?? worlds[0]
const symbols = {explorer: Compass, quiz: Search, order: Orbit}
const supportCamera = () => window.isSecureContext && typeof navigator.mediaDevices?.getUserMedia === 'function' && handheld()

export default function App() {
  const [profile,setProfile] = useState(loadProfile)
  const [unlocked,setUnlocked] = useState(hasPass)
  const [progress,setProgress] = useState(() => loadProgress(world))
  const [muted,setMuted] = useState(isMuted)
  const [panel,setPanel] = useState<Panel>()
  const [playing,setPlaying] = useState(false)
  const [quest,setQuest] = useState<Quest>('preview')
  const [step,setStep] = useState(0)
  const [success,setSuccess] = useState(false)
  const [response,setResponse] = useState('')
  const [wantAR,setWantAR] = useState(supportCamera)
  const [view,setView] = useState<View>('table')
  const [rear,setRear] = useState(handheld)
  const [cameraSetup,setCameraSetup] = useState<'entry'|'switch'|Quest|undefined>(() => location.hash === '#play' ? 'entry' : undefined)
  const lensConfirmed = useRef(false)
  const [busy,setBusy] = useState(false)
  const [xr,setXR] = useState(false)
  const [note,setNote] = useState('')
  const [hand,setHand] = useState<HandState>('off')
  const [missed,setMissed] = useState(false)
  const [moved,setMoved] = useState(false)
  const [flat,setFlat] = useState(false)
  const [unsaved,setUnsaved] = useState(false)
  const [audio] = useState(() => new LabAudio())
  const scene = useRef<SpaceScene | null>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const overlay = useRef<HTMLElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const bounds = useRef<HTMLDivElement>(null)
  const action = useRef<(id:string)=>void>(()=>{})
  const current = round(world,playing ? quest : 'preview',playing ? step : 0,profile.age)
  const greeting = unlocked && profile.name ? ', ' + profile.name : ''
  const webcam = view === 'webcam'
  const usingHand = hand === 'loading' || hand === 'ready'
  const clue = webcam && quest === 'preview' ? world.preview.webcamPrompt ?? current.prompt : current.prompt
  const prompt = (greeting && step === 0 ? 'Hi' + greeting + '! ' : '') + clue
  const end = step+1 === current.total
  const stars = missions.reduce((sum,key) => sum + progress[key],0)
  const inRoom = view !== 'table'
  const selectedAR = playing ? inRoom || busy : wantAR
  const choicesKey = current.choices.join(',')
  const label = playing ? (response || prompt) : world.title
  const total = (key: Mission) => world.missions[key].targets.length
  const done = (key: Mission) => progress[key] >= total(key)
  const next = missions.find(key => !done(key))

  function store(key:string,value:unknown) {
    if (!save(key,value)) setUnsaved(true)
  }

  useLayoutEffect(() => {
    const gl = canvas.current!.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'})
    if (!gl) {
      setFlat(true)
      setWantAR(false)
      return
    }
    const app = new SpaceScene({
      canvas:canvas.current!, video:video.current!, overlay:overlay.current!, bounds:bounds.current!, world,
      select:id => action.current(id), moved:setMoved, miss:() => setMissed(true),
      change:(mode,message) => {
        if (mode === 'table') endCameraFullscreen()
        setView(mode)
        if (mode !== 'webcam') setHand('off')
        setMissed(false)
        setNote(message ?? '')
        setBusy(false)
        if (mode !== 'table' || message) setWantAR(mode !== 'table')
      }
    })
    scene.current = app
    void RoomCamera.supportsXR().then(setXR)
    return () => { app.dispose(); scene.current = null }
  }, [])

  useLayoutEffect(() => {
    scene.current?.display(choicesKey.split(','))
  }, [choicesKey])

  useEffect(() => {
    audio.muted = muted
    const stop = () => { if (document.hidden) audio.stop() }
    document.addEventListener('visibilitychange',stop)
    return () => document.removeEventListener('visibilitychange',stop)
  }, [audio,muted])

  useEffect(() => () => audio.dispose(),[audio])

  useEffect(() => {
    if (!missed) return
    const timer = window.setTimeout(() => setMissed(false),2600)
    return () => clearTimeout(timer)
  },[missed])

  useEffect(() => {
    if (!note || inRoom) return
    const timer = setTimeout(() => setNote(''),4200)
    return () => clearTimeout(timer)
  },[note,inRoom])

  useEffect(() => {
    if (scene.current) scene.current.paused = !!panel
    if (panel) audio.stop()
  },[panel,audio])

  useEffect(() => {
    if (!playing || panel || success || busy) return
    audio.speak(webcam ? prompt+' Click or tap a planet or its name.' : prompt,
      greeting || webcam ? undefined : [world.id,quest,step].join('.'))
    return () => audio.stop()
  },[playing,quest,step,prompt,panel,busy,audio,success,greeting,webcam])

  useEffect(() => {
    if (!success || panel) return
    const began = performance.now()
    // Some browsers never send speech events. Also allow quiet readers time for the fact.
    let timer: number | undefined
    if (end) timer = window.setTimeout(finish, muted ? 4100 : 7800)
    audio.speak(response, greeting ? undefined : [world.id,current.target,'fact'].join('.'),() => {
      if (!end) return
      clearTimeout(timer)
      timer = window.setTimeout(finish,Math.max(550,4100-(performance.now()-began)))
    })
    return () => { clearTimeout(timer); audio.stop() }
  },[success,panel])

  function openCamera(immersive=false, rearLens=rear) {
    if (flat || !scene.current) { setWantAR(false); setNote('Camera unavailable on this browser.'); return }
    setBusy(true)
    setWantAR(true)
    if (immersive) void scene.current.room.startXR()
    else {
      // Let iOS ask for motion permission in the same gesture.
      void scene.current.room.start(rearLens)
      if (typeof navigator.mediaDevices?.getUserMedia==='function') startCameraFullscreen()
    }
  }

  function table() {
    setWantAR(false)
    setBusy(false)
    scene.current?.room.stop()
  }

  function start(key: Quest, camera?: boolean, rearLens=rear) {
    if (camera === undefined && wantAR && !lensConfirmed.current && view === 'table') {
      setPanel(undefined)
      setCameraSetup(key)
      return
    }
    audio.activate()
    setQuest(key)
    setStep(key==='preview' || done(key) ? 0 : progress[key])
    setResponse('')
    setSuccess(false)
    setPlaying(true)
    setPanel(undefined)
    if (view==='table') {
      scene.current?.reset()
      if (camera ?? wantAR) openCamera(false,rearLens)
    }
  }

  useEffect(() => {
    if (!import.meta.env.DEV || !scene.current) return
    const engine = scene.current
    Object.assign(window, {__THREE_GAME_TEST_HOOKS__: {
      setPausedForScreenshot(paused: boolean) { engine.freezeMotion = paused },
      async setState(state: string) {
        if (state !== 'preview' && !(state === 'explorer' && unlocked)) throw new Error('Unknown or locked quest')
        table()
        start(state,false)
        await new Promise(requestAnimationFrame)
        await new Promise(requestAnimationFrame)
        const expected = state === 'preview' ? world.preview.prompt : round(world,state,0,profile.age).prompt
        if (document.querySelector('.playing h1')?.textContent !== expected) throw new Error('Quest did not start')
        return {state}
      }
    }})
    return () => { Reflect.deleteProperty(window, '__THREE_GAME_TEST_HOOKS__') }
  },[profile.age,unlocked])

  function home() {
    audio.stop()
    setNote('')
    if (inRoom || busy) scene.current?.room.stop()
    scene.current?.reset()
    setSuccess(false)
    setPlaying(false)
    setResponse('')
    setStep(0)
    setQuest('preview')
    setPanel(undefined)
  }

  function finish() {
    scene.current?.room.stop()
    setSuccess(false)
    setPlaying(false)
    setPanel(quest==='preview' ? 'pass' : 'won')
  }

  function proceed() {
    if (end) return finish()
    setSuccess(false)
    setResponse('')
    setStep(step+1)
  }

  function choose(id: string) {
    if (success || panel || busy) return
    setMissed(false)
    audio.activate()
    const selected = world.friends[id]
    if (!playing) {
      scene.current?.bounce(id,true)
      audio.speak(selected.name + '. ' + selected.fact)
      setResponse(selected.fact)
      return
    }
    if (id !== current.target) {
      const line = 'That’s ' + selected.name + '. Look for ' + world.friends[current.target].hint + '.'
      setResponse(line)
      scene.current?.bounce(id,false)
      audio.speak(line)
      return
    }
    scene.current?.bounce(id,true)
    audio.chime()
    setSuccess(true)
    setResponse('Great job' + greeting + '! ' + selected.fact)
    const update: Progress = {...progress}
    if (quest === 'preview') update.preview = true
    else {
      update[quest] = Math.max(progress[quest],step+1)
      if (!update.completed && missions.every(key => update[key]===total(key))) update.completed = new Date().toISOString()
    }
    setProgress(update)
    store(world.id,update)
  }
  useLayoutEffect(() => { action.current = choose })

  function close() {
    if (panel==='won' || panel==='pass') home()
    else setPanel(undefined)
  }

  function toggleSound() {
    audio.silence(!muted)
    store('muted',!muted)
    setMuted(!muted)
    if (muted && playing) audio.speak(label)
  }

  function showParents() {
    if (inRoom || busy) table()
    setPanel('gate')
  }

  function guidance() {
    if (busy) return 'Opening camera…'
    if (flat) return 'Tap a name to choose.'
    if (inRoom && success) return end ? 'Finish when you’re ready.' : 'Choose Next clue to keep exploring.'
    if (missed) return 'Try tapping one of the names below the planets.'
    if (hand === 'loading') return 'Getting ready… You can still click a planet.'
    if (hand === 'unavailable') return 'Hand controls unavailable. Click a planet or its name.'
    if (hand === 'ready') return 'Hold your fingertip over a planet until the ring fills.'
    return note || 'Drag to rotate · Pinch to zoom'
  }

  return <main className={'lab '+view+(playing?' playing':'')+(current.choices.length>3?' full':'')} ref={overlay}>
    <video playsInline muted ref={video} aria-hidden="true"/>
    {!inRoom && <Sky/>}
    <canvas ref={canvas} aria-label={world.title + '. Click or tap a friend.'} />
    <header>
      {playing ? <button className="glass back" onClick={home} aria-label="End quest"><House/><span>Home</span></button> :
        <a href="./" className="brand" aria-label="PlaySpark AR Lab, return to Playroom">
          <img src="./ar-lab.svg" alt=""/><span>PlaySpark <b>AR Lab</b></span>
        </a>}
      <div className="switch glass" role="group" aria-label="View mode">
        <button aria-pressed={selectedAR} title={view === 'camera' ? 'Recenter AR' : undefined} onClick={() => {
          if (view === 'camera' && !busy) return scene.current?.room.recenter()
          if (busy || inRoom) return
          if (playing || flat || !navigator.mediaDevices?.getUserMedia) setCameraSetup('switch')
          else { setWantAR(true); setNote(''); setResponse('') }
        }}><Camera/> AR Mode</button>
        <button aria-pressed={!selectedAR} onClick={table}><Box/> 3D Table Mode</button>
      </div>
      <div className="utilities">
        <button className="glass sound" aria-label={muted?'Unmute':'Mute'} onClick={toggleSound}>
          {muted?<VolumeX/>:<Volume2/>}
        </button>
        {playing ? <span className="score glass" aria-label="Stars earned"><Star/>{step+Number(success)} / {current.total}</span> :
          <button className="glass parents" aria-label="Parents" onClick={showParents}><LockKeyhole/> <span>Parents</span></button>}
      </div>
    </header>
    <section className="heading" aria-live="polite">
      <h1>{label}</h1>
      {!playing && <p>{response || (wantAR ? handheld() ? 'Start with a grown-up. Turn or swipe to find the '+world.objects+'.' :
        'Start a quest, allow the camera, then click a planet.' : world.intro)}</p>}
    </section>
    <div className={'stage'+(missed ? ' missed' : '')} ref={bounds}>
      {flat && <div className="flat-choices">{current.choices.map(id =>
        <button key={id} onClick={() => choose(id)}><i style={{backgroundColor:world.friends[id].color}}/>{world.friends[id].name}</button>)}</div>}
    </div>
    <section className="actions">
      {!playing ? <>
        <button className="primary launch" onClick={() => { if (unlocked) setPanel('missions'); else start('preview') }}>
          <Play fill="currentColor"/>{unlocked ? 'Choose Quest' : 'Start Quest'}
        </button>
        <div className="hint">{demo ? 'Demo mode' : unlocked ? 'AR Adventure Pass' : 'Free preview'}</div>
      </> : <>
        {view==='camera' && !busy && !success && <button className="glass step" aria-label="Look left"
          onClick={() => scene.current?.stepAround(-1)}><ChevronLeft/></button>}
        {busy ? <button className="glass small" onClick={table}>Use table instead</button> :
          success ? <button className="primary" onClick={proceed}>{end?'Finish':'Next clue'} <ChevronRight/></button> :
          <button className="glass small" onClick={() => {
            if (muted && !response) setResponse('Look for ' + world.friends[current.target].hint + '.')
            else {setResponse(''); audio.speak(prompt)}
          }}><RefreshCw/> {muted && !response ? 'Show hint' : 'Repeat clue'}</button>}
        {view==='camera' && !busy && !success && <button className="glass step" aria-label="Look right"
          onClick={() => scene.current?.stepAround(1)}><ChevronRight/></button>}
        {webcam && !success && <button className="glass small hands" aria-pressed={usingHand}
          onClick={() => {
            setMissed(false)
            setHand(usingHand ? 'off' : 'loading')
            if (!usingHand) audio.speak('Point at a planet and hold until the ring fills.')
          }}><Hand/> {usingHand ? 'Hands on' : 'Use hands'}</button>}
        <div className="hint" role="status">{guidance()}</div>
      </>}
    </section>
    {webcam && usingHand && <HandPointer video={video.current!} scene={scene.current!}
      action={action} disabled={success} change={setHand}/>}
    {!playing && <button className="guide" onClick={() => setPanel('help')}><CircleHelp/> How to play</button>}
    {moved && !inRoom && <button className="glass reset" aria-label="Reset view" onClick={() => scene.current?.reset()}><RotateCcw/></button>}
    {view==='camera' && xr && !busy && <button className="glass reset" onClick={() => openCamera(true)} aria-label="Place on a surface"><MapPin/> Place</button>}
    {!playing && note && <div role="status" className="notice glass">{note}</div>}
    {unsaved && <div role="status" className="notice glass">Storage unavailable. Changes last until you close this page.</div>}
    {cameraSetup && <CameraDialog label={world.title} onClose={()=>setCameraSetup(undefined)}>
      <img className="ba-picture" src={cover} alt=""/>
      <section><h2>{world.title}</h2><p>{world.intro}</p>
        <PlayModes initialRear={rear} touchLabel="Play in 3D Table Mode" hint="Choose the rear camera to look around the room, or face the front camera to play in a mirror."
          start={(camera,rearLens)=>{
            lensConfirmed.current = camera
            setRear(rearLens)
            setWantAR(camera)
            setCameraSetup(undefined)
            if (cameraSetup === 'switch') {
              if (camera) openCamera(false,rearLens)
              else table()
            } else if (cameraSetup === 'entry' && unlocked) {
              setPanel('missions')
            } else start(cameraSetup === 'entry' ? 'preview' : cameraSetup,camera,rearLens)
          }}/>
      </section>
    </CameraDialog>}
    {panel && <Dialog key={panel} close={close}>
      {panel==='gate' && <ParentalGate passed={() => setPanel(unlocked ? 'setup' : 'unlock')}/>}
      {panel==='unlock' && <UnlockModal description={world.passDescription} unlock={() => {
        store('unlocked',true)
        setUnlocked(true)
        setPanel('setup')
      }}/>}
      {panel==='setup' && <Setup profile={profile} apply={player => {
        setProfile(player)
        store('profile',player)
        setPanel('missions')
      }}/>}
      {panel==='help' && <>
        <Hand className="badge"/>
        <h2 id="dialog-title">How to play</h2>
        <div className="instructions">
          <p><Volume2/>Listen to the clue, then tap a friend or its name. You can try as often as you like.</p>
          <p><Box/>On the table, drag to turn and pinch or scroll to zoom.</p>
          <p><Scan/>{handheld() ? 'In AR, stand still with a grown-up. Turn slowly, swipe or use the arrows to find more planets.' :
            'In AR, allow the webcam. Click a planet or choose Use hands and hold a fingertip over it until the ring fills.'}</p>
        </div>
        <button className="primary" onClick={close}>Got it</button>
      </>}
      {panel==='pass' && <>
        <Star className="badge prize"/>
        <h2 id="dialog-title">You found {world.friends[world.preview.target].name}!</h2>
        <p>{world.friends[world.preview.target].fact}</p>
        <button className="primary" onClick={() => start('preview')}><RotateCcw/> Play again</button>
        <button className="secondary" onClick={showParents}><LockKeyhole size={20}/> Parents · Unlock more</button>
      </>}
      {panel==='missions' && <>
        <Orbit className="badge"/>
        <h2 id="dialog-title">Choose a quest</h2>
        <p>{profile.name ? 'Welcome, '+profile.name+'!' : 'Explore at your own pace.'}</p>
        {missions.map(key => {
          const Symbol = symbols[key]
          return <button className="secondary mission" key={key} onClick={() => start(key)}>
            <Symbol/>{world.missions[key].name}<span>{done(key)?<Check/>:progress[key]+'/'+total(key)}</span>
          </button>
        })}
        {progress.completed && <button className="primary" onClick={() => setPanel('certificate')}><Award/> Certificate</button>}
      </>}
      {panel==='won' && <>
        <Award className="badge"/>
        <h2 id="dialog-title">{next?'Mission complete!':'World complete!'}</h2>
        <p>You earned {stars} stars{greeting}!</p>
        {next ? <button className="primary" onClick={() => start(next)}>{world.missions[next].name}<ChevronRight/></button> :
          <button className="primary" onClick={() => setPanel('certificate')}>See certificate</button>}
        <button className="secondary" onClick={() => setPanel('missions')}>All quests</button>
      </>}
      {panel==='certificate' && <CertificateView title={world.award} name={profile.name} date={progress.completed!} stars={stars}/>}
    </Dialog>}
  </main>
}
