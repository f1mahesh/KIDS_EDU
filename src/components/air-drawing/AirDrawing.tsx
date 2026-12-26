import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useHandView } from '../useHandView';
import { controlsFor, mountCanvas } from './canvas';
import { colors, Drawing, widths, type Limit } from './drawing';
import './airDrawing.css';

type Props = {
  camera: boolean;
  onHome: () => void;
  onFullscreen: () => void;
  onHelp: () => void;
  onTouch: () => void;
  onCamera: () => void;
};

const paths = {
  camera: 'M3 7h4l2-3h6l2 3h4v13H3Z M16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
  point: 'M9 14V4a1.7 1.7 0 0 1 3.4 0v7c0-2 3-2 3 0v1c0-2 3-2 3 0v1c0-2 3-1.5 3 .5V16q0 6-6 6h-3q-2 0-4-2L3 13a2 2 0 0 1 3-2l3 3Z',
  palm: 'M7 13V5a1.7 1.7 0 0 1 3.4 0v6-8a1.7 1.7 0 0 1 3.4 0v8-6a1.7 1.7 0 0 1 3.4 0v7-4a1.7 1.7 0 0 1 3.4 0v7q0 7-7 7h-2q-3 0-5-3l-5-7a2 2 0 0 1 3-2Z',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 9a3 3 0 1 1 5 2l-2 2v.5m0 3v.1',
  undo: 'M10 5 4 11l6 6M4 11h10a6 6 0 0 1 6 6v2',
  clear: 'M3 6h18M9 6V3h6v3m4 0-1.5 15h-11L5 6m5 4v7m4-7v7',
  save: 'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
  pause: 'M8 5v14m8-14v14',
  resume: 'M6 4v16l13-8Z'
};

function Icon({ name }: { name: keyof typeof paths | 'both' }) {
  return <svg aria-hidden="true" viewBox={name === 'both' ? '0 0 48 24' : '0 0 24 24'}>
    {name === 'both'
      ? <><path d={paths.palm} transform="translate(24 0) scale(-1 1)" /><path d={paths.palm} transform="translate(24 0)" /></>
      : <path d={paths[name]} />}
  </svg>;
}

function Example() {
  return <svg className="air-example" viewBox="0 0 278 135" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="air-ink">
        <stop stopColor="#ff6ba6" /><stop offset=".35" stopColor="#ffd257" />
        <stop offset=".65" stopColor="#5bffb3" /><stop offset="1" stopColor="#66dfff" />
      </linearGradient>
    </defs>
    <path d="M13 101C53 105 150 30 106 20 60 10 43 135 146 72S198 104 154 96C117 90 171 41 220 44"
      stroke="url(#air-ink)" strokeWidth="8" strokeLinecap="round" />
    <circle cx="220" cy="44" r="15" fill="#67dfff30" stroke="#81e4ff" strokeWidth="2" />
    <path d={paths.point} transform="translate(177 53) rotate(-22) scale(3.7)" fill="#363870" stroke="#e2e3ff" strokeWidth="1.1" strokeLinejoin="round" />
    <path d="m39 40 4 12 12 4-12 4-4 12-4-12-12-4 12-4Z" fill="#ff96c3" />
    <path d="m162 9 3 8 8 3-8 3-3 8-3-8-8-3 8-3Z" fill="#fff79e" />
  </svg>;
}

// Export just the ink, never the video behind it or the fingertip guides.
function downloadPicture(canvas: HTMLCanvasElement) {
  const image = document.createElement('canvas');
  image.width = canvas.width;
  image.height = canvas.height;
  const ctx = image.getContext('2d')!;
  ctx.fillStyle = '#10132f';
  ctx.fillRect(0, 0, image.width, image.height);
  ctx.drawImage(canvas, 0, 0);
  image.toBlob(blob => {
    if (!blob) return;
    const link = document.createElement('a');
    link.download = 'Air Drawing.png';
    link.href = URL.createObjectURL(blob);
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  });
}

const limits: Limit[] = [1, 5, 10];
const swatches = ['Rainbow', 'Pink', 'Orange', 'Yellow', 'Green', 'Blue', 'Violet'];

export default function AirDrawing({ camera, onHome, onHelp, onTouch, onCamera, onFullscreen }: Props) {
  const view = useHandView(camera, onHome, onFullscreen);
  const canvas = useRef<HTMLCanvasElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const cursors = useRef<HTMLDivElement>(null);
  const [board] = useState(() => new Drawing());
  const controls = useRef<ReturnType<typeof mountCanvas>>(undefined);
  const [hud, setHud] = useState(() => controlsFor(board));
  const [unavailable, setUnavailable] = useState(false);
  const fallback = useEffectEvent(() => {
    setUnavailable(true);
    onTouch();
  });
  useEffect(() => {
    const session = new AbortController();
    controls.current = mountCanvas(board, canvas.current!, video.current!, cursors.current!,
      camera, session.signal, setHud, fallback);
    return () => session.abort();
  }, [board, camera]);

  const { limit, paused, count, keyboard, size, ready, empty } = hud;
  const hint = unavailable ? 'Camera unavailable. Draw with touch.'
    : keyboard ? 'Arrows move. Space lifts or lowers the brush.'
    : paused ? 'Paused. Tap Draw to continue.'
    : camera && !ready ? 'Starting camera…'
    : view.rear && !count ? 'Center your hand. Tap zoom if it looks small.'
    : camera ? 'Stretch fingers to draw. Curl them to stop.'
    : 'Lift your fingers to stop.';
  const brush = ['Thin', 'Medium', 'Thick'][size];
  const input = camera ? 'Use touch' : 'Use camera';

  return <section className="air-drawing hand-stage" data-tools={view.tools} aria-label="Air Drawing" onPointerDown={() => setUnavailable(false)}>
    {view.bar}
    <header>
      <div className="air-limits" role="group" aria-label="Maximum drawing fingers">
        {limits.map(n => <button type="button" key={n} aria-pressed={limit === n}
          onClick={() => controls.current?.change({ limit: n })}>
          <Icon name={n === 1 ? 'point' : n === 5 ? 'palm' : 'both'} />
          {n === 1 ? '1 finger' : n + ' fingers'}
        </button>)}
      </div>
      <div className="air-input">
        <button type="button" aria-label={input} onClick={camera ? onTouch : onCamera}>
          <Icon name={camera ? 'point' : 'camera'} /><span>{input}</span>
        </button>
        <button type="button" aria-label="Rules and controls" onClick={onHelp}><Icon name="help" /></button>
      </div>
    </header>
    <div className="air-board">
      <video ref={video} {...view.videoProps} muted playsInline hidden={!camera} aria-hidden="true" />
      <canvas ref={canvas} role={camera ? 'img' : 'application'} tabIndex={camera ? -1 : 0}
        aria-label="Drawing canvas" aria-describedby="air-hint" />
      {empty && !keyboard && !camera && <div className="air-start">
        <Example />
        <strong>{limit === 1 ? 'Draw with one finger' : 'Draw with 1 to ' + limit + ' fingers'}</strong>
        <span>Touch anywhere to start</span>
      </div>}
      <div className="air-tips" ref={cursors} aria-hidden="true">
        {Array.from({ length: 10 }, (_, i) => <i key={i} hidden />)}
      </div>
    </div>
    <div className="air-message">
      <output aria-live="off" aria-label="Fingers drawing">{count} / {limit}</output>
      <p id="air-hint" role="status">{hint}</p>
      {camera && <button type="button" className="air-pause" onClick={() => controls.current?.change({ paused: !paused })}>
        <Icon name={paused ? 'resume' : 'pause'} />{paused ? 'Draw' : 'Pause'}
      </button>}
    </div>
    <footer>
      <div className="air-actions">
        <button type="button" disabled={!hud.canUndo} onClick={() => controls.current?.edit('undo')} aria-label="Undo">
          <Icon name="undo" /><span>Undo</span>
        </button>
        <button type="button" disabled={empty} onClick={() => controls.current?.edit('clear')} aria-label="Clear">
          <Icon name="clear" /><span>Clear</span>
        </button>
      </div>
      <div className="air-palette" role="group" aria-label="Brush color">
        {swatches.map((name, i) => <button type="button" key={name} aria-label={name}
          aria-pressed={hud.color === i - 1} onClick={() => controls.current?.change({ color: i - 1 })}>
          <i style={{ backgroundColor: colors[i - 1] }} />
        </button>)}
      </div>
      <div className="air-actions">
        <button type="button" aria-label={'Brush size, ' + brush} onClick={() => controls.current?.change({ size: (size + 1) % widths.length })}>
          <i style={{ width: widths[size] + 3 }} /><span>{brush}</span>
        </button>
        <button type="button" aria-label="Save drawing" disabled={empty} onClick={() => downloadPicture(canvas.current!)}>
          <Icon name="save" /><span>Save</span>
        </button>
      </div>
    </footer>
  </section>;
}
