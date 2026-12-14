import { useLayoutEffect, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import { advanceTrace, traceDistance } from './traceProgress';
import type { TracePoint } from './traceProgress';
import './drawingGames.css';

const uppercase = {
  A: ['M120 44 L53 194', 'M120 44 L187 194', 'M82 129 H158'],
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

type Letter = keyof typeof uppercase;
type Mark = string | TracePoint;
type LetterCase = 'uppercase' | 'lowercase';

const lowercase: Record<Letter, readonly Mark[]> = {
  A: ['M159 113 C141 82 78 87 76 143 C74 193 123 212 159 174', 'M159 98 V194'],
  B: ['M78 44 V194', 'M78 117 C107 78 165 91 165 145 C165 196 116 212 78 172'],
  C: ['M161 111 C124 77 77 93 77 146 C77 195 128 210 161 178'],
  D: ['M161 114 C130 79 76 90 76 145 C76 195 129 211 161 174', 'M161 44 V194'],
  E: ['M75 140 H163 C161 78 76 81 75 145 C73 193 126 212 161 179'],
  F: ['M154 51 C117 29 103 53 103 94 V194', 'M76 105 H145'],
  G: ['M158 113 C128 83 78 89 76 142 C74 188 122 207 158 172', 'M158 98 V190 C158 223 127 236 91 216'],
  H: ['M78 44 V194', 'M78 127 C102 88 162 82 162 130 V194'],
  I: ['M120 98 V194', { x: 120, y: 62 }],
  J: ['M143 98 V185 C143 220 121 235 89 217', { x: 143, y: 62 }],
  K: ['M78 44 V194', 'M161 98 L78 154', 'M115 131 L166 194'],
  L: ['M119 44 V194'],
  M: ['M53 98 V194', 'M53 127 C72 90 119 85 119 130 V194', 'M119 127 C138 90 186 85 186 130 V194'],
  N: ['M77 98 V194', 'M77 127 C101 90 163 82 163 130 V194'],
  O: ['M120 96 C62 96 62 196 120 196 C178 196 178 96 120 96'],
  P: ['M79 98 V222', 'M79 119 C113 79 165 92 165 144 C165 195 113 211 79 172'],
  Q: ['M160 115 C128 80 76 90 76 145 C76 193 127 211 160 172', 'M160 98 V222'],
  R: ['M93 98 V194', 'M93 130 C102 104 128 89 151 104'],
  S: ['M159 110 C135 87 83 89 81 118 C80 151 160 137 160 171 C160 205 103 206 78 182'],
  T: ['M110 65 V167 C110 192 125 201 149 188', 'M83 104 H147'],
  U: ['M78 98 V159 C78 203 133 207 161 172', 'M161 98 V194'],
  V: ['M71 98 L120 194 L169 98'],
  W: ['M50 98 L83 194 L120 118 L157 194 L190 98'],
  X: ['M76 98 L164 194', 'M164 98 L76 194'],
  Y: ['M75 98 L120 172', 'M169 98 L96 222'],
  Z: ['M76 98 H164 L76 194 H164']
};

const alphabet = Object.keys(uppercase) as Letter[];
const themes = {
  cat: { label: 'Cat', character: '🐱', finish: '🧶', instructions: 'Follow the paw prints to the yarn.' },
  train: { label: 'Train', character: '🚂', finish: '🚉', instructions: 'Follow the tracks to the station.' },
  bird: { label: 'Bird', character: '🐦', finish: '🪺', instructions: 'Follow the flight path to the nest.' }
} as const;
type Theme = keyof typeof themes;
const themeChoices = Object.keys(themes) as Theme[];
type TraceNotice = 'start' | 'next' | 'follow' | 'resume' | 'complete' | 'star';

export function LetterTracingGame({ speak, onWin, onCorrect }: {
  speak: (text: string) => void; onWin: () => void; onCorrect: () => void;
}) {
  const [letter, setLetter] = useState<Letter>('A');
  const [letterCase, setLetterCase] = useState<LetterCase>('uppercase');
  const [theme, setTheme] = useState<Theme>('cat');
  const [reset, setReset] = useState(0);
  const earned = useRef(new Set<string>());
  const heading = useRef<HTMLHeadingElement>(null);
  const glyph = letterCase === 'uppercase' ? letter : letter.toLowerCase();
  const marks = letterCase === 'uppercase' ? uppercase[letter] : lowercase[letter];

  useLayoutEffect(() => heading.current?.focus({ preventScroll: true }), []);

  function nextLetter() {
    setLetter(alphabet[(alphabet.indexOf(letter) + 1) % alphabet.length]);
    heading.current?.focus({ preventScroll: true });
  }

  return <section className="ps-starter ps-violet ps-drawing">
    <h1 ref={heading} tabIndex={-1}>Letter Tracing</h1>
    <div className="ps-case-picker" role="group" aria-label="Letter case">
      <button type="button" aria-pressed={letterCase === 'uppercase'} onClick={() => setLetterCase('uppercase')}>
        <span aria-hidden="true">A</span> Big letters
      </button>
      <button type="button" aria-pressed={letterCase === 'lowercase'} onClick={() => setLetterCase('lowercase')}>
        <span aria-hidden="true">a</span> Small letters
      </button>
    </div>
    <div className="ps-case-picker ps-trace-themes" role="group" aria-label="Choose a tracing character">
      {themeChoices.map((choice) => <button key={choice} type="button" className={`ps-trace-theme-${choice}`}
        aria-pressed={theme === choice} onClick={() => setTheme(choice)}>
        <span aria-hidden="true">{themes[choice].character}</span> {themes[choice].label}
      </button>)}
    </div>
    <div className="ps-drawing-tools">
      <label className="ps-drawing-picker">Letter
        <select value={letter} onChange={(event) => setLetter(event.target.value as Letter)}>
          {alphabet.map((choice) => <option key={choice} value={choice}>
            {letterCase === 'uppercase' ? choice : choice.toLowerCase()}
          </option>)}
        </select>
      </label>
      <button type="button" className="ps-listen" onClick={() => speak(
        `Trace ${letterCase === 'uppercase' ? 'big' : 'small'} ${letter}. Start at the ${theme}. ${themes[theme].instructions} Lift your finger any time, then start again at the ${theme}.`
      )}>🔊 Hear steps</button>
      <button type="button" className="ps-listen" onClick={() => setReset((version) => version + 1)}>Start over</button>
    </div>
    <TraceBoard key={`${glyph}-${reset}`} glyph={glyph} marks={marks} letterCase={letterCase} theme={theme} onFinish={() => {
      onCorrect();
      const first = !earned.current.has(glyph);
      if (first) {
        earned.current.add(glyph);
        onWin();
      }
      return first;
    }} onNext={nextLetter} />
  </section>;
}

function TraceBoard({ glyph, marks, letterCase, theme, onFinish, onNext }: {
  glyph: string; marks: readonly Mark[]; letterCase: LetterCase; theme: Theme; onFinish: () => boolean; onNext: () => void;
}) {
  const [strokes, setStrokes] = useState<TracePoint[][]>([]);
  const [line, setLine] = useState(0);
  const [reached, setReached] = useState(0);
  const [notice, setNotice] = useState<TraceNotice>('start');
  const nextButton = useRef<HTMLButtonElement>(null);
  const guides = useRef<(SVGPathElement | null)[]>([]);
  const attempt = useRef<{ pointer: number; lastPoint: TracePoint; reached: number } | null>(null);
  const done = line === marks.length;
  const stroke = strokes[line];
  const endIndex = (stroke?.length ?? 1) - 1;
  const start = stroke?.[reached];
  const end = stroke?.[endIndex];
  const guideArrow = stroke?.[Math.min(reached + 7, endIndex - 1)];
  const isDot = typeof marks[line] === 'object';
  const activePath = marks[line];
  const { label, character, finish, instructions } = themes[theme];
  const messages: Record<TraceNotice, string> = {
    start: isDot ? `Tap the ${theme}.` : `Start at the ${theme}.`,
    next: isDot ? `Nice! Tap the ${theme}.` : `Nice! Find the ${theme}.`,
    follow: instructions,
    resume: `Keep going from the ${theme}.`,
    complete: `You traced ${glyph}!`,
    star: `⭐ You traced ${glyph}!`
  };

  useLayoutEffect(() => {
    setStrokes(marks.map((mark, index) => {
      if (typeof mark !== 'string') return [mark];
      const guide = guides.current[index]!;
      const length = guide.getTotalLength();
      const steps = Math.ceil(length / 4);
      return Array.from({ length: steps + 1 }, (_, step) => guide.getPointAtLength(step * length / steps));
    }));
  }, [marks]);

  function finishStroke() {
    attempt.current = null;
    setLine(line + 1);
    setReached(0);
    if (line + 1 === marks.length) {
      setNotice(onFinish() ? 'star' : 'complete');
      requestAnimationFrame(() => nextButton.current?.focus());
      return;
    }
    setNotice('next');
  }

  function startStroke(event: PointerEvent<SVGSVGElement>) {
    if (event.button !== 0 || attempt.current || !start) return;
    const matrix = event.currentTarget.getScreenCTM()?.inverse();
    if (!matrix) return;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix);
    if (traceDistance(point, start) > 28) {
      setNotice(reached ? 'resume' : 'start');
      return;
    }
    if (isDot) {
      finishStroke();
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    attempt.current = { pointer: event.pointerId, lastPoint: point, reached };
    setNotice('follow');
  }

  function draw(event: PointerEvent<SVGSVGElement>) {
    const active = attempt.current;
    if (!stroke || active?.pointer !== event.pointerId) return;
    const matrix = event.currentTarget.getScreenCTM()?.inverse();
    if (!matrix) return;
    const samples = event.nativeEvent.getCoalescedEvents?.() ?? [];
    for (const sample of [...samples, event]) {
      const point = new DOMPoint(sample.clientX, sample.clientY).matrixTransform(matrix);
      active.reached = advanceTrace(stroke, active.reached, active.lastPoint, point);
      if (active.reached === endIndex) {
        finishStroke();
        return;
      }
      active.lastPoint = point;
    }
    setReached(active.reached);
  }

  function pause(event: PointerEvent<SVGSVGElement>) {
    if (attempt.current?.pointer !== event.pointerId) return;
    setNotice(attempt.current.reached ? 'resume' : 'start');
    attempt.current = null;
  }

  return <>
    <div className="ps-trace-instructions">
      <p className="ps-drawing-progress">{done ? 'Letter complete' : `Stroke ${line + 1} of ${marks.length}`}</p>
      <p className="ps-drawing-status" role="status">{messages[notice]}</p>
    </div>
    <svg className={`ps-drawing-board ps-trace-board ps-trace-theme-${theme}`} viewBox="0 0 240 248" role="img"
      aria-label={`${label} tracing path for ${letterCase} ${glyph}`}
      onPointerDown={startStroke} onPointerMove={draw}
      onPointerUp={(event) => { draw(event); pause(event); }} onPointerCancel={pause} onLostPointerCapture={pause}>
      <path className="ps-writing-rules" d={letterCase === 'uppercase'
        ? 'M16 44 H224 M16 119 H224 M16 194 H224' : 'M16 44 H224 M16 98 H224 M16 194 H224 M16 222 H224'} />
      {marks.map((mark, index) => {
        const className = index < line ? 'ps-trace-track is-done'
          : index === line ? 'ps-trace-track is-active' : 'ps-trace-track';
        if (typeof mark !== 'string') {
          return <circle key={index} className={`${className} ps-trace-dot`} cx={mark.x} cy={mark.y} r="8" />;
        }
        return <path key={index} className={className} d={mark}
          ref={(node) => { guides.current[index] = node; }} />;
      })}
      {typeof activePath === 'string' && <>
        {theme === 'cat' && stroke?.map((point, index) => index > 0 && index < endIndex - 4 && index % 8 === 0 &&
          <text key={index} className="ps-trace-print" x={point.x} y={point.y}>🐾</text>)}
        {theme === 'train' && <>
          <path className="ps-trace-rails" d={activePath} />
          <path className="ps-trace-rail-gap" d={activePath} />
          <path className="ps-trace-sleepers" d={activePath} />
        </>}
        {theme === 'bird' && <path className="ps-trace-flight" d={activePath} />}
        {reached > 0 && <path className="ps-trace-track is-done"
          pathLength={1} strokeDasharray={`${reached / endIndex} 1`} d={activePath} />}
      </>}
      {end && !isDot && <g className="ps-trace-destination" transform={`translate(${end.x} ${end.y})`}>
        <circle r="12" />
        <text>{finish}</text>
      </g>}
      {start && guideArrow && <path className="ps-trace-arrow" d="M-6 -4 L0 0 L-6 4"
        transform={`translate(${guideArrow.x} ${guideArrow.y}) rotate(${Math.atan2(guideArrow.y - start.y, guideArrow.x - start.x) * 180 / Math.PI})`} />}
      {start && <g className="ps-trace-character" transform={`translate(${start.x} ${start.y})`}>
        <circle r="15" />
        <text>{character}</text>
      </g>}
    </svg>
    {done && <button ref={nextButton} type="button" className="ps-go" onClick={onNext}>Next letter →</button>}
  </>;
}
