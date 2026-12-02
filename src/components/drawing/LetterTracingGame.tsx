import { useLayoutEffect, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import './drawingGames.css';

const letters = {
  A: ['M53 194 L120 44 L187 194', 'M82 129 H158'],
  B: ['M69 44 V194', 'M69 44 H119 C190 44 190 115 119 115 H69', 'M69 115 H125 C204 115 204 194 125 194 H69'],
  C: ['M178 63 C163 48 145 42 122 42 C28 42 28 196 122 196 C145 196 163 190 178 175'],
  D: ['M69 44 V194', 'M69 44 H106 C219 44 219 194 106 194 H69'],
  E: ['M72 44 V194', 'M72 44 H175', 'M72 117 H157', 'M72 194 H175'],
  F: ['M72 44 V194', 'M72 44 H175', 'M72 117 H157'],
  G: ['M176 62 C160 48 144 42 121 42 C25 42 25 196 121 196 C144 196 162 189 178 173 V126 H128'],
  H: ['M64 44 V194', 'M176 44 V194', 'M64 115 H176'],
  I: ['M74 44 H166', 'M120 44 V194', 'M74 194 H166'],
  J: ['M91 44 H174', 'M154 44 V149 C154 181 137 195 110 195 C87 195 72 185 64 171'],
  K: ['M68 44 V194', 'M177 44 L68 131', 'M108 99 L183 194'],
  L: ['M70 44 V194 H175'],
  M: ['M52 194 V44 L120 132 L188 44 V194'],
  N: ['M62 194 V44 L178 194 V44'],
  O: ['M120 42 C29 42 29 196 120 196 C211 196 211 42 120 42'],
  P: ['M70 44 V194', 'M70 44 H124 C200 44 200 125 124 125 H70'],
  Q: ['M120 42 C29 42 29 196 120 196 C211 196 211 42 120 42', 'M132 142 L181 199'],
  R: ['M70 44 V194', 'M70 44 H124 C200 44 200 119 124 119 H70', 'M113 119 L177 194'],
  S: ['M174 63 C152 36 78 30 68 73 C57 126 177 104 176 157 C174 207 93 207 62 177'],
  T: ['M54 44 H186', 'M120 44 V194'],
  U: ['M63 44 V141 C63 215 177 215 177 141 V44'],
  V: ['M53 44 L120 194 L187 44'],
  W: ['M42 44 L77 194 L120 84 L163 194 L198 44'],
  X: ['M61 44 L179 194', 'M179 44 L61 194'],
  Y: ['M55 44 L120 123 L185 44', 'M120 123 V194'],
  Z: ['M63 44 H177 L63 194 H177']
} as const;

type Letter = keyof typeof letters;
type Point = { x: number; y: number };
type Stroke = { points: Point[]; spacing: number };
type Attempt = { pointer: number; points: Point[]; reached: number };

const alphabet = Object.keys(letters) as Letter[];
const tolerance = 8;
const initialMessage = 'Touch the green dot to start.';
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

export function LetterTracingGame({ speak, onWin, onCorrect }: {
  speak: (text: string) => void; onWin: () => void; onCorrect: () => void;
}) {
  const [letter, setLetter] = useState<Letter>('A');
  const [reset, setReset] = useState(0);
  const earned = useRef(new Set<Letter>());
  const prompt = 'Start at the green dot. Stay inside the line all the way to the ring.';

  return <section className="ps-starter ps-violet ps-drawing">
    <h1>Letter Tracing</h1>
    <div className="ps-drawing-tools">
      <label className="ps-drawing-picker">Letter
        <select value={letter} onChange={(event) => setLetter(event.target.value as Letter)}>
          {alphabet.map((choice) => <option key={choice}>{choice}</option>)}
        </select>
      </label>
      <button type="button" className="ps-listen" onClick={() => speak(`Trace the letter ${letter}. ${prompt}`)}>🔊 Hear steps</button>
      <button type="button" className="ps-listen" onClick={() => setReset((version) => version + 1)}>Start over</button>
    </div>
    <TraceBoard key={`${letter}-${reset}`} letter={letter} onFinish={() => {
      onCorrect();
      const first = !earned.current.has(letter);
      if (first) {
        earned.current.add(letter);
        onWin();
      }
      return first;
    }} onNext={() => setLetter(alphabet[(alphabet.indexOf(letter) + 1) % alphabet.length])} />
  </section>;
}

function TraceBoard({ letter, onFinish, onNext }: { letter: Letter; onFinish: () => boolean; onNext: () => void }) {
  const paths = letters[letter];
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [finished, setFinished] = useState<Point[][]>([]);
  const [ink, setInk] = useState<Point[]>([]);
  const [message, setMessage] = useState(initialMessage);
  const svgRef = useRef<SVGSVGElement>(null);
  const guides = useRef<(SVGPathElement | null)[]>([]);
  const attempt = useRef<Attempt | null>(null);
  const done = finished.length === paths.length;
  const stroke = strokes[finished.length];
  const endIndex = stroke ? stroke.points.length - 1 : 0;
  const start = stroke?.points[0];
  const end = stroke?.points[endIndex];
  const arrow = stroke?.points[11];
  const arrowFrom = stroke?.points[8];

  useLayoutEffect(() => {
    setStrokes(guides.current.map((path) => {
      const length = path!.getTotalLength();
      const steps = Math.ceil(length / 2);
      const spacing = length / steps;
      return { spacing, points: Array.from({ length: steps + 1 }, (_, i) => path!.getPointAtLength(i * spacing)) };
    }));
  }, []);

  function resetAttempt(nextMessage: string) {
    attempt.current = null;
    setInk([]);
    setMessage(nextMessage);
  }

  function startStroke(event: PointerEvent<SVGSVGElement>) {
    if (event.button !== 0 || attempt.current || !start) return;
    const matrix = event.currentTarget.getScreenCTM()?.inverse();
    if (!matrix) return;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix);
    if (distance(point, start) > tolerance) {
      setMessage(initialMessage);
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    attempt.current = { pointer: event.pointerId, points: [point], reached: 0 };
    setInk([point]);
    setMessage('Follow the line to the ring.');
  }

  function draw(event: PointerEvent<SVGSVGElement>, released = false) {
    const active = attempt.current;
    if (!stroke || !end || active?.pointer !== event.pointerId) return;
    const matrix = svgRef.current?.getScreenCTM()?.inverse();
    if (!matrix) return;
    const window = Math.ceil((tolerance + 4) / stroke.spacing);
    const coalesced = event.nativeEvent.getCoalescedEvents?.() ?? [];
    for (const sample of [...coalesced, event]) {
      const current = new DOMPoint(sample.clientX, sample.clientY).matrixTransform(matrix);
      const previous = active.points[active.points.length - 1];
      const length = distance(previous, current);
      const steps = Math.ceil(length / 2);
      for (let step = 1; step <= steps; step++) {
        const fraction = step / steps;
        const point = { x: previous.x + (current.x - previous.x) * fraction, y: previous.y + (current.y - previous.y) * fraction };
        const low = Math.max(0, active.reached - window);
        const high = Math.min(endIndex, active.reached + window);
        let nearest = active.reached;
        let gap = Infinity;
        for (let i = low; i <= high; i++) {
          const error = distance(point, stroke.points[i]);
          if (error < gap) {
            nearest = i;
            gap = error;
          }
        }
        if (gap > tolerance) {
          resetAttempt('Stay inside the line. Try again from the green dot.');
          return;
        }
        active.reached = Math.max(active.reached, nearest);
      }
      if (length > 0) active.points.push(current);
    }
    if (!released) {
      setInk([...active.points]);
      return;
    }
    const last = active.points[active.points.length - 1];
    if ((endIndex - active.reached) * stroke.spacing > tolerance || distance(last, end) > tolerance) {
      resetAttempt('Go all the way to the ring. Try this line again.');
      return;
    }
    setFinished([...finished, active.points]);
    if (finished.length + 1 === paths.length) {
      resetAttempt(onFinish() ? `⭐ You traced ${letter}!` : `You traced ${letter}!`);
    } else {
      resetAttempt('Nice line! Start at the next green dot.');
    }
  }

  const cancel = (event: PointerEvent<SVGSVGElement>) => {
    if (attempt.current?.pointer === event.pointerId) resetAttempt(initialMessage);
  };

  return <>
    <p className="ps-drawing-progress">{done ? 'Letter complete' : `Line ${finished.length + 1} of ${paths.length}`}</p>
    <svg ref={svgRef} className="ps-drawing-board ps-trace-board" viewBox="0 0 240 232" role="img"
      aria-label={`Tracing board for uppercase ${letter}`}
      onPointerDown={startStroke} onPointerMove={(event) => draw(event)}
      onPointerUp={(event) => draw(event, true)} onPointerCancel={cancel} onLostPointerCapture={cancel}>
      <path className="ps-writing-rules" d="M16 44 H224 M16 119 H224 M16 194 H224" />
      {paths.map((path, i) => <path key={i} ref={(node) => { guides.current[i] = node; }}
        className={i === finished.length ? 'ps-trace-track is-active' : 'ps-trace-track'} d={path} />)}
      {[...finished, ink].map((points, i) => points.length > 0 && <polyline key={i} className="ps-trace-ink"
        points={points.map(({ x, y }) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')} />)}
      {end && <circle className="ps-trace-end" cx={end.x} cy={end.y} r="9" />}
      {arrow && arrowFrom && !ink.length && <path className="ps-trace-arrow" d="M-5 -4 L0 0 L-5 4"
        transform={`translate(${arrow.x} ${arrow.y}) rotate(${Math.atan2(arrow.y - arrowFrom.y, arrow.x - arrowFrom.x) * 180 / Math.PI})`} />}
      {start && !ink.length && <circle className="ps-trace-start" cx={start.x} cy={start.y} r="7" />}
    </svg>
    <p className="ps-drawing-status" role="status">{message}</p>
    {done && <button type="button" className="ps-go" onClick={onNext}>Next letter →</button>}
  </>;
}
