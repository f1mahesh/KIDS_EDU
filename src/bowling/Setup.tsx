import { useEffect, useRef, useState } from 'react'
import { Camera, Gamepad2 } from 'lucide-react'
import { arenaHeight, arenaWidth, paintArena, paintPlay, palettes, type Theme } from './arena'
import { rack } from './lane'
import type { GameLength } from './scoring'
import { BowlingSteps } from './Guide'
import { defaultBowlingSound, preloadBowlingAudio, unlockBowlingAudio } from './audio'
import prismLogo from './prism-bowl.png'
import './bowling.css'

export type BowlSettings = { theme: Theme; frames: GameLength; bumpers: boolean; camera: boolean }
const themes = Object.keys(palettes) as Theme[]

function BowlCover({ theme }: { theme: Theme }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d')
    if (!ctx) return
    ctx.setTransform(640 / arenaWidth, 376 / arenaHeight, 0, 0, 0, 0)
    const colors = palettes[theme]
    paintArena(ctx, colors, true)
    paintPlay(ctx, colors, rack(), { start: -.31, target: .18, hook: .18, power: .55 }, undefined, true, true, true)
  }, [theme])
  return <canvas ref={canvas} className="ba-picture" width={640} height={376} aria-hidden="true"/>
}

export function BowlSetup({ start }: { start: (settings: BowlSettings) => void }) {
  const [theme, setTheme] = useState<Theme>('Starlight')
  const [frames, setFrames] = useState<GameLength>(5)
  const [bumpers, setBumpers] = useState(true)
  const [cameraDetails, setCameraDetails] = useState(false)
  useEffect(preloadBowlingAudio, [])

  function play(camera: boolean) {
    if (defaultBowlingSound()) unlockBowlingAudio()
    start({ theme, frames, bumpers, camera })
  }

  return <div className="prism-setup">
    <BowlCover theme={theme}/>
    <section>
      <div className="prism-setup-title">
        <img className="prism-logo" src={prismLogo} alt="" width={43} height={43}/>
        <h2>Prism Bowl</h2>
      </div>
      <p>Set up your lane and roll for a strike.</p>
      <fieldset className="prism-options">
        <legend>Lane colors</legend>
        {themes.map(name => <button type="button" key={name} aria-pressed={theme === name} onClick={() => setTheme(name)}>
          <span className="prism-swatch" aria-hidden="true" style={{ background: palettes[name].ball, borderColor: palettes[name].accent }}/>
          {name}
        </button>)}
      </fieldset>
      <fieldset className="prism-options">
        <legend>Game length</legend>
        <button type="button" aria-pressed={frames === 5} onClick={() => setFrames(5)}>5 frames</button>
        <button type="button" aria-pressed={frames === 10} onClick={() => setFrames(10)}>10 frames</button>
        <label className="prism-toggle"><input type="checkbox" checked={bumpers} onChange={e => setBumpers(e.target.checked)}/> Bumpers</label>
      </fieldset>
      {cameraDetails && <div className="prism-camera-intro">
        <BowlingSteps/>
        <p className="prism-setup-note">You’ll get an unscored practice roll. Camera video stays on this device.</p>
      </div>}
      <div className="ba-modes">
        <button type="button" className="ba-primary" onClick={() => {
          if (cameraDetails) play(true)
          else setCameraDetails(true)
        }}><Camera size={20}/> {cameraDetails ? 'Start camera' : 'Use camera'}</button>
        <button type="button" onClick={() => play(false)}>
          <Gamepad2 size={21}/> Play with buttons
        </button>
      </div>
    </section>
  </div>
}
