import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useHandView } from '../useHandView';
import { play, Playground } from './play';
import { modes, type Mode } from './challenges';
import { WorldArt } from './World';
import { colors } from './strings';
import './glowStrings.css';

type Props = {
  simpleStretch: boolean;
  onSimpleStretch: (enabled: boolean) => void;
  camera: boolean;
  muted: boolean;
  onSound: () => void;
  onHome: () => void;
  onFullscreen: () => void;
  onHelp: () => void;
  onTouch: () => void;
  onCamera: () => void;
};

function ModeIcon({ mode }: { mode: Mode }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true">
    {mode === 'Free Play' ? colors.map((color, i) =>
      <path key={color} stroke={color} d="M2 5C9 13 15 -3 22 5" transform={`translate(0 ${i * 3.5})`} />)
      : mode === 'Simple Stretch'
        ? <><path d="M5 12h14" stroke="#65eed2" /><circle cx="4" cy="12" r="2.5" /><circle cx="20" cy="12" r="2.5" /></>
      : mode === 'Gravity Ball'
        ? <><circle cx="12" cy="10" r="6" fill="#ffaf39" stroke="#ffe7a0" /><path d="M2 15Q12 22 22 15" stroke="#6afbbb" /></>
        : <path d="m12 2 3.2 6.6 7.2 1-5.2 5.1 1.2 7.2-6.4-3.4-6.4 3.4 1.2-7.2-5.2-5.1 7.2-1Z" fill="#ffe283" stroke="#fff3c5" />}
  </svg>;
}

export default function GlowStrings({ camera, muted, onSound, onHome, onHelp, onTouch, onCamera, onFullscreen, simpleStretch, onSimpleStretch }: Props) {
  const view = useHandView(camera, onHome, onFullscreen);
  const canvas = useRef<HTMLCanvasElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [game] = useState(() => new Playground(simpleStretch));
  const controls = useRef<ReturnType<typeof play>>(undefined);
  const [hud, setHud] = useState(() => game.hud(''));
  const [unavailable, setUnavailable] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const { mode, score, total, complete, world, instrument } = hud;
  const simple = mode === 'Simple Stretch';
  const silent = muted || blocked || hud.quiet;
  const failed = useEffectEvent(() => {
    onTouch();
    setUnavailable(true);
  });

  useEffect(() => {
    const session = new AbortController();
    controls.current = play(canvas.current!, video.current!, camera, session.signal, game, setHud, failed, setBlocked);
    return () => session.abort();
  }, [camera, game]);

  const restart = () => controls.current?.start(mode);
  return <section className="glow-strings hand-stage" data-tools={view.tools} data-world={simple ? 'Plain' : world} aria-label="Glow Strings"
    onPointerDown={() => setUnavailable(false)} onKeyDown={() => setUnavailable(false)}>
    {!simple && <WorldArt world={world} />}
    {view.bar}
    <header>
      <nav aria-label="Glow Strings games">
        {modes.map(name => <button key={name} type="button" aria-label={name} aria-pressed={mode === name}
          onClick={() => {
            if (name === mode) return;
            controls.current?.start(name);
            onSimpleStretch(name === 'Simple Stretch');
          }}>
          <ModeIcon mode={name} /><span>{name}</span>
        </button>)}
      </nav>
      <div>
        <button type="button" aria-label="Reset strings" title="Reset strings" onClick={restart}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4v6h6M3.5 10a8.6 8.6 0 1 1 1.2 7" /></svg>
        </button>
        <button type="button" aria-label="Rules and controls" title="Rules and controls" onClick={onHelp}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="9.5" /><path d="M9.2 9a2.8 2.8 0 1 1 4.5 2.2q-1.7 1-1.7 2.3M12 17h.01" />
          </svg>
        </button>
      </div>
    </header>
    <div className="glow-field">
      <video ref={video} {...view.videoProps} playsInline muted hidden={!camera} aria-hidden="true" />
      <canvas ref={canvas} tabIndex={camera ? -1 : 0} role={camera ? 'img' : 'application'}
        aria-label={mode === 'Gravity Ball' ? 'Balance the ball on the green string' : 'Five strings, one for each pair of fingertips'} aria-describedby="glow-tip" />
      {complete && <div className="glow-finish">
        <ModeIcon mode={mode} />
        <strong>{mode === 'Gravity Ball' ? 'Three rings!' : 'Five stars!'}</strong>
        <button type="button" onClick={restart}>Play again</button>
      </div>}
    </div>
    <footer>
      {!simple && <button type="button" aria-label={`Change scene, ${world}`} title="Change scene" onClick={() => controls.current?.nextWorld()}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="7" /><ellipse cx="12" cy="12" rx="12" ry="3" transform="rotate(-32 12 12)" />
        </svg>
        {world}
      </button>}
      <p id="glow-tip" role="status">
        {total > 0 && <strong>{score} / {total}</strong>}
        {unavailable ? 'Camera unavailable. Play with touch.' : hud.tip}
      </p>
      {!simple && !silent && <button type="button" aria-label={`Change instrument, ${instrument}`}
        title="Change instrument" onClick={() => controls.current?.nextInstrument()}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M8 18V6l12-3v12M8 10l12-3" /><ellipse cx="5" cy="18" rx="3" ry="2.5" /><ellipse cx="17" cy="15" rx="3" ry="2.5" />
        </svg>
        {instrument}
      </button>}
      {!simple && <button type="button" className="glow-sound" aria-label={silent ? 'Turn sound on' : 'Quiet mode'}
        title={silent ? 'Turn sound on' : 'Quiet mode'} onClick={() => {
          if (muted) onSound();
          controls.current?.setQuiet(!silent);
        }}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3 9h4l5-5v16l-5-5H3Z" />
          {silent ? <path d="m16 10 5 5m0-5-5 5" /> : <path d="M16 9a5 5 0 0 1 0 6m3-9a9 9 0 0 1 0 12" />}
        </svg>
        {silent && (blocked && !muted ? 'Tap for sound' : 'Sound off')}
      </button>}
      <button type="button" aria-label={camera ? 'Use touch' : 'Use camera'} onClick={camera ? onTouch : onCamera}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          {camera ? <path d="M7 13V5a2 2 0 0 1 4 0v6-3a1.8 1.8 0 0 1 3.6 0v3-2a1.8 1.8 0 0 1 3.6 0v3-1a1.7 1.7 0 0 1 3.4 0v4q0 6-6 6h-4q-2 0-4-2l-5-6q-1-3 2-2Z" />
            : <><path d="M2 8q0-2 2-2h3l2-3h6l2 3h3q2 0 2 2v10q0 2-2 2H4q-2 0-2-2Z" /><circle cx="12" cy="12.5" r="4" /></>}
        </svg>
        <span>{camera ? 'Use touch' : 'Use camera'}</span>
      </button>
    </footer>
  </section>;
}
