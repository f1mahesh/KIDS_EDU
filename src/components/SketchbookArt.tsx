import type { FirstGame } from './starterRounds';

const pen = { stroke: '#352d47', strokeWidth: 3, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' } as const;

export function Spark() {
  return <svg {...pen} viewBox="0 0 52 50" aria-hidden="true">
    <path fill="#ffcc48" d="M20 14 26 4Q29 0 31 6L35 17 47 20Q52 22 46 26L37 33 37 44Q37 49 31 46L22 40 11 44Q5 46 7 39L10 28 3 19Q0 14 6 14Z"/>
    <path d="m15 19-6-.5m18-10-2 4" stroke="#fff4b1"/>
    <path d="M18 24v2m12-1v2m-10 4q3 4 7 1" strokeWidth="2.6"/>
  </svg>;
}

export function Fox() {
  return <svg {...pen} className="ps-fox" viewBox="0 0 120 100" aria-hidden="true">
    <path fill="#fc8b36" d="M17 49C10 33 13 8 17 6Q23 3 44 21Q58 16 73 20Q97 2 100 7Q105 12 101 46L109 53 105 56 112 62Q105 83 62 90Q22 88 8 66L14 62 8 58Z"/>
    <path fill="#ffbc98" strokeWidth="2.2" d="M21 36Q17 13 22 16L36 26ZM83 25Q98 8 94 23L93 35Z"/>
    <path stroke="none" fill="#fff6db" d="M10 66Q33 52 59 69Q84 49 110 62Q98 86 62 88Q26 85 10 66"/>
    <path d="m53 28-6-12 10 5 4-13 7 11" fill="#fc8b36"/>
    <path d="M40 41q-4-2-7 2m44-3q4-2 7 2" strokeWidth="2.2"/>
    <g fill="#352d47" stroke="none">
      <ellipse cx="39" cy="52" rx="4" ry="5.3"/><ellipse cx="79" cy="51" rx="4" ry="5.3"/>
      <path d="M52 59Q53 56 66 58Q69 60 60 66Q56 66 52 59"/>
    </g>
    <path d="M50 67Q60 76 69 66Q65 88 50 67Z" fill="#ed7769" strokeWidth="2.3"/>
    <path d="M28 61h5m52-1h5" stroke="#f97864" strokeWidth="6"/>
    <path d="M7 88q50 3 105-2" strokeWidth="2.5"/>
    {[25, 75].map(x => <g key={x} transform={`translate(${x} 79)`}>
      <path fill="#fff4d9" d="M0 9C-1-4 18-4 19 8S1 18 0 9Z"/>
      <path d="m7 9 1 5m4-5 1 4" strokeWidth="2"/>
    </g>)}
  </svg>;
}

export function PaperPlane() {
  return <svg {...pen} viewBox="0 0 210 80" className="ps-plane" aria-hidden="true">
    <path d="M4 60Q39 34 58 57C83 89 105 42 81 43S95 96 145 44" stroke="currentColor" strokeWidth="2.5" strokeDasharray="6 7"/>
    <path d="m139 29 65-23-23 57-18-18-10 12-1-20Z" fill="#bde7ff"/>
    <path d="m153 56 10-11 41-39-52 31Z" fill="#78b9ef" strokeWidth="2.4"/>
    <path d="m149 29 17-6" stroke="white"/>
  </svg>;
}

function Glint({ x, y, size = 1 }: { x: number; y: number; size?: number }) {
  return <path transform={`translate(${x} ${y}) scale(${size})`} d="M0-14Q2-2 11 0Q1 2 0 14Q-2 2-11 0Q-2-2 0-14Z" fill="#ffe36d" strokeWidth="2.5"/>;
}

function Apple() {
  return <g {...pen}>
    <path fill="#ff625a" d="M47 28C83 7 99 43 85 73Q73 99 48 90C28 100 13 83 8 62Q2 37 18 27Q30 18 47 28Z"/>
    <path d="M12 67C26 88 61 92 77 59Q84 43 78 32Q95 47 81 75Q70 96 48 88Q25 97 12 67" fill="#df414b" stroke="none"/>
    <path d="M36 31Q47 36 56 30M47 31Q48 17 40 9" strokeWidth="4"/>
    <path d="M48 21Q52 1 76 5Q68 24 48 21Z" fill="#86c84e"/>
    <path d="m51 20 13-9" strokeWidth="2"/>
    <path d="M19 48Q20 38 29 36" stroke="#fff2d5" strokeWidth="6"/>
    <path d="M19 58v1" stroke="#fff2d5" strokeWidth="4"/>
    <path d="m62 79 5-5m1 5 7-8" stroke="#b13843" strokeWidth="2"/>
  </g>;
}

export function Fruit({ pear = false }: { pear?: boolean }) {
  return <svg {...pen} aria-hidden="true" viewBox="0 0 96 98">
    {pear ? <>
      <path fill="#bbd94f" d="M29 37Q32 20 48 21T68 39C71 52 86 57 82 76S57 94 48 92C18 98 2 75 20 54Q27 46 29 37Z"/>
      <path d="M48 22Q47 11 55 5M47 18Q42 3 23 6Q30 23 47 18Z" fill="#64b569"/>
      <path d="M26 69q0-6 6-12" stroke="#ffffcf" strokeWidth="7"/>
      <path d="m62 74 5-6m-2 11 8-10" stroke="#789e33" strokeWidth="2"/>
    </> : <Apple/>}
  </svg>;
}

const blocks = [
  { x: 111, y: 7, turn: 6, front: '#ffe59a', side: '#f7ac34', ink: '#b55e25', letter: 'A' },
  { x: 69, y: 76, turn: -8, front: '#ffb6ac', side: '#ed7267', ink: '#ba3a4d', letter: 'B' },
  { x: 150, y: 79, turn: 6, front: '#a9e3ff', side: '#60a9e2', ink: '#24629a', letter: 'C' }
];

function Butterfly() {
  return <g strokeWidth="2.5">
    <path fill="#aa82ef" d="M44 37C33 11 2 7 6 27Q7 45 22 49C3 61 25 88 44 57C58 85 86 68 66 49C87 45 91 11 73 16Q57 17 44 37Z"/>
    <path fill="#ffb9df" d="M44 47Q15 44 17 63Q22 80 44 57Q56 77 69 67Q78 51 44 47Z"/>
    <path d="M43 37Q43 24 33 21M46 36Q47 24 55 20"/>
    <path d="M40 44Q33 34 44 33Q54 33 49 44Q51 59 44 62Q38 60 40 44Z" fill="#ffd459"/>
    <path d="m17 27 6 6m47-6-6 6" strokeWidth="7" stroke="#fff1ca"/>
    <path d="M27 60h1m31 0h1" strokeWidth="6" stroke="#ef6988"/>
  </g>;
}

export function GameArt({ game }: { game: FirstGame }) {
  return <svg {...pen} className="ps-game-art" viewBox="0 0 300 162" aria-hidden="true">
    <path d="M43 142Q135 132 251 141Q267 148 147 152Q44 151 43 142" stroke="none" fill="#382b541b"/>
    {game === 'count' ? <>
      <g transform="translate(101 2) rotate(7 48 48)"><Apple/></g>
      <g transform="translate(47 43) rotate(-13 48 48) scale(1.07)"><Apple/></g>
      <g transform="translate(146 46) rotate(10 48 48) scale(1.05)"><Apple/></g>
      <Glint x={69} y={28} size={.78}/><Glint x={244} y={41}/>
      <path d="m26 82 10 6m0-20 7 8m215 33 10-6" stroke="#499273"/>
    </> : game === 'letters' ? <>
      {blocks.map(({ x, y, turn, front, side, ink, letter }) => <g key={letter} transform={`translate(${x} ${y}) rotate(${turn} 38 34)`}>
        <path fill={side} d="M3 9 16 1H73Q78 1 78 7V59L65 71H3Z"/>
        <path d="m5 10 12-8h58l-11 9Z" fill="#fff4d9" stroke="none"/>
        <path d="m65 11 11-8m-6 56 4-4m-4-2 4-4" strokeWidth="2"/>
        <rect x="1" y="10" width="64" height="62" rx="6" fill={front}/>
        <rect x="7" y="16" width="52" height="50" rx="4" stroke={ink} strokeWidth="1.8"/>
        <text x="33" y="57" fontSize="46" fill={ink} fontWeight="650" stroke="none" textAnchor="middle">{letter}</text>
      </g>)}
      <Glint x={65} y={49}/><Glint x={244} y={72} size={.65}/>
      <path d="m211 37 7-11m2 21 13-7M48 105l-12-4" stroke="#9470ca"/>
    </> : <>
      {[-1, 1].map(side => <g key={side} transform={`translate(${side < 0 ? 51 : 143} 21) rotate(${side * 12} 51 60)`}>
        <rect width="102" height="120" y="4" rx="12" fill="#ffab83"/>
        <rect width="102" height="120" rx="12" fill="#fffcf1"/>
        <rect x="8" y="8" width="86" height="104" rx="7" stroke="#e09972" strokeDasharray="4 5" strokeWidth="2"/>
        <g transform="translate(6 16)"><Butterfly/></g>
      </g>)}
      <Glint x={30} y={100} size={.8}/><Glint x={267} y={30} size={.82}/>
      <path d="m24 43 11 5m-2-18 9 10m224 58 9-6" stroke="#ce7658"/>
    </>}
  </svg>;
}
