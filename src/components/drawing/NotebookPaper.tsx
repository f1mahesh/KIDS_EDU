import type { PaperSize, Paper } from './notebook';

// Single-storey letterforms. Ascenders reach the top rule, lowercase bowls
// reach the dashed rule and the tails of g, p and y sit below the baseline.
const letters: Record<string, [number, string]> = {
  a: [58, 'M44 45V90 M44 67C44 36 4 38 4 68S44 98 44 67'],
  b: [58, 'M5 0V90 M5 67C5 37 45 38 45 68S5 98 5 67'],
  c: [52, 'M40 51C27 38 4 47 4 68S26 97 40 84'],
  d: [58, 'M44 0V90 M44 67C44 36 4 38 4 68S44 98 44 67'],
  e: [57, 'M5 65H44C44 36 4 38 4 68C4 90 26 96 42 84'],
  g: [58, 'M44 67C44 37 4 38 4 68S44 98 44 67 M44 45V98Q44 131 8 114'],
  h: [57, 'M5 0V90 M5 67C5 40 44 36 44 64V90'],
  i: [24, 'M6 45V90 M6 25v1'],
  l: [24, 'M6 0V90'],
  n: [57, 'M5 45V90 M5 67C5 40 44 36 44 64V90'],
  o: [58, 'M25 45C-3 45 -3 90 25 90S53 45 25 45Z'],
  p: [58, 'M5 45V120 M5 67C5 37 45 38 45 68S5 98 5 67'],
  s: [50, 'M37 51C22 37 0 50 9 61C16 69 44 65 37 82C33 91 15 94 4 84'],
  t: [43, 'M15 14V76Q15 94 32 88 M2 45H33'],
  u: [57, 'M5 45V72C5 98 44 97 44 68 M44 45V90'],
  y: [58, 'M3 45L24 90 M45 45L14 115Q12 120 5 120'],
  A: [83, 'M4 90L36 0L68 90 M15 60H57'],
  B: [75, 'M6 90V0H32C67 0 67 43 32 43H6 M32 43C73 43 73 90 32 90H6'],
  C: [79, 'M64 12C39 -14 5 4 5 45S40 105 64 78']
};

function TraceWord({ word, x }: { word: string; x: number }) {
  return [...word].map((letter, index) => {
    const [advance, path] = letters[letter];
    const start = x;
    x += advance;
    return <path key={index} transform={`translate(${start} 0)`} d={path} />;
  });
}

export function NotebookPaper({ paper, word, size }: { paper: Paper; word?: string; size: PaperSize }) {
  const abc = word === 'Aa Bb Cc';
  return <svg className="nb-paper" viewBox={`0 0 ${size.width} ${size.height}`} aria-hidden="true" fill="none">
    {paper === 'Grid' && <>
      <defs>
        <pattern id="nb-grid" width="30" height="30" patternUnits="userSpaceOnUse">
          <path d="M30 0H0V30" stroke="#a2c4e6" strokeWidth="2" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#nb-grid)" />
    </>}
    {paper === 'Lines' && <>
      {Array.from({ length: Math.ceil(size.height / 150) }, (_, row) => <g key={row} transform={`translate(0 ${18 + row * 150})`}>
        <path d={`M0 0H${size.width}`} stroke="#9dbfeb" strokeWidth="1.5" />
        <path d={`M0 45H${size.width}`} stroke="#a2bcdb" strokeWidth="1.5" strokeDasharray="8 7" />
        <path d={`M0 90H${size.width}`} stroke="#d98e91" strokeWidth="1.8" />
        {word && row < 2 && <g stroke="#4f5871" opacity={row ? .16 : .29} strokeWidth="7"
          strokeLinecap="round" strokeLinejoin="round">
          {(abc ? (row ? ['a', 'b', 'c'] : ['Aa', 'Bb', 'Cc']) : [word, word, word])
            .slice(0, abc ? 3 : 3 - row)
            .map((text, index) => <TraceWord key={index} word={text} x={75 + index * 245} />)}
        </g>}
      </g>)}
      <path d={`M49 0V${size.height}`} stroke="#eaa4a2" strokeWidth="2" />
    </>}
  </svg>;
}
