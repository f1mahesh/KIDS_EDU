import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { createRoot } from 'react-dom/client';
import {
  ArrowLeft, Camera, Check, Copy, FlipHorizontal2, ImagePlus, Layers3, Maximize2, Minimize2, Minus, Plus,
  Repeat2, ShieldCheck, Sparkles, Video, VideoOff, X,
} from 'lucide-react';
import '@fontsource-variable/fredoka';
import '@fontsource-variable/nunito';
import { Dialog as CameraDialog, PlayModes } from '../components/CameraSetup';
import cover from '../previews/clone-studio.webp';
import { CameraStudio, cameraOff, type CameraStatus } from './cameraStudio';
import { backdrops, initialSettings, layouts, type StudioSettings } from './settings';
import { canvas2d } from './stage';
import './studio.css';

const formationIcons = { row: Copy, mirror: FlipHorizontal2, pyramid: Layers3 };

function downloadPhoto(file: File) {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function canSharePhoto(file: File) {
  return typeof navigator.share === 'function' && navigator.canShare?.({ files: [file] }) === true;
}

function PhotoDialog({ file, close }: { file: File; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [url, setUrl] = useState('');
  const [notice, setNotice] = useState('');
  useEffect(() => {
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    dialog.current?.showModal();
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  async function share() {
    try {
      // A separate tap preserves the browser's user activation after asynchronous canvas encoding.
      await navigator.share({ files: [file] });
      close();
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) setNotice('Sharing didn’t open. Try Download instead.');
    }
  }

  return <dialog ref={dialog} className="cs-photo-dialog" aria-labelledby="cs-photo-title" onClose={close}>
    <div className="cs-dialog-head">
      <h2 id="cs-photo-title">Your clone photo</h2>
      <button type="button" className="cs-icon-button" aria-label="Close photo" onClick={() => dialog.current?.close()}><X /></button>
    </div>
    {url && <img src={url} alt="Your captured Clone Studio stage" />}
    <div className="cs-dialog-buttons">
      {canSharePhoto(file) && <button type="button" className="cs-button cs-primary" onClick={() => void share()}>Share photo</button>}
      <button type="button" className="cs-button" onClick={() => downloadPhoto(file)}>Download photo</button>
    </div>
    {notice && <p role="status">{notice}</p>}
  </dialog>;
}

export function CloneStudio() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const studio = useRef<CameraStudio>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const imageRequest = useRef(0);
  const [status, setStatus] = useState<CameraStatus>(cameraOff);
  const [settings, setSettings] = useState(initialSettings);
  const [background, setBackground] = useState<HTMLCanvasElement>();
  const [snapshot, setSnapshot] = useState<File>();
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [magicStatus, setMagicStatus] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [setup, setSetup] = useState(() => location.hash === '#play');
  const phase = status.phase;
  const live = phase === 'live';
  const loading = phase === 'loading';

  useEffect(() => {
    if (!canvas.current || !video.current) return;
    try {
      studio.current = new CameraStudio(canvas.current, video.current, setStatus, setMagicStatus);
    } catch {
      setStatus({ phase: 'error', message: 'This browser couldn’t open the stage. Try another browser.' });
    }
    return () => {
      imageRequest.current++;
      studio.current?.dispose();
      studio.current = null;
    };
  }, []);

  useEffect(() => { studio.current?.configure(settings, background); }, [settings, background]);

  useEffect(() => {
    let wasFullscreen = false;
    function fullscreenChange() {
      const isFullscreen = Boolean(stage.current && document.fullscreenElement === stage.current);
      if (wasFullscreen && !isFullscreen) setExpanded(false);
      wasFullscreen = isFullscreen;
    }
    document.addEventListener('fullscreenchange', fullscreenChange);
    return () => document.removeEventListener('fullscreenchange', fullscreenChange);
  }, []);

  useEffect(() => {
    if (!expanded) return;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !document.fullscreenElement) setExpanded(false);
    };
    document.addEventListener('keydown', escape);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener('keydown', escape);
    };
  }, [expanded]);

  function toggleFullscreen() {
    const viewer = stage.current;
    if (!viewer) return;
    if (expanded) {
      if (document.fullscreenElement === viewer) void document.exitFullscreen().catch(() => undefined);
      setExpanded(false);
    } else if (live) {
      const { width, height } = viewer.getBoundingClientRect();
      viewer.style.setProperty('--cs-stage-ratio', String(width / height));
      // Enlarge the existing canvas so the camera, effects and echo history keep running.
      setExpanded(true);
      void viewer.requestFullscreen?.().catch(() => undefined);
    }
  }

  function update<K extends keyof StudioSettings>(key: K, value: StudioSettings[K]) {
    setSettings((current) => ({ ...current, [key]: value }));
  }

  function pickBackdrop(backdrop: StudioSettings['backdrop']) {
    imageRequest.current++;
    setUploadError('');
    update('backdrop', backdrop);
  }

  async function loadBackground(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const request = ++imageRequest.current;
    setUploadError('');
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      if (request !== imageRequest.current) return;
      const scale = Math.min(1, 2048 / Math.max(image.naturalWidth, image.naturalHeight));
      const ctx = canvas2d(Math.max(1, Math.round(image.naturalWidth * scale)), Math.max(1, Math.round(image.naturalHeight * scale)));
      ctx.drawImage(image, 0, 0, ctx.canvas.width, ctx.canvas.height);
      setBackground(ctx.canvas);
      update('backdrop', 'photo');
    } catch {
      if (request === imageRequest.current) setUploadError('That picture couldn’t open. Try another image.');
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  function takePhoto() {
    if (!live || !canvas.current || saving) return;
    setSaving(true);
    setNotice('');
    canvas.current.toBlob((blob) => {
      setSaving(false);
      if (!blob) { setNotice('The photo couldn’t be saved. Try again.'); return; }
      const file = new File([blob], `clone-studio-${Date.now()}.png`, { type: 'image/png' });
      const mobile = /Mobi|Android|iPad|iPhone|iPod/i.test(navigator.userAgent) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      if (mobile || !('download' in HTMLAnchorElement.prototype)) setSnapshot(file);
      else {
        downloadPhoto(file);
        setNotice('Photo downloaded.');
      }
    }, 'image/png');
  }

  return <main className="cs-app">
    {setup && <CameraDialog label="Clone Studio" onClose={() => setSetup(false)}>
      <img className="ba-picture" src={cover} alt=""/>
      <section><h2>Clone Studio</h2><p>Make a move. Your clones follow!</p>
        <PlayModes initialRear={studio.current?.rearFacing} touchLabel="Explore studio" start={(camera, rear) => {
          setSetup(false);
          if (camera) studio.current?.start(rear);
        }}/>
      </section>
    </CameraDialog>}
    <nav className="cs-nav" aria-label="PlaySpark" inert={expanded}>
      <a href="./#playroom-move-and-play"><ArrowLeft aria-hidden="true" size={19} /> Move &amp; Play</a>
      <a href="./" className="cs-brand"><img src="./icons/icon.svg" alt="" /> PlaySpark</a>
    </nav>
    <header className="cs-heading" inert={expanded}>
      <div><h1>Clone Studio</h1><p>Make a move. Your clones follow!</p></div>
      <span className="cs-privacy"><ShieldCheck aria-hidden="true" size={19} /> Camera stays on your device</span>
    </header>

    <div className="cs-workspace">
      <section className="cs-preview" aria-label="Clone Studio stage">
        <div className="cs-stage-slot">
          <div className="cs-stage" ref={stage} data-expanded={expanded}>
            <canvas ref={canvas} aria-label="Clone stage preview" role="img" />
            <video ref={video} muted playsInline aria-hidden="true" />
            <div className="cs-stage-tools">
              <span className="cs-camera-state" data-phase={phase}><i aria-hidden="true" />
                {live ? 'Live' : loading ? 'Getting ready' : 'Camera off'}
              </span>
            </div>
            <button type="button" className="cs-expand cs-icon-button" aria-label={expanded ? 'Exit fullscreen' : 'Fullscreen stage'}
              title={expanded ? 'Exit fullscreen' : 'Fullscreen stage'} disabled={!live && !expanded} onClick={toggleFullscreen}>
              {expanded ? <Minimize2 /> : <Maximize2 />}
            </button>
            {!live && <div className="cs-frame-marks" aria-hidden="true"><i /><i /><i /><i /></div>}
          </div>
        </div>
        <div className="cs-camera-controls" inert={expanded}>
          <button type="button" className="cs-button cs-primary" onClick={() => {
            setNotice('');
            if (live || loading) studio.current?.stop();
            else setSetup(true);
          }}>{live || loading ? <><VideoOff /> Stop camera</> : <><Video /> Start camera</>}</button>
          <button type="button" className="cs-button" disabled={!live} onClick={() => {
            setNotice('');
            studio.current?.flip();
          }}><Repeat2 /> Flip camera</button>
          <button type="button" className="cs-button cs-photo-button" disabled={!live || saving} onClick={takePhoto}>
            <Camera /> {saving ? 'Saving photo…' : 'Take photo'}
          </button>
        </div>
        <p className="cs-status" role="status" data-error={phase === 'error'}>{notice || status.message}</p>
      </section>

      <aside className="cs-controls" aria-label="Stage setup" inert={expanded}>
        <section className="cs-control-section cs-count-row" aria-labelledby="cs-count-title">
          <h2 id="cs-count-title">Clones</h2>
          <div className="cs-stepper" role="group" aria-labelledby="cs-count-title">
            <button type="button" className="cs-icon-button" aria-label="Fewer clones" disabled={settings.count === 1}
              onClick={() => update('count', settings.count - 1)}><Minus /></button>
            <output aria-label="Clone count">{settings.count}</output>
            <button type="button" className="cs-icon-button" aria-label="More clones" disabled={settings.count === 12}
              onClick={() => update('count', settings.count + 1)}><Plus /></button>
          </div>
        </section>

        <section className="cs-control-section" aria-labelledby="cs-formation-title">
          <h2 id="cs-formation-title">Formation</h2>
          <div className="cs-formations" role="group" aria-labelledby="cs-formation-title">
            {layouts.map(({ id, label }) => {
              const Icon = formationIcons[id];
              return <button key={id} type="button" aria-pressed={settings.layout === id} onClick={() => update('layout', id)}>
                <Icon aria-hidden="true" size={19} /> {label}
              </button>;
            })}
          </div>
        </section>

        <section className="cs-control-section" aria-labelledby="cs-backdrop-title">
          <h2 id="cs-backdrop-title">Backdrop</h2>
          <div className="cs-backdrops" role="group" aria-labelledby="cs-backdrop-title" data-has-photo={Boolean(background)}>
            {backdrops.map(({ id, label }) => <button key={id} type="button" aria-pressed={settings.backdrop === id}
              onClick={() => pickBackdrop(id)}>
              <span className="cs-swatch" data-swatch={id} aria-hidden="true">
                {id === 'none' && <Video size={16} />}
                {settings.backdrop === id && <Check className="cs-swatch-check" size={14} />}
              </span>{label}
            </button>)}
            {background && <button type="button" aria-pressed={settings.backdrop === 'photo'} onClick={() => pickBackdrop('photo')}>
              <span className="cs-swatch" data-swatch="photo" aria-hidden="true"><ImagePlus size={16} />
                {settings.backdrop === 'photo' && <Check className="cs-swatch-check" size={14} />}</span> My photo
            </button>}
            <button type="button" className="cs-upload" onClick={() => imageInput.current?.click()}><ImagePlus size={17} /> Add photo</button>
          </div>
          <input ref={imageInput} type="file" accept="image/*" aria-label="Add a backdrop photo" hidden onChange={(event) => void loadBackground(event)} />
          {uploadError && <p className="cs-control-note" role="status">{uploadError}</p>}
        </section>

        <section className="cs-control-section cs-effects" aria-label="Effects">
          <label className="cs-switch-row"><Repeat2 size={18} aria-hidden="true" /> Echo clones
            <input type="checkbox" role="switch" checked={settings.echo} onChange={(event) => update('echo', event.target.checked)} />
          </label>
          {settings.echo && <label className="cs-delay">Echo delay <output>{settings.delay} frames</output>
            <input type="range" min="1" max="20" value={settings.delay} onChange={(event) => update('delay', event.target.valueAsNumber)} />
          </label>}
          <label className="cs-switch-row"><Sparkles size={18} aria-hidden="true" /> Magic hands-up
            <input type="checkbox" role="switch" checked={settings.magic} onChange={(event) => update('magic', event.target.checked)} />
          </label>
          {settings.magic && <p className="cs-control-note" role="status">{magicStatus || 'Start the camera to use hands-up magic.'}</p>}
        </section>
      </aside>
    </div>
    {snapshot && <PhotoDialog file={snapshot} close={() => setSnapshot(undefined)} />}
  </main>;
}

createRoot(document.getElementById('root')!).render(<CloneStudio />);
