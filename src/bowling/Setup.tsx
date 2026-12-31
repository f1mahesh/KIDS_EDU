import { useEffect, useRef, useState } from 'react'
import { Camera, Gamepad2 } from 'lucide-react'
import { palettes, type Theme } from './arena'
import type { GameLength } from './scoring'
import { BowlingSteps } from './Guide'
import { defaultBowlingSound, preloadBowlingAudio, unlockBowlingAudio } from './audio'
import type { BowlerProfile } from './turns'
import prismLogo from './prism-bowl.png'
import './bowling.css'

export type BowlSettings = { theme: Theme; frames: GameLength; bumpers: boolean; camera: boolean; rear: boolean; players: BowlerProfile[] }
type PlayerInput = { name: string; age: string; gender: BowlerProfile['gender'] }
const themes = Object.keys(palettes) as Theme[]

export function BowlSetup({ start }: { start: (settings: BowlSettings) => void }) {
  const [theme, setTheme] = useState<Theme>('Starlight')
  const [frames, setFrames] = useState<GameLength>(5)
  const [bumpers, setBumpers] = useState(true)
  const [cameraDetails, setCameraDetails] = useState(false)
  const [rear, setRear] = useState(false)
  const [count, setCount] = useState(1)
  const [players, setPlayers] = useState<PlayerInput[]>(() => Array.from({ length: 4 }, () => ({ name: '', age: '', gender: '' })))
  const cameraGuide = useRef<HTMLDivElement>(null)
  const colors = palettes[theme]
  useEffect(preloadBowlingAudio, [])
  useEffect(() => { if (cameraDetails) cameraGuide.current?.focus() }, [cameraDetails])

  function editPlayer(index: number, change: Partial<PlayerInput>) {
    setPlayers(list => list.map((player, i) => i === index ? { ...player, ...change } : player))
  }

  function play(camera: boolean) {
    if (defaultBowlingSound()) unlockBowlingAudio()
    start({ theme, frames, bumpers, camera, rear, players: players.slice(0, count).map((player, index) => ({
      name: player.name.trim() || `Player ${index + 1}`,
      age: player.age === '' ? undefined : Number(player.age), gender: player.gender
    })) })
  }

  return <div className="prism-setup">
    <header className="prism-setup-banner" style={{ background: `linear-gradient(112deg, ${colors.violet}, ${colors.sky} 65%, ${colors.shadow})` }}>
      <img className="prism-logo" src={prismLogo} alt="" width={64} height={64}/>
      <h2>Prism Bowl</h2>
    </header>
    <form onSubmit={event => {
      event.preventDefault()
      const camera = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') !== 'buttons'
      if (camera && !cameraDetails) setCameraDetails(true)
      else play(camera)
    }}>
      <div className="prism-setup-fields">
        <div className="prism-group-options">
          <label>Camera lens
            <select value={rear ? 'rear' : 'front'} onChange={event => setRear(event.target.value === 'rear')}>
              <option value="front">Front camera</option>
              <option value="rear">Rear camera</option>
            </select>
          </label>
          <label>Number of players
            <select value={count} onChange={event => setCount(Number(event.target.value))}>
              {[1, 2, 3, 4].map(number => <option key={number} value={number}>{number}</option>)}
            </select>
          </label>
        </div>
        <div className="prism-player-setup">
          {players.slice(0, count).map((player, index) => <fieldset key={index} className="prism-player-fields">
            <legend>Player {index + 1}</legend>
            <label>Name
              <input type="text" maxLength={24} autoComplete="off" placeholder={`Player ${index + 1}`} value={player.name}
                onChange={event => editPlayer(index, { name: event.target.value })}/>
            </label>
            <label>Age
              <input type="number" min={1} max={120} inputMode="numeric" value={player.age}
                onChange={event => editPlayer(index, { age: event.target.value })}/>
            </label>
            <label>Gender
              <select value={player.gender} onChange={event => editPlayer(index, { gender: event.target.value as PlayerInput['gender'] })}>
                <option value="">Optional</option>
                <option value="female">Girl / woman</option>
                <option value="male">Boy / man</option>
                <option value="another">Another gender</option>
              </select>
            </label>
          </fieldset>)}
        </div>
        <p className="prism-setup-note">Age and gender are optional and set your avatar. Player details and camera video stay on this device.</p>
        <div className="prism-match-options">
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
        </div>
        {cameraDetails && <div ref={cameraGuide} className="prism-camera-intro" role="region" aria-label="Camera bowling guide" tabIndex={-1}>
          <BowlingSteps/>
          <p className="prism-setup-note">Each player gets an unscored practice roll. Keep only the current bowler at the standing line.</p>
        </div>}
      </div>
      <div className="prism-setup-actions">
        <button type="submit" value="camera" className="ba-primary"><Camera size={18}/> {cameraDetails ? 'Start camera' : 'Use camera'}</button>
        <button type="submit" value="buttons"><Gamepad2 size={19}/> Play with buttons</button>
      </div>
    </form>
  </div>
}
