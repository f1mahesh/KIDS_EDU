import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { getKidApp } from '../../types/kidapp';
import { NotebookCanvas } from './NotebookCanvas';
import { NotebookPaper } from './NotebookPaper';
import { edit, fitPaper, inks, practice, readPage, savePage, visibleInk, widths, type Page, type PaperSize, type Tool } from './notebook';
import './notebook.css';

const symbols = {
  Lines: 'M3 5h18M3 12h3m3 0h5m3 0h4M3 19h18',
  Grid: 'M3 3h18v18H3zM9 3v18m6-18v18M3 9h18M3 15h18',
  Blank: 'M5 2h10l4 4v16H5zM15 2v5h4',
  Print: 'M6 8V3h12v5M6 17H3V8h18v9h-3M6 14h12v7H6zM17 11h1',
  Expand: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  Shrink: 'M9 3v6H3m18 0h-6V3m0 18v-6h6M3 15h6v6',
  Hear: 'M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8M19 5q6 7 0 14',
  Previous: 'm15 5-7 7 7 7',
  Next: 'm9 5 7 7-7 7',
  Add: 'M12 4v16M4 12h16',
  Eraser: 'm3 13 10-10q1-1 2 0l6 6q1 1 0 2L11 21H8l-5-5q-1-2 0-3ZM7 9l8 8m-5 4h11',
  Undo: 'M3 10h10q8 0 8 9M9 4l-6 6 6 6',
  Redo: 'M21 10H11q-8 0-8 9M15 4l6 6-6 6',
  Clear: 'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7'
};

function Icon({ name }: { name: keyof typeof symbols }) {
  return <svg width="21" height="21" viewBox="0 0 24 24" aria-hidden="true" fill="none"
    stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d={symbols[name]} />
  </svg>;
}

function Pen({ tool }: { tool: Tool }) {
  const color = inks[tool];
  return <svg viewBox="0 0 32 48" width="32" height="48" aria-hidden="true"
    stroke="#383249" strokeWidth="1.6" strokeLinejoin="round">
    {tool === 'Pencil' ? <>
      <path d="M8 47V19L16 2l8 17v28Z" fill="#ffe0b3" />
      <path d="M8 47V19l5 2 3-3 4 3 4-2v28Z" fill="#ffc440" />
      <path d="m16 2-3.5 8h7Z" fill={color} />
      <path d="M13 22v24" stroke="#ffec8d" strokeWidth="3" />
      <path d="M21 22v24" stroke="#ea8d20" strokeWidth="3" />
    </> : tool === 'Highlighter' ? <>
      <path d="M9 20V9l14-6v17Z" fill={color} />
      <rect x="5" y="17" width="22" height="30" rx="3" fill="#fff29b" />
      <path d="M6 26h20v12H6Z" fill={color} stroke="none" />
    </> : <>
      <path d="M12 14V7q4-8 8 0v7Z" fill={color} />
      <path d="M8 22l3-10h10l3 10v24H8Z" fill="white" />
      <path d="M8 22h16v25H8Z" fill={color} />
      <path d="M12 24v21" stroke="#fff" strokeWidth="2.5" opacity=".46" />
    </>}
  </svg>;
}

function loadIndex(key: string) {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (Number.isSafeInteger(saved?.count) && saved.count >= practice.length &&
        Number.isSafeInteger(saved.index) && saved.index >= 0 && saved.index < saved.count) {
      return { count: Number(saved.count), index: Number(saved.index) };
    }
  } catch { /* The notebook remains usable when device storage is unavailable. */ }
  return { count: practice.length, index: 0 };
}

export default function WritingNotebook({ profileId, speak, voiceOn }: {
  profileId: string; speak: (text: string) => void; voiceOn: boolean;
}) {
  const key = `playspark-notebook-v1:${profileId}`;
  const [{ index, count }, setPosition] = useState(() => loadIndex(key));
  const pages = useRef(new Map<number, Page>());
  const [warning, setWarning] = useState(false);
  const [pen, setPen] = useState<Tool>('Pencil');
  const [erasing, setErasing] = useState(false);
  const tool = erasing ? 'Eraser' : pen;
  const [size, setSize] = useState<keyof typeof widths>('Medium');
  const [full, setFull] = useState(false);
  const [space, setSpace] = useState<PaperSize>();
  const notebook = useRef<HTMLElement>(null);
  const writingArea = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const prompt = practice[index];

  function load(number: number): Page {
    const cached = pages.current.get(number);
    if (cached) return cached;
    try { return readPage(`${key}:${number}`); }
    catch { return { paper: 'Lines', history: [], redo: [] }; }
  }

  const [page, setPage] = useState(() => load(index));
  const strokes = useMemo(() => visibleInk(page.history), [page.history]);
  const sheet = useMemo(() => fitPaper(strokes, full ? space : undefined), [strokes, full, space]);
  const tracing = prompt && page.paper === 'Lines';
  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, []);

  useLayoutEffect(() => {
    if (!full) return;
    const area = writingArea.current!;
    const measure = () => setSpace({ width: area.clientWidth, height: area.clientHeight });
    const observer = new ResizeObserver(measure);
    observer.observe(area);
    measure();
    const onExit = () => { if (document.fullscreenElement !== notebook.current) setFull(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onExit(); };
    document.addEventListener('fullscreenchange', onExit);
    document.addEventListener('keydown', onKey);
    return () => {
      observer.disconnect();
      document.removeEventListener('fullscreenchange', onExit);
      document.removeEventListener('keydown', onKey);
    };
  }, [full]);

  async function toggleFullScreen() {
    const target = notebook.current!;
    if (full) {
      if (document.fullscreenElement === target) await document.exitFullscreen().catch(() => {});
      setFull(false);
      return;
    }
    setFull(true);
    // Keep the edge-to-edge layout on devices that block native fullscreen.
    if (document.fullscreenEnabled && !document.fullscreenElement) {
      await target.requestFullscreen().catch(() => {});
    }
  }

  function change(action: Parameters<typeof edit>[1]) {
    const next = edit(page, action);
    pages.current.set(index, next);
    setPage(next);
    try { savePage(`${key}:${index}`, next); }
    catch { setWarning(true); }
  }

  function turn(number: number) {
    getKidApp()?.AudioEngine.stopSpeech();
    const position = { index: number, count: Math.max(count, number + 1) };
    setPosition(position);
    setPage(load(number));
    setErasing(false);
    try { localStorage.setItem(key, JSON.stringify(position)); }
    catch { setWarning(true); }
  }

  return <section ref={notebook} className={`nb${full ? ' nb-full' : ''}`} aria-labelledby="nb-title">
    <div className="nb-header">
      <h1 ref={heading} id="nb-title" tabIndex={-1}>Writing Notebook</h1>
      <div className="nb-switch" role="group" aria-label="Paper style">
        {(['Lines', 'Grid', 'Blank'] as const).map(name =>
          <button key={name} type="button" aria-pressed={page.paper === name} onClick={() => change(name)}>
            <Icon name={name} />{name}
          </button>)}
      </div>
      <div className="nb-options">
        <button type="button" className="nb-print" onClick={() => window.print()} aria-label="Print" title="Print">
          <Icon name="Print" />
        </button>
        <button type="button" className="nb-expand" aria-label={full ? 'Exit full screen' : 'Full screen'}
          title={full ? 'Exit full screen' : 'Full screen'} onClick={toggleFullScreen}>
          <Icon name={full ? 'Shrink' : 'Expand'} /><span>{full ? 'Exit' : 'Full screen'}</span>
        </button>
      </div>
    </div>
    <div className="nb-book">
      <div className="nb-top">
        <div className="nb-prompt">
          <strong aria-live="polite"><span aria-hidden="true">{tracing ? prompt.picture : '📝'}</span>
            {tracing ? prompt.word : 'Free writing'}</strong>
          {tracing && <>
            <button type="button" disabled={!voiceOn} onClick={() => speak(prompt.word)}><Icon name="Hear" />Hear</button>
            <button type="button" disabled={!voiceOn} onClick={() => speak(
              prompt.word === 'Aa Bb Cc' ? 'A, B, C' : `${prompt.word.toUpperCase().split('').join(', ')}. ${prompt.word}.`
            )}>Spell it</button>
          </>}
        </div>
        <div className="nb-pages">
          <button type="button" aria-label="Previous page" disabled={!index} onClick={() => turn(index - 1)}><Icon name="Previous" /></button>
          <span aria-live="polite">Page {index + 1} of {count}</span>
          <button type="button" aria-label="Next page" disabled={index === count - 1} onClick={() => turn(index + 1)}><Icon name="Next" /></button>
          <button type="button" className="nb-add" onClick={() => turn(count)}><Icon name="Add" />New page</button>
        </div>
      </div>
      <div className="nb-space" ref={writingArea}>
        <div className="nb-stage" style={{ aspectRatio: `${sheet.width} / ${sheet.height}`,
          width: full && space ? Math.min(space.width, space.height * sheet.width / sheet.height) : undefined }}>
          <NotebookPaper size={sheet} paper={page.paper} word={prompt?.word} />
          <NotebookCanvas key={index} size={sheet} strokes={strokes} tool={tool} width={widths[size]} onWrite={change} />
        </div>
      </div>
    </div>
    <div className="nb-dock" role="group" aria-label="Writing tools">
      <div className="nb-pens" role="group" aria-label="Pencil and colour pens">
        {(['Pencil', 'Blue', 'Green', 'Red', 'Purple', 'Highlighter'] as const).map(name => {
          const label = name === 'Pencil' || name === 'Highlighter' ? name : `${name} pen`;
          return <button type="button" key={name} aria-label={label} title={label}
            aria-pressed={tool === name} onClick={() => { setErasing(false); setPen(name); }}><Pen tool={name} /></button>;
        })}
      </div>
      <div className="nb-sizes" role="group" aria-label="Stroke size">
        {(['Fine', 'Medium', 'Thick'] as const).map(name =>
          <button key={name} type="button" title={name} aria-label={name} aria-pressed={size === name} onClick={() => setSize(name)}>
            <span style={{ width: widths[name] + 4, backgroundColor: tool === 'Eraser' ? '#525065' : inks[tool] }} />
          </button>)}
      </div>
      <div className="nb-actions">
        <button type="button" aria-pressed={erasing} onClick={() => setErasing(!erasing)}>
          <Icon name="Eraser" />Eraser
        </button>
        <button type="button" disabled={!page.history.length} onClick={() => change('undo')}><Icon name="Undo" />Undo</button>
        <button type="button" disabled={!page.redo.length} onClick={() => change('redo')}><Icon name="Redo" />Redo</button>
        <button type="button" disabled={!strokes.length} onClick={() => change('clear')}><Icon name="Clear" />Clear</button>
      </div>
    </div>
    {(!full || warning) && <p className="nb-note" role="status">{warning ? 'Couldn’t save on this device. Print your page before you leave.'
      : tracing ? 'Trace the letters, then try the last line on your own.' : 'Write or draw anything you like.'}</p>}
  </section>;
}
