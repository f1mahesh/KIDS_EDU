import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { ArrowLeft, Camera, CameraOff, CircleHelp, Crosshair, Hand, Pause, Play, RotateCcw, Sparkles, Volume2, VolumeX } from 'lucide-react'
import { endCameraFullscreen, startCameraFullscreen } from '../components/playFullscreen'
import { arenaHeight, arenaWidth, paintArena, paintPlay, palettes } from './arena'
import { BowlCamera, showPose } from './camera'
import { clamp, deck, Delivery, laneX, rack, type Shot } from './lane'
import { MotionBowler, PalmHold, palmHoldGapMs, palmHoldMs, restingPower, type Hand as TrackedHand, type MotionStatus, type Point } from './motion'
import { bowlerHands, bowlerLockMs, StandingBowler } from './standing'
import { BowlerAvatar, bowlerLooks, type BowlerLook } from './avatar'
import { BowlingSteps } from './Guide'
import { BowlingAudio, defaultBowlingSound, unlockBowlingAudio } from './audio'
import { ballMark, type Scorecard } from './scoring'
import { BowlingTurns, defaultLook, scoreTotal, type Turn } from './turns'
import type { BowlSettings } from './Setup'
import { Coach, type RollSummary } from './Coach'
import prismLogo from './prism-bowl.png'
import './bowling.css'

const cues: Record<MotionStatus, { title: string; detail: string; step: number }> = {
  frame: { title: 'Stand in the square', detail: 'Face the camera. For a close laptop view, choose Upper body below.', step: 0 },
  center: { title: 'Setting your center', detail: 'Stand still inside the square for a moment.', step: 0 },
  hand: { title: 'Raise a hand', detail: 'Keep either hand in view beside your body.', step: 1 },
  ready: { title: 'Close your fist', detail: 'Close your hand and hold it briefly until you see Ball held.', step: 1 },
  grabbing: { title: 'Fist seen', detail: 'Hold it there for a moment.', step: 1 },
  held: { title: 'Ball held', detail: 'Lean to aim, then swing with your fist closed.', step: 2 },
  release: { title: 'Open your palm', detail: 'Open the same hand toward the camera to roll.', step: 2 },
  swing: { title: 'Swing before opening', detail: 'Close your fist, swing, then open your palm.', step: 2 },
  lost: { title: 'Keep your arm in view', detail: 'Stay inside the square with your bowling hand visible.', step: 2 }
}
const ballHeld = (state: string) => state === 'held' || state === 'release' || state === 'swing'
type Phase = 'ready' | 'rolling' | 'result' | 'done'
type CameraState = MotionStatus | 'loading' | 'reconnecting' | 'error' | 'off'

function ordinaryShot(aim: number, power: number): Shot {
  return { start: aim * .53, target: aim, power, hook: 0 }
}

function Scoreboard({ game }: { game: Scorecard }) {
  const totals = game.totals()
  return <div className="prism-scoreboard" role="group" aria-label="Scorecard" data-frames={game.length}>
    {game.frames.map((balls, index) => <div key={index} aria-current={game.frame === index ? 'step' : undefined} className="prism-frame">
      <span aria-label={`Frame ${index + 1}`}>{index + 1}</span>
      <div className="prism-marks">{Array.from({ length: index === game.length - 1 ? 3 : 2 }, (_, ball) => (
        <b key={ball} aria-label={balls[ball] === undefined ? undefined : `Ball ${ball + 1}, ${balls[ball]} pins`}>
          {balls[ball] === undefined ? '·' : ballMark(balls[ball], ball, balls)}
        </b>
      ))}</div>
      <strong aria-label={totals[index] === null ? undefined : `Running total ${totals[index]}`}>{totals[index] ?? '–'}</strong>
    </div>)}
  </div>
}

export default function Bowling({ settings, exit }: {
  settings: BowlSettings; exit: () => void
}) {
  const [match] = useState(() => new BowlingTurns(settings.frames, settings.players.length))
  const [turn, setTurn] = useState(match.turn)
  const [motion] = useState(() => new MotionBowler())
  const [standing] = useState(() => new StandingBowler())
  const [palm] = useState(() => new PalmHold())
  const [avatar] = useState(() => new BowlerAvatar())
  const [audio] = useState(() => new BowlingAudio())
  const [lane] = useState(() => ({
    pins: rack(), shot: ordinaryShot(0, .72), phase: 'ready' as Phase, roll: undefined as Delivery | undefined,
    nextRack: false, resultTime: 0, dirty: true, input: 'buttons' as RollSummary['input']
  }))
  const [phase, setPhase] = useState<Phase>('ready')
  const [result, setResult] = useState('')
  const [summary, setSummary] = useState<RollSummary>()
  const [cameraMode, setCameraMode] = useState(settings.camera)
  const [rear, setRear] = useState(settings.rear)
  const [zoom, setZoom] = useState(1)
  const [closeView, setCloseView] = useState(() => !settings.rear && window.matchMedia('(pointer: fine) and (min-width: 800px)').matches)
  const [looks, setLooks] = useState(() => settings.players.map(defaultLook))
  const [hold, setHold] = useState(0)
  const [cameraState, setCameraState] = useState<CameraState>(settings.camera ? 'loading' : 'off')
  const [cameraError, setCameraError] = useState('')
  const [aim, setAim] = useState(0)
  const [power, setPower] = useState(72)
  const [sound, setSound] = useState(defaultBowlingSound)
  const [overlay, setOverlay] = useState<'pause' | 'coach' | 'guide'>()
  const [coachFile, setCoachFile] = useState<File>()
  const [cameraAttempt, setCameraAttempt] = useState({ recovery: false })
  const [cameraSuspended, setCameraSuspended] = useState(false)
  const look = looks[turn.player]
  const preferences = useRef({ sound, overlay, cameraMode, aim, power, look, zoom: rear ? zoom : 1, closeView })
  preferences.current = { sound, overlay, cameraMode, aim, power, look, zoom: rear ? zoom : 1, closeView }
  const screen = useRef<HTMLCanvasElement>(null)
  const view = useRef<HTMLCanvasElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const camera = useRef<BowlCamera>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const popup = useRef<HTMLDialogElement>(null)
  const lastFocus = useRef<HTMLElement | null>(null)
  const startButton = useRef<HTMLButtonElement>(null)
  const turnHeading = useRef<HTMLHeadingElement>(null)
  const rollAction = useRef<(shot: Shot) => void>(() => {})

  function roll(shot: Shot) {
    if (lane.phase !== 'ready' || preferences.current.overlay || !match.canRoll) return
    lane.shot = shot
    lane.input = preferences.current.cameraMode ? 'camera' : 'buttons'
    lane.roll = new Delivery(lane.pins, shot, settings.bumpers)
    lane.phase = 'rolling'
    setPhase('rolling')
    if (preferences.current.sound) audio.release(shot)
  }
  rollAction.current = roll

  const showTurn = useCallback((next: Turn) => {
    palm.reset()
    motion.recenter()
    standing.reset()
    avatar.clear()
    lane.shot = ordinaryShot(0, preferences.current.cameraMode ? restingPower : .72)
    lane.dirty = true
    setAim(0)
    setPower(72)
    setHold(0)
    setTurn(next)
  }, [avatar, lane, motion, palm, standing])

  const startMatch = useCallback(() => {
    if (lane.phase === 'ready' && !preferences.current.overlay && match.awaitingStart) {
      showTurn(match.start())
    }
  }, [lane, match, showTurn])

  const stopCamera = () => {
    camera.current?.dispose()
    camera.current = null
    motion.cancelGrip()
    palm.reset()
    setHold(0)
    avatar.clear()
    lane.dirty = true
  }

  function switchCamera(on: boolean) {
    if (!on) {
      stopCamera()
      endCameraFullscreen()
      setCameraState('off')
    } else {
      startCameraFullscreen()
      setCameraError('')
      setCameraState('loading')
    }
    setCameraMode(on)
    if (lane.phase === 'ready') {
      lane.shot = ordinaryShot(aim / 100, power / 100)
      lane.dirty = true
    }
  }

  function recenter() {
    standing.reset()
    motion.recenter()
    palm.reset()
    setHold(0)
    setCameraState('frame')
  }

  function show(which: 'pause' | 'coach' | 'guide') {
    lastFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    stopCamera()
    audio.stop()
    setOverlay(which)
  }

  function closeOverlay() {
    if (cameraMode && phase !== 'done') setCameraState('loading')
    setOverlay(undefined)
    requestAnimationFrame(() => (lastFocus.current?.isConnected ? lastFocus.current : turnHeading.current ?? heading.current)?.focus())
  }

  function reset() {
    audio.stop()
    Object.assign(lane, { pins: rack(), roll: undefined, phase: 'ready', dirty: true })
    showTurn(match.reset())
    setPhase('ready')
    setResult('')
    setSummary(undefined)
    if (overlay) closeOverlay()
    if (cameraMode) setCameraState('loading')
  }

  function skipPractice() {
    if (lane.phase !== 'ready' || turn.stage !== 'practice') return
    match.roll(0)
    showTurn(match.settle())
  }

  function aimWithButtons(nextAim: number, nextPower = power) {
    const value = clamp(nextAim, -125, 125)
    setAim(value)
    setPower(nextPower)
    if (lane.phase === 'ready') {
      lane.shot = ordinaryShot(value / 100, nextPower / 100)
      lane.dirty = true
    }
  }

  function laneKeys(event: KeyboardEvent<HTMLCanvasElement>) {
    if (cameraMode || phase !== 'ready' || overlay || !match.canRoll) return
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault()
      aimWithButtons(aim + (event.key === 'ArrowLeft' ? -8 : 8))
    } else if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault()
      roll(lane.shot)
    }
  }

  useEffect(() => { heading.current?.focus() }, [])
  useEffect(() => {
    if (!preferences.current.overlay) (startButton.current ?? turnHeading.current)?.focus({ preventScroll: true })
  }, [turn])
  useEffect(() => {
    if (!overlay) return
    const modal = popup.current!
    modal.showModal()
    return () => modal.close()
  }, [overlay])
  useEffect(() => {
    const pause = () => {
      camera.current?.dispose()
      camera.current = null
      motion.cancelGrip()
      palm.reset()
      setHold(0)
      avatar.clear()
      audio.stop()
      lane.dirty = true
      setOverlay(current => current ?? 'pause')
    }
    const suspend = () => {
      if (!camera.current) return
      camera.current.dispose()
      camera.current = null
      motion.cancelGrip()
      palm.reset()
      setHold(0)
      avatar.clear()
      lane.dirty = true
      setCameraState('reconnecting')
      setCameraSuspended(true)
    }
    const resume = () => { if (!document.hidden) setCameraSuspended(false) }
    const visibility = () => { if (document.hidden) suspend(); else resume() }
    const keydown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape' || preferences.current.overlay || document.fullscreenElement) return
      pause()
    }
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('pagehide', suspend)
    window.addEventListener('pageshow', resume)
    window.addEventListener('keydown', keydown)
    return () => {
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('pagehide', suspend)
      window.removeEventListener('pageshow', resume)
      window.removeEventListener('keydown', keydown)
      audio.stop()
    }
  }, [audio, avatar, lane, motion, palm])

  const finished = phase === 'done'
  useEffect(() => {
    if (!cameraMode || overlay || finished || cameraSuspended) return
    let active = true
    let frame = 0
    let lastCapture = -Infinity
    let lastTrackingResult = -Infinity
    let lastPose = -Infinity
    let lastCueAt = -Infinity
    let startedAt = 0
    let points: Point[] = []
    let hand: TrackedHand | undefined
    let held = false
    let previewTime = -1
    let previewPaintedAt = -Infinity
    let previewZoom = preferences.current.zoom
    let frameWidth = 0
    let frameHeight = 0
    let framingChangedAt = -Infinity
    let upperBody = preferences.current.closeView
    motion.recenter()
    standing.reset()
    const fail = (message: string, canRetry = false) => {
      if (!active || camera.current !== tracker) return
      cancelAnimationFrame(frame)
      tracker.dispose()
      camera.current = null
      motion.cancelGrip()
      palm.reset()
      setHold(0)
      avatar.clear()
      lane.dirty = true
      if (canRetry && !cameraAttempt.recovery && !document.hidden) {
        setCameraState('reconnecting')
        setCameraAttempt({ recovery: true })
        return
      }
      endCameraFullscreen()
      setCameraError(message)
      setCameraState('error')
    }
    const element = video.current!
    const tracker = new BowlCamera(element,
      () => fail('The camera disconnected. Retry the current camera or use buttons.', true), cameraAttempt.recovery)
    camera.current = tracker
    const read = (now: number) => {
      if (!active || camera.current !== tracker || document.hidden) return
      try {
        const level = preferences.current.zoom
        if (element.videoWidth !== frameWidth || element.videoHeight !== frameHeight || upperBody !== preferences.current.closeView) {
          frameWidth = element.videoWidth
          frameHeight = element.videoHeight
          upperBody = preferences.current.closeView
          framingChangedAt = now
          standing.reset()
          motion.recenter()
          palm.reset()
          setHold(0)
          lastPose = lastCueAt = -Infinity
          previewTime = -1
        }
        if (level !== previewZoom) {
          previewTime = -1
          previewZoom = level
        }
        const detection = tracker.read(now)
        if (detection) lastTrackingResult = now
        if (now - Math.max(lastTrackingResult, startedAt) > 5500) {
          fail('The camera stopped sending tracking frames. Retry the current camera or use buttons.', true)
          return
        }
        if (detection?.capturedAt !== undefined && detection.capturedAt >= framingChangedAt && now - detection.capturedAt < 500) {
          lastCapture = now
          const selected = standing.read(detection.landmarks, detection.capturedAt, element.videoWidth, element.videoHeight,
            upperBody)
          if (selected?.fresh) {
            motion.recenter()
            palm.reset()
          }
          const observed = selected?.points ?? []
          const recognized = detection.gestures
          const hands = bowlerHands(observed, (recognized?.landmarks ?? []).flatMap((hand, index) => {
            const label = recognized?.gestures[index]?.[0]
            const side = recognized?.handedness?.[index]?.[0] ?? recognized?.handednesses?.[index]?.[0]
            return hand[0] ? [{ wrist: hand[0], points: hand, name: label?.categoryName ?? '', score: label?.score ?? 0,
              side: side && side.score >= .80 ? side.categoryName : undefined }] : []
          }), detection.landmarks, motion.trackedGrip(detection.capturedAt))
          const awaitingStart = match.awaitingStart
          const launched = motion.read(observed, hands, detection.capturedAt, lane.phase === 'ready' && match.canRoll)
          if (launched) rollAction.current(launched)
          else if (lane.phase === 'ready') lane.shot = motion.prediction ?? ordinaryShot(motion.aim, restingPower)
          if (awaitingStart) {
            const elapsed = palm.read(observed, hands, detection.capturedAt)
            setHold(Math.floor(elapsed / 100) * 100)
            if (elapsed === palmHoldMs) startMatch()
          }
          if (selected) {
            lastPose = now
            points = observed
            const grip = motion.trackedGrip(detection.capturedAt)
            held = ballHeld(motion.status) || !!grip
            hand = awaitingStart ? palm.hand : motion.hand ?? grip
            avatar.read(points, hand, held, element.videoWidth / Math.max(1, element.videoHeight))
            lane.dirty = true
          }
          const stableCue = selected && motion.status !== 'lost' && motion.status !== 'hand'
          if (stableCue) lastCueAt = now
          if (stableCue || now - lastCueAt > 240) setCameraState(motion.status)
        }
        if (lastCapture !== -Infinity && now - lastCapture > bowlerLockMs) {
          motion.cancelGrip()
          setCameraState('frame')
        }
        // Keep the last drawing during a short dropout. Only current observations feed input.
        if (points.length && now - lastPose > bowlerLockMs) {
          points = []
          hand = undefined
          held = false
          previewTime = -1
          avatar.clear()
          lane.dirty = true
        }
        if (match.awaitingStart && now - Math.max(lastCapture, startedAt) > palmHoldGapMs) {
          palm.reset()
          setHold(0)
        }
        if (element.readyState >= 2 && (previewTime === -1 || now - previewPaintedAt >= 42) &&
          (previewTime !== element.currentTime || detection)) {
          showPose(view.current!, element, points, hand, held, level, upperBody)
          previewTime = element.currentTime
          previewPaintedAt = now
        }
        frame = requestAnimationFrame(read)
      } catch {
        fail('Tracking could not recover. Retry the current camera or use buttons.', true)
      }
    }
    queueMicrotask(async () => {
      if (!active) return
      try {
        await tracker.start(rear)
        if (!active || camera.current !== tracker) return
        startedAt = performance.now()
        frame = requestAnimationFrame(read)
      } catch (error) {
        if (error instanceof DOMException && error.name === 'NotAllowedError') {
          fail('Camera permission is off. Allow camera access in your browser or play with buttons.')
        } else if (!window.isSecureContext) {
          fail('Open PlaySpark over HTTPS or on localhost to use your camera.')
        } else if (error instanceof DOMException && ['NotFoundError', 'OverconstrainedError'].includes(error.name)) {
          fail('The selected camera is unavailable. Try another camera or use buttons.')
        } else {
          fail('The camera or tracking models could not start. Retry the current camera or use buttons.', true)
        }
      }
    })
    return () => {
      active = false
      cancelAnimationFrame(frame)
      tracker.dispose()
      if (camera.current === tracker) camera.current = null
    }
  }, [cameraMode, overlay, finished, cameraAttempt, cameraSuspended, rear, avatar, startMatch, lane, match, motion, palm, standing])

  useEffect(() => {
    const canvas = screen.current!
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const backdrop = document.createElement('canvas')
    const background = backdrop.getContext('2d')!
    const colors = palettes[settings.theme]
    function resize() {
      const density = Math.min(devicePixelRatio || 1, 2)
      canvas.width = backdrop.width = Math.max(1, Math.round(canvas.clientWidth * density))
      canvas.height = backdrop.height = Math.max(1, Math.round(canvas.clientHeight * density))
      background.setTransform(canvas.width / arenaWidth, 0, 0, canvas.height / arenaHeight, 0, 0)
      paintArena(background, colors, settings.bumpers)
      lane.dirty = true
    }
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    resize()
    let frame = 0
    let previous = performance.now()
    function draw(now: number) {
      const dt = Math.min(.055, (now - previous) / 1000)
      previous = now
      const delivery = lane.roll
      const playing = !document.hidden && !preferences.current.overlay
      if (playing && delivery && lane.phase === 'rolling') {
        const wasHit = delivery.hit, wasGutter = delivery.gutter
        delivery.advance(dt)
        lane.dirty = true
        if (preferences.current.sound) {
          if (!wasHit && delivery.hit) audio.impact(delivery.x, lane.shot.power)
          if (!wasGutter && delivery.gutter) audio.gutter(delivery.x)
          audio.follow(delivery, lane.shot.power)
        }
        if (delivery.done) {
          const { knocked, gutter } = delivery
          const scored = match.roll(knocked)
          if (gutter) setResult('Gutter ball')
          else if (scored.result === 'strike') setResult('Strike!')
          else if (scored.result === 'spare') setResult('Spare!')
          else setResult(knocked === 1 ? '1 pin down' : `${knocked} pins down`)
          if (scored.scored) setSummary({ pins: knocked, gutter, power: lane.shot.power, target: laneX(lane.shot, deck, settings.bumpers),
            hook: lane.shot.hook, input: lane.input })
          lane.nextRack = scored.rerack
          lane.resultTime = .85
          lane.phase = 'result'
          setPhase('result')
        }
      }
      if (playing && lane.phase === 'result') lane.resultTime -= dt
      if (lane.phase === 'result' && lane.resultTime <= 0) {
        lane.roll = undefined
        lane.pins = lane.nextRack ? rack() : lane.pins.filter(pin => !pin.fall)
        const controls = preferences.current
        if (!controls.cameraMode) lane.shot = ordinaryShot(controls.aim / 100, controls.power / 100)
        const previousTurn = match.turn
        const next = match.settle()
        lane.phase = next.stage === 'done' ? 'done' : 'ready'
        lane.dirty = true
        setPhase(lane.phase)
        if (next !== previousTurn) showTurn(next)
        if (next.stage === 'done') endCameraFullscreen()
      }
      if (lane.dirty) {
        const art = ctx!
        art.setTransform(1, 0, 0, 1, 0, 0)
        art.drawImage(backdrop, 0, 0)
        art.setTransform(canvas.width / arenaWidth, 0, 0, canvas.height / arenaHeight, 0, 0)
        paintPlay(art, colors, lane.pins, lane.shot, lane.roll, settings.bumpers, lane.phase === 'ready' && match.canRoll)
        if (preferences.current.cameraMode) avatar.paint(art, preferences.current.look, colors.ball)
        lane.dirty = false
      }
      frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => { cancelAnimationFrame(frame); observer.disconnect() }
  }, [audio, avatar, lane, match, settings, showTurn])

  const player = settings.players[turn.player]
  const game = match.scores[turn.player]
  const total = scoreTotal(game)
  const practice = turn.stage === 'practice'
  const inMatch = turn.stage === 'match'
  const startGate = turn.stage === 'start'
  const currentFrame = Math.min(game.frame + 1, game.length)
  const ballNumber = Math.min((game.frames[currentFrame - 1]?.length ?? 0) + 1, currentFrame === game.length ? 3 : 2)
  const hasCameraView = cameraMode && !['off', 'error'].includes(cameraState) && !finished
  const cameraConnecting = cameraState === 'loading' || cameraState === 'reconnecting'
  const cameraConnectionLabel = cameraState === 'reconnecting' ? 'Reconnecting camera…' : 'Starting camera…'
  const canRoll = !cameraMode && phase === 'ready' && match.canRoll
  const cue = cameraState in cues ? cues[cameraState as MotionStatus] : undefined
  const guideStep = phase !== 'ready' ? 2 : cue?.step ?? 0
  const turnSummary = <div className="prism-turn-strip" aria-live="polite">
    <h2 ref={turnHeading} tabIndex={-1} title={inMatch ? player.name : undefined}>
      {finished ? 'Final scores' : startGate ? 'Ready to start' : `${player.name}’s turn`}
    </h2>
    {practice && <span>Practice {turn.player + 1} of {settings.players.length}</span>}
    {startGate && <span>{player.name} bowls first</span>}
    {inMatch && <span>Score <b>{total}</b> · Ball {ballNumber}</span>}
  </div>
  const roster = (finished || settings.players.length > 1) && <ol className="prism-roster" aria-label="Player scores">
    {settings.players.map((bowler, index) => <li key={index} aria-current={inMatch && index === turn.player ? 'true' : undefined}>
      <span title={bowler.name}>{bowler.name}</span><strong>{scoreTotal(match.scores[index])}</strong>
    </li>)}
  </ol>
  const exitButton = <button type="button" className="prism-icon" onClick={exit} aria-label="All activities" title="All activities"><ArrowLeft size={20}/></button>
  const soundLabel = sound ? 'Mute game sounds' : 'Enable game sounds'
  const tools = <>
    <button type="button" className="prism-icon" onClick={() => show('guide')} aria-label="How to play" title="How to play"><CircleHelp size={20}/></button>
    <button type="button" className="prism-icon" onClick={() => {
      if (sound) audio.stop()
      else unlockBowlingAudio()
      setSound(!sound)
    }} aria-label={soundLabel} title={soundLabel}>{sound ? <Volume2 size={20}/> : <VolumeX size={20}/>}</button>
    <button type="button" className="prism-icon" onClick={() => show('pause')} aria-label="Pause game" title="Pause game"><Pause size={19}/></button>
  </>

  return <main className="prism" aria-label="Prism Bowl" data-theme={settings.theme} data-game="bowling" data-phase={phase} data-turn={turn.stage}>
    {inMatch ? <header className="prism-match-header">
      {turnSummary}
      <Scoreboard game={game}/>
      <div className="prism-match-tools" aria-label="Game actions" role="group">
        {exitButton}
        {tools}
        {summary && <button type="button" className="prism-icon prism-coach-open" disabled={phase === 'rolling'}
          aria-label="Explain last roll" title="Explain last roll" onClick={() => show('coach')}><Sparkles size={19}/></button>}
      </div>
      {roster}
    </header> : <>
      <header className="prism-top">
        {exitButton}
        <div className="prism-brand">
          <img className="prism-logo" src={prismLogo} alt="" width={56} height={56}/>
          <div className="prism-title"><h1 ref={heading} tabIndex={-1}>Prism Bowl</h1><span>{settings.theme} Lane</span></div>
        </div>
        {tools}
      </header>
      {turnSummary}
    </>}

    <div className="prism-layout" data-camera={cameraMode && !finished}>
      <div className="prism-lane">
        <div className="prism-stage">
          <canvas ref={screen} tabIndex={canRoll ? 0 : -1} onKeyDown={laneKeys}
            aria-label="Bowling lane. In button mode, use the arrow keys to aim and Space to roll."/>
          <div className="prism-lane-tag"><span/>{settings.bumpers ? 'Bumpers on' : 'Bumpers off'}</div>
          {hasCameraView && ballHeld(cameraState) && phase === 'ready' && !startGate &&
            <div className="prism-held-tag">{cameraState === 'release' ? 'Open your palm' : 'Ball held'}</div>}
          <div className="prism-callout" aria-live="polite">
            {finished ? <strong>Game complete!</strong> : phase === 'result' ? <strong key={result}>{result}</strong> :
              phase === 'rolling' ? <span>Ball rolling</span> : null}
          </div>
        </div>
        {finished && roster}
      </div>

      <aside className="prism-panel" aria-label="Lane controls">
        {finished ? <div className="prism-controls"><h2>{settings.players.length === 1 ? `Final score ${total}` : 'Game complete'}</h2>
          <button type="button" className="prism-primary" onClick={reset}><RotateCcw size={20}/> Play again</button></div> :
          <div className="prism-controls" data-control-mode={hasCameraView ? 'camera' : cameraMode ? 'error' : 'buttons'}>
            {!startGate && !inMatch && <h2>{practice ? 'Practice roll' : 'Aim your roll'}</h2>}
            {hasCameraView && !startGate && !inMatch && <BowlingSteps current={guideStep}/>}
            <div className="prism-preview" hidden={!hasCameraView}>
              <video ref={video} muted playsInline autoPlay aria-hidden="true"/>
              <canvas ref={view} role="img" aria-label="Mirrored camera preview with a standing square and body tracking"/>
              {cameraConnecting && <span>{cameraConnectionLabel}</span>}
            </div>
            {cameraState === 'error' && <p className="prism-cue" role="status">{cameraError}</p>}
            {startGate ? <div className="prism-gate">
              {hasCameraView && <div className="prism-hold">
                {cameraState === 'frame' && <p>Stand inside the square with both feet visible.</p>}
                <label htmlFor="prism-palm-hold"><Hand aria-hidden="true" size={17}/> Hold an open palm for 3 seconds</label>
                <progress id="prism-palm-hold" value={hold} max={palmHoldMs}/>
              </div>}
              <button ref={startButton} type="button" className="prism-primary" onClick={startMatch}><Play size={18}/> Start Game</button>
              <button type="button" onClick={() => showTurn(match.practiceAgain())}>Practice again</button>
            </div> : cameraMode ? cameraState !== 'error' && (
              <div className="prism-cue" role="status" data-grip={ballHeld(cameraState) && phase === 'ready'}>
                {phase !== 'ready' ? <>
                  <strong>{phase === 'rolling' ? 'Ball rolling' : result}</strong>
                  <p>Wait for the pins to settle.</p>
                </> : <>
                  <strong>{cue?.title ?? cameraConnectionLabel}</strong>
                  <p>{cue?.detail ?? 'Opening the camera and loading motion tracking.'}</p>
                </>}
              </div>
            ) : <>
              <label className="prism-range">
                <span>Direction <output>{Math.abs(aim) < 4 ? 'Center' : aim < 0 ? 'Left' : 'Right'}</output></span>
                <input type="range" min={-125} max={125} value={aim} disabled={!canRoll} onChange={e => aimWithButtons(+e.target.value)}/>
              </label>
              <label className="prism-range">
                <span>Power <output>{power}%</output></span>
                <input type="range" min={10} max={100} value={power} disabled={!canRoll} onChange={e => aimWithButtons(aim, +e.target.value)}/>
              </label>
              <button type="button" className="prism-primary" disabled={!canRoll} onClick={() => roll(lane.shot)}><Play size={20} fill="currentColor"/> Roll ball</button>
              <button type="button" disabled={!canRoll} onClick={() => switchCamera(true)}><Camera size={18}/> Use camera</button>
            </>}
            {turn.stage === 'practice' && phase === 'ready' && <button type="button" onClick={skipPractice}>Skip this practice</button>}
          </div>}
        {cameraMode && !finished && <div className="prism-camera-actions" data-camera-error={cameraState === 'error'}>
          {hasCameraView && <label className="prism-look">Bowler look
            <select value={look} onChange={event => {
              const selected = event.target.value as BowlerLook
              setLooks(list => list.map((value, index) => index === turn.player ? selected : value))
              lane.dirty = true
            }}>
              {bowlerLooks.map(choice => <option key={choice}>{choice}</option>)}
            </select>
          </label>}
          {hasCameraView && rear && <label className="prism-look prism-zoom">Preview zoom
            <select value={zoom} disabled={phase !== 'ready' || cameraConnecting}
              onChange={event => setZoom(Number(event.target.value))}>
              {[1, 1.5, 2].map(level => <option key={level} value={level}>{level}×</option>)}
            </select>
          </label>}
          {hasCameraView && <label className="prism-look prism-framing">Camera framing
            <select value={closeView ? 'upper' : 'full'} disabled={phase !== 'ready' || cameraConnecting} onChange={event => {
              setCloseView(event.target.value === 'upper')
              recenter()
            }}>
              <option value="full">Full body</option>
              <option value="upper">Upper body (close)</option>
            </select>
          </label>}
          {cameraState === 'error' ? <>
            <button type="button" onClick={() => {
              startCameraFullscreen()
              setCameraState('loading')
              setCameraAttempt({ recovery: false })
            }}><Camera size={18}/> Retry {rear ? 'rear' : 'front'} camera</button>
            <button type="button" onClick={() => {
              startCameraFullscreen()
              setCameraState('loading')
              setCameraAttempt({ recovery: false })
              setRear(!rear)
            }}>Try {rear ? 'front' : 'rear'} camera</button>
          </> : <button type="button" disabled={startGate || phase !== 'ready' || cameraConnecting}
            onClick={recenter}><Crosshair size={18}/> Recenter aim</button>}
          <button type="button" disabled={phase !== 'ready'} onClick={() => switchCamera(false)}>
            <CameraOff size={18}/> Use buttons
          </button>
        </div>}
        {finished && summary && <button type="button" className="prism-coach-open" onClick={() => show('coach')}>
          <Sparkles size={18}/> Explain last roll
        </button>}
      </aside>
    </div>

    {overlay && <dialog className="ba-ui prism-dialog" ref={popup}
      aria-label={overlay === 'guide' ? 'How to play' : overlay === 'pause' ? 'Game paused' : 'On-device bowling coach'}
      onCancel={event => { event.preventDefault(); closeOverlay() }}>
      {overlay === 'guide' ? <section><h2>How to play</h2>
        <BowlingSteps/>
        <p>Take one practice roll each. Then select Start Game or hold an open palm for 3 seconds in camera mode.</p>
        <p>Follow the name above the lane. Each bowler finishes their frame before the next player takes over.</p>
        <p>With the rear camera, use 1× to check that your feet and bowling hand fit in view. Preview zoom makes the bowler easier to see.</p>
        <p>For a laptop nearby, choose Upper body under Camera framing. Keep your head, shoulders, hips and right hand in view.</p>
        <p>With buttons, set direction and power, then press Roll ball.</p>
        <div className="ba-modes"><button type="button" className="ba-primary" onClick={closeOverlay}>Return to lane</button></div>
      </section> : overlay === 'coach' && summary ? <Coach summary={summary} file={coachFile} setFile={setCoachFile} close={closeOverlay}/> :
        <section><h2>Game paused</h2><p>Take a break, then come back to your lane.</p>
          <div className="ba-modes">
            <button type="button" className="ba-primary" onClick={closeOverlay}><Play size={18}/> Resume</button>
            <button type="button" onClick={reset}><RotateCcw size={18}/> {practice ? 'Restart practice' : 'Restart match'}</button>
            <button type="button" onClick={exit}><ArrowLeft size={18}/> All activities</button>
          </div>
        </section>}
    </dialog>}
  </main>
}
