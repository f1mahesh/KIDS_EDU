import { useCallback, useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, Camera, Check, CircleHelp, Footprints, Keyboard, Music2, Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react'
import { RooftopCamera } from '../rooftop/camera'
import { StepTracker, type Note, type Point, type StepReading } from './steps'
import { keySets, letterKey, staffY, type Pitch } from './keys'
import { newPiano, phrases, playNote, type PianoMode } from './game'
import { PianoSound } from './sound'
import './piano.css'

export function PianoSetup({ start }: { start: (mode: PianoMode, camera: boolean, sound: PianoSound) => void }) {
  const [mode, setMode] = useState<PianoMode>('challenge')
  const [confirm, setConfirm] = useState(false)
  function begin(camera: boolean) {
    const sound = new PianoSound()
    sound.unlock()
    start(mode, camera, sound)
  }
  return <section className="sp-setup">
    <h2>Step Piano</h2>
    <p>Make music by lifting and landing your feet on five imaginary piano keys.</p>
    <fieldset><legend>Choose a game</legend>
      <button aria-pressed={mode === 'challenge'} onClick={() => setMode('challenge')}>Read the notes</button>
      <button aria-pressed={mode === 'free'} onClick={() => setMode('free')}>Free play</button>
    </fieldset>
    <p className="sp-setup-hint">{mode === 'challenge' ? 'Follow three short note patterns at your own pace.' : 'Explore the notes and make your own patterns.'}</p>
    {confirm ? <div className="sp-confirm" role="status">
      <strong>Ready for the camera?</strong>
      <p>Grown-ups, clear a small space. Place the camera far enough away to see the player from shoulders to feet. Video stays on this device.</p>
      <button className="ba-primary" onClick={() => begin(true)}><Camera size={19}/> Start camera</button>
      <button onClick={() => setConfirm(false)}>Back</button>
    </div> : <div className="sp-setup-actions">
      <button className="ba-primary" onClick={() => setConfirm(true)}><Camera size={19}/> Use camera</button>
      <button onClick={() => begin(false)}><Keyboard size={19}/> Use keys or touch</button>
    </div>}
  </section>
}

function Staff({ pitch }: { pitch: Pitch }) {
  const y = staffY(pitch)
  const ledger = y >= 92 ? Array.from({ length: Math.floor((y - 80) / 12) }, (_, i) => 92 + i * 12)
    : y <= 20 ? Array.from({ length: Math.floor((32 - y) / 12) }, (_, i) => 20 - i * 12) : []
  const down = y <= 56
  return <svg className="sp-staff" viewBox="0 0 166 116" role="img" aria-label={`${pitch.name} on the treble staff`}>
    <g stroke="currentColor" strokeWidth="1.6" opacity=".75">
      {[32, 44, 56, 68, 80].map(line => <path key={line} d={`M8 ${line}H158`}/>)}
      {ledger.map(line => <path key={line} d={`M104 ${line}h30`}/>)}
    </g>
    <path d="M40 96c-10 2-15-4-13-11 2-8 14-12 21-21 8-10 5-23-1-31-3 9-11 18-16 28-6 11-6 23 3 29 8 6 18 3 22-5 5-10-2-19-11-19-8 0-13 6-13 12 0 5 4 8 8 8m5-52 9 62c1 9-2 14-8 14-4 0-7-2-7-5" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"/>
    <ellipse cx="119" cy={y} rx="10" ry="6.5" transform={`rotate(-22 119 ${y})`} fill="#7150c8"/>
    <path d={down ? `M110 ${y+2}V${y+35}` : `M128 ${y-2}V${y-35}`} stroke="#7150c8" strokeWidth="3" strokeLinecap="round"/>
    {pitch.accidental && <text x="92" y={y+6} fontSize="23" fill="#7150c8" textAnchor="middle">{pitch.accidental === 'b' ? '♭' : '♯'}</text>}
  </svg>
}

function drawCamera(canvas: HTMLCanvasElement | null, points: readonly Point[] | undefined, tracker: StepTracker, pitches: Pitch[], active: readonly Note[]) {
  const ctx = canvas?.getContext('2d')
  if (!ctx || !canvas) return
  const { width: w, height: h } = canvas
  ctx.clearRect(0, 0, w, h)
  const guide = tracker.guide
  if (guide) {
    for (let i = 0; i < 5; i++) {
      const x = (guide.center + (i - 2) * guide.spacing) * w
      const width = guide.spacing * w
      const top = guide.top * h, height = (guide.bottom - guide.top) * h
      const on = active.includes(i as Note)
      ctx.fillStyle = on ? '#36ed8c99' : '#ffda6333'
      ctx.fillRect(x - width / 2, top, width, height)
      ctx.strokeStyle = on ? '#36ed8c' : '#ffe17c'; ctx.lineWidth = 4
      ctx.strokeRect(x - width / 2 + 2, top + 2, width - 4, height - 4)
      ctx.fillStyle = '#201947'; ctx.font = 'bold 18px sans-serif'; ctx.textAlign = 'center'
      ctx.fillText(pitches[i].name, x, top + 22)
    }
  }
  if (!points) return
  for (const [a, b] of [[11, 12], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]]) {
    const p = points[a], q = points[b]
    if (!p || !q || p.visibility < .55 || q.visibility < .55) continue
    ctx.strokeStyle = '#8fffe0'; ctx.lineWidth = 3; ctx.lineCap = 'round'
    ctx.beginPath(); ctx.moveTo((1-p.x)*w, p.y*h); ctx.lineTo((1-q.x)*w, q.y*h); ctx.stroke()
  }
}

type Props = { mode: PianoMode; camera: boolean; sound: PianoSound; exit: () => void }
function PianoDialog({ label, close, children }: { label: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return <dialog className="sp-modal" ref={ref} aria-label={label} onCancel={e => { e.preventDefault(); close() }}>{children}</dialog>
}

export default function StepPiano({ mode, camera: initialCamera, sound, exit }: Props) {
  const [game, setGame] = useState(() => newPiano(mode))
  const [keySet, setKeySet] = useState(0)
  const pitches = keySets[keySet].pitches
  const [camera, setCamera] = useState(initialCamera)
  const [paused, setPaused] = useState(false)
  const [help, setHelp] = useState(false)
  const [muted, setMuted] = useState(false)
  const [reading, setReading] = useState<StepReading>({ status: 'calibrating', progress: 0 })
  const [active, setActive] = useState<Note[]>([])
  const [demo, setDemo] = useState(false)
  const [error, setError] = useState('')
  const video = useRef<HTMLVideoElement>(null)
  const overlay = useRef<HTMLCanvasElement>(null)
  const tracker = useRef(new StepTracker())
  const timers = useRef<number[]>([])
  const demoUntil = useRef(0)
  const activeTimers = useRef(new Map<Note, number>())
  const lastFrame = useRef(0)
  const phrase = phrases[game.phrase]
  const target = game.complete ? undefined : phrase[game.index]

  const strike = useCallback((note: Note) => {
    if (paused || help || game.complete || performance.now() < demoUntil.current) return
    if (!muted) { sound.unlock(); sound.play(pitches[note]) }
    setActive(old => old.includes(note) ? old : [...old, note])
    window.clearTimeout(activeTimers.current.get(note))
    activeTimers.current.set(note, window.setTimeout(() => {
      setActive(old => old.filter(n => n !== note))
      activeTimers.current.delete(note)
    }, 260))
    setGame(g => playNote(g, note))
  }, [paused, help, game.complete, muted, sound, pitches])
  const onPose = useEffectEvent((points: Point[] | undefined) => {
    const now = performance.now()
    lastFrame.current = now
    const result = tracker.current.sample(points, now)
    drawCamera(overlay.current, points, tracker.current, pitches, active)
    setReading(old => old.status === result.status && Math.abs(old.progress - result.progress) < .08
      ? old : { status: result.status, progress: result.progress })
    result.steps?.forEach(strike)
  })
  const failed = useEffectEvent(() => {
    setCamera(false)
    setError('Camera unavailable. You can keep playing with the keys.')
  })

  useEffect(() => {
    if (!camera || paused || help || game.complete) return
    tracker.current = new StepTracker()
    setReading({ status: 'calibrating', progress: 0 })
    lastFrame.current = performance.now()
    const session = new RooftopCamera(video.current!, () => {}, failed, onPose)
    void session.open(false)
    const watch = window.setInterval(() => {
      if (performance.now() - lastFrame.current > 250) {
        const result = tracker.current.sample(undefined, performance.now())
        if (result.status === 'lost') setReading({ status: 'lost', progress: 0 })
      }
    }, 200)
    return () => { window.clearInterval(watch); session.close() }
  }, [camera, paused, help, game.complete])

  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (document.querySelector('dialog[open]')) return
      if (e.repeat || e.altKey || e.ctrlKey || e.metaKey || (e.target instanceof HTMLElement &&
          ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName))) return
      const letter = e.key.toUpperCase()
      const n = /^[1-5]$/.test(letter) ? Number(letter) - 1 as Note : letterKey(keySet, letter)
      if (n !== undefined) { e.preventDefault(); strike(n as Note) }
      if (e.key === 'Escape') {
        timers.current.forEach(window.clearTimeout)
        timers.current = []; demoUntil.current = 0
        sound.stop(); setDemo(false); setActive([]); setPaused(true)
      }
    }
    function hide() { if (document.hidden) setPaused(true) }
    window.addEventListener('keydown', key)
    document.addEventListener('visibilitychange', hide)
    return () => { window.removeEventListener('keydown', key); document.removeEventListener('visibilitychange', hide) }
  }, [strike, sound, keySet])

  useEffect(() => () => {
    timers.current.forEach(window.clearTimeout)
    activeTimers.current.forEach(window.clearTimeout)
    sound.stop()
  }, [sound])

  function stopDemo() {
    timers.current.forEach(window.clearTimeout)
    timers.current = []
    demoUntil.current = 0
    activeTimers.current.forEach(window.clearTimeout); activeTimers.current.clear()
    setDemo(false); setActive([]); sound.stop()
  }
  function preview() {
    stopDemo()
    const remaining = phrase.slice(game.index)
    if (!remaining.length) return
    setDemo(true)
    demoUntil.current = performance.now() + remaining.length * 550 + 150
    remaining.forEach((note, i) => {
      if (!muted) { sound.unlock(); sound.play(pitches[note], i * .55) }
      timers.current.push(window.setTimeout(() => setActive([note]), i * 550))
    })
    timers.current.push(window.setTimeout(() => { setDemo(false); setActive([]) }, remaining.length * 550 + 150))
  }
  function restart() {
    stopDemo(); setGame(newPiano(mode)); setPaused(false); setHelp(false); setError('')
    tracker.current = new StepTracker()
  }
  function changeKeys(value: number) {
    stopDemo()
    setKeySet(value)
    setGame(newPiano(mode))
  }
  function togglePause() { stopDemo(); setPaused(p => !p) }
  function switchCamera() {
    stopDemo(); setError('')
    if (camera) setCamera(false)
    else { setPaused(true); setHelp(true) }
  }
  function calibrate() {
    tracker.current = new StepTracker()
    setReading({ status: 'calibrating', progress: 0 })
    // Reopen the camera so its frame callback uses the new calibration.
    setPaused(true)
  }

  return <main className="sp-game" aria-label="Step Piano">
    <header className="sp-header">
      <button aria-label="All activities" onClick={exit}><ArrowLeft/></button>
      <div><span className="sp-eyebrow">Music studio</span><h1>Step Piano</h1></div>
      <div className="sp-header-tools">
        <button aria-label={muted ? 'Turn sound on' : 'Mute sound'} aria-pressed={muted} onClick={() => {
          stopDemo(); if (muted) sound.unlock(); setMuted(!muted)
        }}>{muted ? <VolumeX/> : <Volume2/>}</button>
        <button aria-label="Help" onClick={() => { stopDemo(); setHelp(true) }}><CircleHelp/></button>
        <button aria-label={paused ? 'Resume' : 'Pause'} onClick={togglePause}>{paused ? <Play/> : <Pause/>}</button>
      </div>
    </header>
    <div className="sp-layout">
      <section className="sp-score" aria-label="Music board">
        <div className="sp-score-head"><span className="sp-eyebrow">{mode === 'free' ? 'Free play' : `Phrase ${Math.min(game.phrase + 1, phrases.length)} of ${phrases.length}`}</span>
          <strong>{game.complete ? 'Concert complete!' : mode === 'free' ? 'Make your own music' : `Play ${pitches[target!].name}`}</strong>
        </div>
        {mode === 'challenge' && !game.complete && <>
          <Staff pitch={pitches[target!]}/>
          <ol className="sp-phrase" aria-label="Note pattern">{phrase.map((n, i) => <li key={i}
            aria-current={i === game.index ? 'step' : undefined} data-done={i < game.index}>{i < game.index ? <Check size={16}/> : pitches[n].name}</li>)}</ol>
        </>}
        {mode === 'free' && <div className="sp-free-art"><Music2 size={48}/><span>{game.played} notes played</span></div>}
        <div className="sp-feedback" role="status">{game.feedback || (mode === 'free' ? 'Choose any key.' : 'Follow the highlighted note.')}</div>
        {mode === 'challenge' && !game.complete && <button className="sp-listen" disabled={demo || paused || help} onClick={preview}><Volume2 size={18}/> Hear pattern</button>}
      </section>
      <section className="sp-stage" aria-label="Piano keyboard">
        <div className="sp-stage-top"><span><Footprints size={19}/> Step or tap</span>
          <label className="sp-key-select">Key set <select value={keySet} onChange={e => changeKeys(Number(e.target.value))}>
            {keySets.map((set, i) => <option key={set.name} value={i}>{set.name}</option>)}
          </select></label></div>
        <div className="sp-keys">
          {pitches.slice(0, -1).map((p, i) => pitches[i+1].midi - p.midi === 2 && [1,3,6,8,10].includes((p.midi+1)%12)
            ? <span className="sp-black" key={i} style={{ left: `${(i + 1) * 20}%` }} aria-hidden="true"/> : null)}
          {pitches.map(({ name }, i) => <button key={i} className={`sp-key sp-key-${i}`} data-active={active.includes(i as Note)}
            data-target={mode === 'challenge' && target === i} aria-label={`${name} piano key, keyboard ${i + 1}`}
            disabled={paused || help || game.complete} onClick={() => strike(i as Note)}>
            <span className="sp-key-note">{name}</span><span className="sp-key-pad"><Footprints size={24}/></span>
            <small>{i + 1} · {name}</small>
          </button>)}
        </div>
        <div className="sp-stage-bottom"><Keyboard size={18}/> Keys 1–5 or {pitches.map(p => p.name).join(', ')}</div>
      </section>
      {camera && <section className="sp-camera" aria-label="Live camera preview">
        <div className="sp-video"><video ref={video} playsInline muted autoPlay/><canvas ref={overlay} width={640} height={480}/></div>
        <div role="status">{reading.status === 'calibrating' ? 'Stand still with shoulders and feet visible.' : reading.status === 'lost' ? 'Move back into view to continue.' : 'Move either foot into a gold square to play. Both feet can play together.'}</div>
        {reading.status === 'calibrating' && <progress max={1} value={reading.progress} aria-label="Calibration progress"/>}
      </section>}
    </div>
    <footer className="sp-footer">
      {error && <span role="status">{error}</span>}
      <button onClick={switchCamera}>{camera ? <Keyboard size={19}/> : <Camera size={19}/>} {camera ? 'Use keys' : 'Use camera'}</button>
      {camera && <button onClick={calibrate}><RotateCcw size={18}/> Recalibrate</button>}
      <button onClick={restart}><RotateCcw size={18}/> Restart</button>
    </footer>
    {(paused || help || game.complete) && <PianoDialog label={game.complete ? 'Concert complete' : help ? 'Piano help' : 'Paused'}
      close={() => { if (game.complete) exit(); else { setHelp(false); setPaused(false) } }}>
        <h2>{game.complete ? 'Concert complete!' : help ? 'How to play' : 'Paused'}</h2>
        {game.complete ? <><p>You played all three patterns.</p><button className="ba-primary" onClick={restart}>Play again</button><button onClick={exit}>All activities</button></> : help ? <>
          <p>Stand in a clear space facing the camera. Keep your shoulders and feet visible while the keys calibrate.</p>
          <p>Move a foot anywhere inside a gold square to play its note. Leave the square and enter again to repeat. Both feet can play different squares together. Video stays on this device. You can also tap the keys or use 1–5.</p>
          {!camera && <button className="ba-primary" onClick={() => { setCamera(true); setHelp(false); setPaused(false) }}>Start camera</button>}
          <button onClick={() => { setHelp(false); setPaused(false) }}>Continue</button>
        </> : <><button className="ba-primary" onClick={() => setPaused(false)}>Resume</button>
          <button onClick={restart}>Restart</button><button onClick={exit}>All activities</button></>}
    </PianoDialog>}
  </main>
}
