import { createPortal } from 'react-dom'
import { lazy, Suspense, useEffect, useState, useRef, useReducer, type ReactNode } from 'react'
import { ArrowLeft, Camera, CameraOff, ChevronRight, Check, CircleHelp, FlipHorizontal2, Hand, House,
  Heart, Pause, Play, RotateCcw, Sparkles, Volume2, VolumeX, X, SlidersHorizontal, Upload, Plus, Users, Scan, Expand } from 'lucide-react'
import { startCameraFullscreen, endCameraFullscreen } from '../components/playFullscreen'
import './body.css'
import { activities, balletLessons, bowling, defaultSettings, rooftop, stepPiano, words, type Activity, type Options, type Id } from './activities'
import { BowlSetup, type BowlSettings } from '../bowling/Setup'
import prismLogo from '../bowling/prism-bowl.png'
import { RooftopSession } from './RooftopSession'
import StepPiano, { PianoSetup } from '../step-piano/StepPiano'
import pianoCover from '../step-piano/cover.svg'
import type { PianoMode } from '../step-piano/game'
import type { PianoSound } from '../step-piano/sound'
import cloneStudioCover from '../previews/clone-studio.webp'
import rooftopCover from '../previews/fun-rooftop-rescue.webp'
import { balletColours, cover, drawDancer, drawFigure, type BalletColour } from './art'
import { balletMoves, basicMoves, isBalletMove, moves, mannequin, type Move } from './pose'
import { Stage } from './stage'
import { Round, playerColors } from './game'
import { blooms } from './garden'
import { danceMoves, levels } from './lessons'
import { DanceIcon, IslandBoard, PatternStrip } from './LessonUI'
import './lessons.css'

let costumeUnlocked=false
const Bowling = lazy(() => import('../bowling/Bowling'))
const groups=['All','Transform','Discover','Challenge']
const voice=()=>{
  const synth=window.speechSynthesis
  function stop(){synth?.cancel()}
  function speak(line:string){
    if(!synth || !line)return
    stop()
    const text=new SpeechSynthesisUtterance(line)
    text.lang='en-US'
    text.rate=.92
    synth.speak(text)
  }
  return {stop,speak}
}
function Picture({id,flowers=0}:{id:Id;flowers?:number}) {
  const ref=useRef<HTMLCanvasElement>(null)
  useEffect(()=>{
    function draw(){
      const c=ref.current?.getContext('2d')
      if(c){
        c.setTransform(2,0,0,2,0,0)
        cover(c,id)
        if(flowers)blooms(c,320,188,flowers,Infinity,0,true,false)
      }
    }
    draw()
    void document.fonts.ready.then(draw)
  },[id,flowers])
  return <canvas ref={ref} width="640" height="376" aria-hidden="true" className="ba-picture"/>
}
function Guide({move}:{move:Move}){
  const ref=useRef<HTMLCanvasElement>(null)
  useEffect(()=>{
    function draw(t:number){
      const ctx=ref.current?.getContext('2d')
      if(!ctx)return
      ctx.clearRect(0,0,180,180)
      const pose=mannequin(90,91,174,move,t*.004)
      if(isBalletMove(move))drawDancer(ctx,pose,false)
      else drawFigure(ctx,pose,'child',1)
    }
    draw(0)
    if(move!=='wave'||matchMedia('(prefers-reduced-motion: reduce)').matches)return
    let raf=0
    function wave(t:number){draw(t);raf=requestAnimationFrame(wave)}
    raf=requestAnimationFrame(wave)
    return ()=>cancelAnimationFrame(raf)
  },[move])
  return <canvas width="180" height="180" ref={ref} aria-hidden="true" className="ba-guide"/>
}
function Dialog({children,label,onClose,className}:{children:ReactNode;label:string;onClose?:()=>void;className?:string}){
  const el=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const dialog=el.current!
    dialog.showModal()
    return ()=>dialog.close()
  },[])
  return <dialog className={className ? `ba-ui ${className}` : 'ba-ui'} aria-label={label} ref={el} onCancel={e=>{e.preventDefault();onClose?.()}} onClick={e=>{if(e.target===el.current)onClose?.()}}>
    <div className="ba-dialog">
      {onClose && <button className="ba-close ba-icon" aria-label="Close" onClick={onClose}><X/></button>}
      {children}
    </div>
  </dialog>
}

function PlayModes({start}:{start:(camera:boolean,rear:boolean)=>void}){
  const [rear,setRear]=useState(false)
  const [cameraCheck,setCameraCheck]=useState(false)
  return <>
    <div className="ba-modes">
      <button className="ba-primary" onClick={()=>{if(cameraCheck)start(true,rear);else setCameraCheck(true)}}><Camera/> {cameraCheck?'Start camera':'Use camera'}</button>
      <button aria-label={rear?'Use front camera':'Use rear camera'} title={rear?'Use front camera':'Use rear camera'}
        onClick={()=>setRear(!rear)}><FlipHorizontal2 size={20}/>{rear?'Rear':'Front'}</button>
      <button onClick={()=>start(false,rear)}><Hand/> Play with buttons</button>
    </div>
    {cameraCheck && <p role="status">Grown-ups, check the space around the player before choosing Start camera.</p>}
    <small>Face the camera. Both lenses act like a mirror. Camera video stays on this device and is never recorded.</small>
  </>
}

function Setup({activity,close,start}:{activity:Activity;close:()=>void;start:(options:Options)=>void}){
  const [options,set]=useState(()=>defaultSettings(activity))
  const [edit,customize]=useState(false)
  const [seated,setSeated]=useState(false)
  const {routine,word,players}=options
  return <Dialog label={activity.name} onClose={close}>
    {!edit && <Picture id={activity.id}/>}
    <section>
      <h2>{activity.name}</h2>
      <p>{options.dance==='routine'?'Follow each pose to open and fold your wings.':
        options.dance==='free'?'Flap your wings any way you like.':activity.hint}</p>
      {activity.id==='wings' && <fieldset className="ba-dances">
        <legend>Choose a dance</legend>
        {(['patterns','routine','free'] as const).map((mode,i)=><button key={mode} aria-pressed={options.dance===mode}
          onClick={()=>{customize(false);set({...options,dance:mode})}}>{['Pattern Dance','Follow moves','Free play'][i]}</button>)}
      </fieldset>}
      {activity.id==='lava' && <label className="ba-level">Choose a level
        <select value={options.level} onChange={e=>set({...options,level:Number(e.target.value)})}>
          {levels.map((title,i)=><option value={i} key={title}>{i+1}. {title}</option>)}
        </select>
      </label>}
      {activity.id==='family' && <fieldset>
        <legend>Players</legend>
        {[2,3,4].map(n=><button key={n} aria-pressed={players===n} onClick={()=>set({...options,players:n})}><Users size={18}/>{n}</button>)}
      </fieldset>}
      {activity.id==='letters' && <fieldset>
        <legend>Pick a word</legend>
        {words.map(x=><button key={x} aria-pressed={word===x} onClick={()=>set({...options,word:x})}>{x}</button>)}
      </fieldset>}
      {activity.id==='ballet' && <p className="ba-ballet-setup">Try four shapes with your arms, then a little knee bend. Choose Seated play to practise the arm shapes only.</p>}
      {routine.length>0 && activity.id!=='ballet' && (!options.dance || options.dance==='routine') && <>
        <button className="ba-link" onClick={()=>customize(!edit)} aria-expanded={edit}><SlidersHorizontal size={18}/>{edit?'Done editing':'Make your own routine'}</button>
        {edit && <div className="ba-editor">
          {routine.map((move,i)=><label key={i}>
            {i+1}
            <select aria-label={'Move '+(i+1)} value={move} onChange={e=>set({...options,
              routine:routine.map((v,j)=>j===i?e.target.value as Move:v)})}>
              {basicMoves.map(m=><option key={m} value={m}>{moves[m]}</option>)}
            </select>
            <button aria-label={'Remove move '+(i+1)} disabled={routine.length===1} onClick={()=>set({...options,routine:routine.filter((_,j)=>i!==j)})}><X size={18}/></button>
          </label>)}
          {routine.length<10 && <button onClick={()=>set({...options,routine:[...routine,'up']})}><Plus size={18}/> Add a move</button>}
        </div>}
      </>}
      {activity.id!=='family' && <label className="ba-setting"><input type="checkbox" checked={seated} onChange={e=>setSeated(e.target.checked)}/> Seated play</label>}
      <PlayModes start={(camera,rear)=>start({...options,camera,rear,seated})}/>
    </section>
  </Dialog>
}

function Session({round:g,exit,replay,sound,toggle}:{round:Round;exit:()=>void;replay:(level?:number)=>void;sound:boolean;toggle:()=>void}){
  const [talk]=useState(voice)
  const enabled=useRef(sound)
  enabled.current=sound
  const ref=useRef<Stage|null>(null)
  const video=useRef<HTMLVideoElement>(null),art=useRef<HTMLCanvasElement>(null)
  const model=useRef<HTMLCanvasElement>(null),back=useRef<HTMLCanvasElement>(null)
  const [,refresh]=useReducer(v=>v+1,0)
  const [tools,setTools]=useState(false)
  const [accessories,setAccessories]=useState('Plain')
  const [palette,setPalette]=useState('Classic')
  const [balletColour,setBalletColour]=useState<BalletColour>('Rose')
  const file=useRef<HTMLInputElement>(null)
  const [confirmCamera,setConfirmCamera]=useState(false)
  const {players,activity,camera,rear}=g.options
  const s=ref.current
  const ballet=g.id==='ballet'
  const lava=g.id==='lava'
  const level=g.options.level??0
  const moveList=g.pattern?danceMoves:ballet?balletMoves.filter(move=>!g.seated || move!=='plie'):basicMoves
  const lesson=isBalletMove(g.move)?balletLessons[g.move]:undefined
  const turn=Math.max(0,g.done.indexOf(false))
  const pause=(on:boolean)=>{
    if(on)talk.stop()
    else if(camera)startCameraFullscreen()
    ref.current?.pause(on)
    if(!on)setTools(false)
  }
  useEffect(()=>{
    if(!camera || g.finished)endCameraFullscreen()
    if(g.finished && g.move)costumeUnlocked=true
  },[camera,g.finished])
  useEffect(()=>{
    const stage=ref.current=new Stage(g,{video:video.current!,art:art.current!,model:model.current!,back:back.current!},
      refresh,line=>{
        if(!enabled.current)return
        const move=g.move
        talk.speak(!g.waiting && isBalletMove(move) && line===g.answer?line+'. '+balletLessons[move].cue:line)
      })
    stage.start()
    refresh()
    const hide=()=>{if(document.hidden){talk.stop();stage.pause(true)}}
    const escape=(e:KeyboardEvent)=>{
      if(document.querySelector('dialog[open]'))return
      if(e.key==='Escape' && !stage.paused && !g.finished){talk.stop();stage.pause(true)}
      if(g.question && !g.waiting && ['ArrowLeft','ArrowRight'].includes(e.key)){
        const buttons=Array.from(document.querySelectorAll<HTMLButtonElement>('.ba-island'))
        const current=buttons.findIndex(b=>b===document.activeElement)
        e.preventDefault()
        buttons[current===-1?1:(current+(e.key==='ArrowRight'?1:2))%3]?.focus()
      }
    }
    document.addEventListener('visibilitychange',hide)
    window.addEventListener('keydown',escape)
    return ()=>{
      document.removeEventListener('visibilitychange',hide)
      window.removeEventListener('keydown',escape)
      stage.dispose();talk.stop();ref.current=null
    }
  },[g,talk])
  const switchSound=()=>{
    if(sound) talk.stop()
    else talk.speak(lesson && !g.waiting?g.message+'. '+lesson.cue:g.speech)
    toggle()
  }
  const cameraControl=<button disabled={g.finished} className="ba-camera" onClick={()=>{
    if(camera)s?.touch()
    else setConfirmCamera(true)
  }}>
    {camera?<><CameraOff/> Buttons</>:<><Camera/> Camera</>}
  </button>
  return <main className={'ba-session'+(camera&&!lava?' ba-live':'')+(s?.classroom?' ba-classroom':'')+(g.pattern?' ba-pattern':'')} data-game={g.id} data-step={g.index}>
    <header>
      <button aria-label="All activities" className="ba-icon" onClick={exit}><ArrowLeft/></button>
      <h1>{activity.name}{g.pattern && <span>Pattern Dance</span>}</h1>
      <button onClick={switchSound} aria-label={sound?'Mute':'Read aloud'} className="ba-icon">{sound?<Volume2/>:<VolumeX/>}</button>
      <button aria-label="Help and settings" className="ba-icon" onClick={()=>{setTools(true);pause(true)}}><CircleHelp/></button>
      <button aria-label="Pause" className="ba-icon" onClick={()=>pause(true)}><Pause fill="currentColor" size={18}/></button>
    </header>
    {g.pattern?<PatternStrip round={g} repeat={()=>{
      g.replayDance()
      if(sound)talk.speak(g.speech)
      refresh()
    }}/>:!lava && <div className={'ba-instruction'+(g.showing?' good':'')}>
      {g.move && !g.freestyle && <Guide move={g.move}/>}
      <div aria-live="polite">{g.message}
        {lesson && !g.waiting && <small className="ba-ballet-cue">{lesson.cue}</small>}
      </div>
      {!g.freestyle && <span className="ba-count">{Math.min(g.index+(g.showing?1:0),g.total)} / {g.total}</span>}
    </div>}
    <section className="ba-scene" aria-label={activity.name+' play area'}>
      <canvas className="ba-layer" aria-hidden="true" ref={back}/>
      {lava && <IslandBoard round={g} refresh={refresh} paused={!!s?.paused || g.finished}/>}
      <video ref={video} className="ba-layer mirror" style={{objectFit:s?.fit?'contain':'cover'}} autoPlay muted playsInline hidden={!camera}/>
      <canvas className="ba-layer" aria-hidden="true" ref={model} style={{filter:palette==='Berry'?'hue-rotate(110deg)':palette==='Ocean'?'hue-rotate(55deg)':undefined}}/>
      <canvas className="ba-layer" aria-hidden="true" ref={art}/>
      {!g.waiting && !s?.loading && g.targets.map(({label},i)=>
        <button key={i} className="ba-hit" data-target={label} aria-label={label} onClick={()=>g.choose(label)}/>)}
      {s?.prompt && <div className="ba-note" role="status">{s.prompt}
        {s.notice && <button aria-label="Dismiss" onClick={()=>{s.notice='';refresh()}}><X size={16}/></button>}
      </div>}
      {g.showing && <button className="ba-next" onClick={()=>s?.advance()}>Next <ChevronRight/></button>}
      {g.move && !g.freestyle && !g.waiting && (camera || players>1) && <div className="ba-players">
        {g.done.map((done,i)=><span key={i} style={{borderColor:playerColors[i]}}>
          {players>1?'P'+(i+1):ballet?'Hold one second':g.pattern && g.demoBeat>=0?'Watch':'Hold'}
          {done?<Check size={19}/>:<progress max={1} value={g.held[i]} aria-label={ballet?'Pose hold progress':'Player '+(i+1)+' hold'}/>}
        </span>)}
      </div>}
    </section>
    <footer>
      {g.move && !camera && <>
        {players>1 && <span className="ba-turn">{g.showing?'Team complete':'Player '+(turn+1)+'’s turn'}</span>}
        <div className="ba-poses">
          {moveList.map(m=><button key={m} data-move={m} disabled={g.waiting} onClick={()=>{g.chooseMove(turn,m);refresh()}}>
            {g.pattern?<DanceIcon move={m}/>:<Guide move={m}/>}{moves[m]}
          </button>)}
        </div>
      </>}
      {!g.move && !camera && !lava && <span>{g.id==='skeleton'?'Tap a circle on the skeleton.':g.id==='football'?'Tap the ball or press Tab and Enter.':g.id==='letters'?'Tap a letter.':'Tap a planet.'}</span>}
      {camera && !s?.loading && !lava && <span>{g.move?'Hold the pose for a moment.':activity.hint}</span>}
      <div className="ba-actions">
        {cameraControl}
        {camera && s && !lava && <button onClick={()=>{s.manualFit=true;s.fit=!s.fit;refresh()}}
          title={s.fit?'Fill the screen':'Show the entire camera image'}>
          {s.fit?<><Expand/> Fill</>:<><Scan/> Fit</>}
        </button>}
        {camera && lava && <button onClick={()=>{g.resetInput();refresh()}}><Scan/>Recenter</button>}
        {g.move && players===1 && <button onClick={()=>{setTools(true);pause(true)}}><Sparkles/> Styles</button>}
      </div>
    </footer>
    {confirmCamera && <Dialog label="Start camera" onClose={()=>setConfirmCamera(false)}><section>
      <h2>Start camera</h2><p>Grown-ups, check the space around the player. Video stays on this device.</p>
      <button className="ba-primary" onClick={()=>{setConfirmCamera(false);startCameraFullscreen();void s?.open()}}>Start camera</button>
    </section></Dialog>}
    {s?.paused && <Dialog label="Paused"><section>
      <h2>{tools?activity.name:'Paused'}</h2>
      <p>{s.notice || (g.id==='wings'&&!g.pattern?'Open and fold your wings by moving your arms.':activity.hint)}</p>
      {camera && g.id==='wings' && <label className="ba-setting"><input type="checkbox" checked={s.garden}
        onChange={e=>{s.garden=e.target.checked;refresh()}}/> Garden background</label>}
      {camera && !ballet && !lava && !g.patterns && <label className="ba-setting"><input type="checkbox" checked={s.gestures} onChange={e=>{s.gestures=e.target.checked;refresh()}}/> Raise both hands for Next after a correct answer</label>}
      {g.move && players===1 && <fieldset><legend>Wear a costume</legend>
        {['Plain','Crown','Glasses','Stars',...(costumeUnlocked?['Halo']:[])].map(item=><button key={item} aria-pressed={item===accessories}
          onClick={()=>{s.costume=item;setAccessories(item)}}>{item}</button>)}
      </fieldset>}
      {(g.id==='dino'||g.id==='robot') && <fieldset><legend>Character colour</legend>
        {['Classic','Berry','Ocean'].map(item=><button key={item} aria-pressed={item===palette} onClick={()=>setPalette(item)}>{item}</button>)}
      </fieldset>}
      {ballet && <fieldset><legend>Tutu colour</legend>
        {balletColours.map(colour=><button key={colour} aria-pressed={balletColour===colour} onClick={()=>{
          s.balletColour=colour
          setBalletColour(colour)
        }}>{colour}</button>)}
      </fieldset>}
      {camera && players===1 && g.move && !ballet && <label className="ba-setting"><input type="checkbox" checked={s.expressions} onChange={e=>{s.expressions=e.target.checked;refresh()}}/> Smile, blink and pinch effects</label>}
      <label className="ba-setting"><input type="checkbox" checked={s.classroom} onChange={e=>{s.classroom=e.target.checked;refresh()}}/> Large prompts for TV or classroom</label>
      {g.move && players===1 && !g.showing && !ballet && <fieldset><legend>Play style</legend>
        <button aria-pressed={!g.freestyle} onClick={()=>{g.freestyle=false;if(g.pattern)g.replayDance();refresh()}}>{g.patterns?'Pattern Dance':'Follow moves'}</button>
        <button aria-pressed={g.freestyle} onClick={()=>{g.freestyle=true;refresh()}}>Free play</button>
      </fieldset>}
      {g.id==='robot' && s.canLoad && <div className="ba-rig">
        <input type="file" hidden ref={file} accept=".glb" onChange={ev=>{
          const selected=ev.target.files?.[0]
          if(selected)void s.load(selected)
          ev.target.value=''
        }}/>
        <button onClick={()=>file.current?.click()}><Upload size={18}/>My avatar</button>
        {s.imported && <button onClick={()=>s.reset()}>Use robot</button>}
        <small>{s.notice || 'Choose a Mixamo GLB up to 20 MB. It stays on this device.'}</small>
      </div>}
      {camera && <button className="ba-link" onClick={()=>{g.options.rear=!rear;refresh()}}><FlipHorizontal2/>{rear?'Use front camera':'Use rear camera'}</button>}
      <div className="ba-modes">
        <button className="ba-primary" onClick={()=>pause(false)}><Play size={18}/>{camera?'Resume camera':'Resume'}</button>
        {camera && <button onClick={()=>{s.touch();s.pause(false);setTools(false)}}>Continue with buttons</button>}
        <button aria-label={camera?'Restart camera round':'Restart'} onClick={()=>replay()}><RotateCcw/></button>
        <button onClick={exit}>All activities</button>
      </div>
    </section></Dialog>}
    {g.finished && <Dialog label="Well done" onClose={exit}>
      <Picture id={g.id} flowers={g.pattern?g.total:0}/>
      <section><h2>{g.result}</h2>
        <p>{ballet?'Can you show someone your favourite arm shape?':g.pattern?'You repeated these three moves twice.':g.fact}</p>
        {g.pattern && <div className="ba-beats ba-finale">
          {g.pattern.slice(0,3).map((m,i)=><span key={i} data-beat={m} role="img" aria-label={moves[m]}><DanceIcon move={m}/></span>)}
        </div>}
        <small>{ballet?g.options.routine.map(move=>moves[move]).join(' · '):g.practiceNote}{g.move && !ballet?' A halo is now available in Styles.':''}</small>
        <div className="ba-modes">
          {lava && level<levels.length-1 && <button className="ba-primary ba-level-up" onClick={()=>replay(level+1)}>Next level · {levels[level+1]} <ChevronRight/></button>}
          <button className={lava && level<levels.length-1?'':'ba-primary'} onClick={()=>replay()}><RotateCcw/>Play again</button>
          <button onClick={exit}><House/>All activities</button>
        </div>
      </section>
    </Dialog>}
  </main>
}

export function BodyAR({openRooftop,onRooftopOpened,rooftopFavorite,onFavoriteRooftop,
  openPiano,onPianoOpened,pianoFavorite,onFavoritePiano}:{
  openRooftop:boolean;onRooftopOpened:()=>void;rooftopFavorite:boolean;onFavoriteRooftop:()=>void
  openPiano:boolean;onPianoOpened:()=>void;pianoFavorite:boolean;onFavoritePiano:()=>void
}){
  const [category,filter]=useState('All')
  const [selected,select]=useState<Exclude<(typeof activities)[number],{href:string}>>()
  const [run,setRun]=useState<{camera:boolean;rear:boolean}>()
  const [bowl,setBowl]=useState<BowlSettings>()
  const [piano,setPiano]=useState<{mode:PianoMode;camera:boolean;sound:PianoSound}>()
  const [sound,toggle]=useState(false)
  const [round,start]=useState<Round>()
  const [serial,next]=useReducer(v=>v+1,0)
  const [talk]=useState(voice)
  const app=useRef<HTMLDivElement>(null)
  const playArea=useRef<HTMLDivElement>(null)
  const rooftopTile=useRef<HTMLButtonElement>(null)
  const previous=useRef<HTMLButtonElement|null>(null)
  const playing=Boolean(run||round||bowl||piano)
  useEffect(()=>{
    if(!openRooftop)return
    previous.current=null
    filter('Challenge')
    select(rooftop)
    onRooftopOpened()
  },[openRooftop,onRooftopOpened])
  useEffect(()=>{
    if(!openPiano)return
    previous.current=null
    filter('Challenge')
    select(stepPiano)
    onPianoOpened()
  },[openPiano,onPianoOpened])
  useEffect(()=>()=>piano?.sound.dispose(),[piano])
  useEffect(()=>{
    if(!playing)return
    const playroom=app.current?.closest<HTMLElement>('.ps-app')
    if(playroom)playroom.inert=true
    playArea.current?.focus({preventScroll:true})
    return ()=>{
      if(playroom)playroom.inert=false
      endCameraFullscreen()
      talk.stop()
    }
  },[playing,talk])
  function close(){
    select(undefined)
    talk.stop()
    const source=previous.current??rooftopTile.current
    requestAnimationFrame(()=>source?.focus({preventScroll:true}))
  }
  function begin(camera:boolean){
    if(camera)startCameraFullscreen()
    select(undefined)
    talk.stop()
  }
  function play(options:Options){
    begin(options.camera)
    start(new Round({...options}));next()
  }
  function exit(){
    endCameraFullscreen()
    start(undefined)
    setRun(undefined)
    setBowl(undefined)
    setPiano(undefined)
    const source=previous.current??rooftopTile.current
    requestAnimationFrame(()=>source?.focus({preventScroll:true}))
  }
  return <div className="ps-body-ar" ref={app}>
    <div className="ps-body-ar-header">
      <h3>Body AR</h3>
      <button type="button" aria-label={sound?'Mute':'Read aloud'} className="ps-read" onClick={()=>{
        if(sound)talk.stop()
        else talk.speak('Choose a game. Play with your camera or use the buttons.')
        toggle(!sound)
      }}>{sound?<Volume2/>:<VolumeX/>}</button>
    </div>
    <div className="ps-body-ar-filters" role="group" aria-label="Filter Body AR activities">
      {groups.map(group=><button type="button" key={group} aria-pressed={group===category} onClick={()=>filter(group)}>{group}</button>)}
    </div>
    <div className="ps-grid">
      {activities.filter(a=>category==='All'||a.group===category).map(a=>{
        const label=<span className="ps-tile-label">{a.name}<small>{a.tip}</small></span>
        return <div className="ps-tile-wrap" key={a.id}>
          {'href' in a ? <a className="ps-tile ba-card" data-id={a.id} href={a.href}>
            <img className="ps-tile-picture" src={cloneStudioCover} alt="" width={640} height={376} loading="lazy"/>
            {label}
          </a> : <button type="button" className="ps-tile ba-card" data-id={a.id} ref={a.id==='rooftop'?rooftopTile:undefined}
            onClick={e=>{previous.current=e.currentTarget;select(a);if(sound)talk.speak(a.name+'. '+a.hint)}}>
            {a.id==='step-piano'?<img className="ps-tile-picture" src={pianoCover} alt=""/>:
              a.id==='rooftop'?<img className="ps-tile-picture" src={rooftopCover} alt=""/>:
              a.id==='bowling'?<img className="ps-tile-picture prism-tile-logo" src={prismLogo} alt=""/>:<Picture id={a.id}/>}
            {label}
          </button>}
          {a.id==='rooftop' && <button type="button" className="ps-tile-favorite" aria-label="Favorite Rooftop Rescue"
            aria-pressed={rooftopFavorite} onClick={onFavoriteRooftop}><Heart aria-hidden="true" size={22} fill={rooftopFavorite?'currentColor':'none'}/></button>}
          {a.id==='step-piano' && <button type="button" className="ps-tile-favorite" aria-label="Favorite Step Piano"
            aria-pressed={pianoFavorite} onClick={onFavoritePiano}><Heart aria-hidden="true" size={22} fill={pianoFavorite?'currentColor':'none'}/></button>}
        </div>
      })}
    </div>
    {selected?.id==='rooftop'?<Dialog label={rooftop.name} onClose={close}>
      <img className="ba-picture" src={rooftopCover} alt=""/>
      <section>
        <h2>{rooftop.name}</h2>
        <p>{rooftop.hint}</p>
        <PlayModes start={(camera,rear)=>{begin(camera);setRun({camera,rear})}}/>
      </section>
    </Dialog>:selected?.id==='step-piano'?<Dialog label={stepPiano.name} onClose={close}>
      <img className="ba-picture" src={pianoCover} alt=""/>
      <PianoSetup start={(mode,camera,sound)=>{begin(camera);setPiano({mode,camera,sound})}}/>
    </Dialog>:selected?.id==='bowling'?<Dialog label={bowling.name} onClose={close} className="prism-setup-dialog">
      <BowlSetup start={settings=>{begin(settings.camera);setBowl(settings)}}/>
    </Dialog>:selected && <Setup activity={selected} start={play} close={close}/>}
    {playing && createPortal(<div className="ba-ui ba-play" ref={playArea} tabIndex={-1}>
      {run && <RooftopSession {...run} sound={sound} exit={exit}/>}
      {piano && <StepPiano {...piano} exit={exit}/>}
      {bowl && <Suspense fallback={<div className="rr-loading">
        <button type="button" onClick={exit}>← Back</button><span role="status">Opening Prism Bowl…</span>
      </div>}><Bowling settings={bowl} exit={exit}/></Suspense>}
      {round && <Session key={serial} round={round} exit={exit} replay={level=>play({...round.options,
        level:level??round.options.level,variant:round.finished && level===undefined?(round.options.variant??0)+1:round.options.variant})}
        sound={sound} toggle={()=>toggle(!sound)}/>}
    </div>,document.getElementById('root')!)}
  </div>
}
