import { useId, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import { crayons, pictures } from './coloringPictures';
import type { Crayon } from './coloringPictures';
import './drawingGames.css';

const prompt = 'Pick a crayon. Tap or drag across spaces with the same number.';

export function ColorByNumberGame({ speak, onWin, onCorrect }: {
  speak: (text: string) => void; onWin: () => void; onCorrect: () => void;
}) {
  const [picture, setPicture] = useState(0);
  const [reset, setReset] = useState(0);
  const earned = useRef(new Set<number>());

  return <section className="ps-starter ps-coral ps-drawing">
    <h1>Color by Number</h1>
    <div className="ps-drawing-tools">
      <label className="ps-drawing-picker">Picture
        <select value={picture} onChange={(event) => setPicture(Number(event.target.value))}>
          {pictures.map(({ name }, i) => <option key={name} value={i}>{name}</option>)}
        </select>
      </label>
      <button type="button" className="ps-listen" onClick={() => speak(prompt)}>🔊 Hear steps</button>
      <button type="button" className="ps-listen" onClick={() => setReset((version) => version + 1)}>Start over</button>
    </div>
    <ColoringBoard key={`${picture}-${reset}`} picture={pictures[picture]} onFinish={() => {
      onCorrect();
      const first = !earned.current.has(picture);
      if (first) {
        earned.current.add(picture);
        onWin();
      }
      return first;
    }} onNext={() => setPicture((picture + 1) % pictures.length)} />
  </section>;
}

function ColoringBoard({ picture, onFinish, onNext }: {
  picture: (typeof pictures)[number]; onFinish: () => boolean; onNext: () => void;
}) {
  const rainbow = useId();
  const [selected, setSelected] = useState<Crayon | null>(null);
  const [colored, setColored] = useState<Set<number>>(() => new Set());
  const [message, setMessage] = useState('Pick a crayon to start.');
  const painted = useRef(colored);
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const numbers = [...new Set(picture.areas.map(([, number]) => number))].sort();
  const done = colored.size === picture.areas.length;

  function paint(index: number) {
    const area = picture.areas[index];
    if (!area || painted.current.has(index)) return;
    if (selected === null) {
      setMessage('Pick a crayon to start.');
      return;
    }
    const [, number] = area;
    if (number !== selected) {
      setMessage(`This space needs crayon ${number}.`);
      return;
    }
    const next = new Set(painted.current).add(index);
    painted.current = next;
    setColored(next);
    if (next.size === picture.areas.length) {
      setMessage(onFinish() ? '⭐ You colored the whole picture!' : 'You colored the whole picture!');
    } else {
      setMessage('Nice! Find another space to color.');
    }
  }

  function paintAt(board: SVGSVGElement, x: number, y: number) {
    const area = document.elementFromPoint(x, y)?.closest('[data-color-area]');
    if (area && board.contains(area)) paint(Number(area.getAttribute('data-color-area')));
  }

  function startDrag(event: PointerEvent<SVGSVGElement>) {
    if (event.button !== 0 || drag.current || done) return;
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
    paintAt(event.currentTarget, event.clientX, event.clientY);
  }

  function moveDrag(event: PointerEvent<SVGSVGElement>) {
    const previous = drag.current;
    if (previous?.id !== event.pointerId) return;
    const coalesced = event.nativeEvent.getCoalescedEvents?.() ?? [];
    for (const sample of [...coalesced, event]) {
      const dx = sample.clientX - previous.x;
      const dy = sample.clientY - previous.y;
      const steps = Math.ceil(Math.hypot(dx, dy) / 8);
      for (let step = 1; step <= steps; step++) {
        paintAt(event.currentTarget, previous.x + dx * step / steps, previous.y + dy * step / steps);
      }
      previous.x = sample.clientX;
      previous.y = sample.clientY;
    }
  }

  function stopDrag(event: PointerEvent<SVGSVGElement>) {
    if (drag.current?.id === event.pointerId) drag.current = null;
  }

  return <>
    <div className="ps-crayons" role="group" aria-label="Numbered crayons">
      {numbers.map((number) => <button key={number} type="button" className="ps-crayon"
        aria-label={`Crayon ${number}, ${crayons[number].name}`} aria-pressed={selected === number} disabled={done}
        onClick={() => {
          setSelected(number);
          setMessage(`Color the spaces marked ${number}.`);
        }}>
        <span className="ps-crayon-stick" style={{ background: crayons[number].color }}>{number}</span>
        <span>{crayons[number].name}</span>
      </button>)}
    </div>
    <svg className="ps-drawing-board ps-color-board" viewBox="0 0 300 250" role="group"
      aria-label={`${picture.name} coloring picture`} onPointerDown={startDrag} onPointerMove={moveDrag}
      onPointerUp={(event) => { moveDrag(event); stopDrag(event); }}
      onPointerCancel={stopDrag} onLostPointerCapture={stopDrag}>
      <defs>
        <linearGradient id={rainbow} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ef718c" />
          <stop offset="27%" stopColor="#ffd55e" />
          <stop offset="50%" stopColor="#92dfa9" />
          <stop offset="74%" stopColor="#65c6ec" />
          <stop offset="100%" stopColor="#b899eb" />
        </linearGradient>
      </defs>
      {picture.name === 'Butterfly' && <path className="ps-color-detail" d="M144 104 Q137 79 122 75 M156 104 Q163 79 178 75" />}
      {picture.name === 'Kite' && <path className="ps-color-detail" d="M150 176 Q162 187 150 202 Q141 217 153 234" />}
      {picture.areas.map(([part, number, , , outline], index) => {
        const filled = colored.has(index);
        const fill = filled ? (number === 6 ? `url(#${rainbow})` : crayons[number].color) : '#fffdf8';
        return <path key={part} className="ps-color-area" data-color-area={index} d={outline} fill={fill}
          role="button" aria-label={`${part}, number ${number}${filled ? ', colored' : ''}`}
          aria-disabled={filled} tabIndex={filled ? -1 : 0}
          onClick={(event) => { if (event.detail === 0) paint(index); }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              paint(index);
            }
          }} />;
      })}
      {picture.areas.map(([part, number, x, y], index) => !colored.has(index) &&
        <text key={part} className="ps-color-number" x={x} y={y} aria-hidden="true">{number}</text>)}
    </svg>
    <p className="ps-drawing-progress">{colored.size} of {picture.areas.length} spaces colored</p>
    <p className="ps-drawing-status" role="status">{message}</p>
    {done && <button type="button" className="ps-go" onClick={onNext}>Next picture →</button>}
  </>;
}
