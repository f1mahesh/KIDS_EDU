import { memo } from 'react';

export const worlds = ['Galaxy', 'Ocean', 'Forest', 'Neon'] as const;
export type World = typeof worlds[number];

function Galaxy() {
  return <>
    <svg className="glow-planet" viewBox="0 0 240 200">
      <defs>
        <radialGradient id="gs-planet" cx=".32" cy=".2" r=".84">
          <stop stopColor="#f5aeff" /><stop offset=".48" stopColor="#9169d6" />
          <stop offset=".86" stopColor="#483485" /><stop offset="1" stopColor="#241b50" />
        </radialGradient>
        <clipPath id="gs-globe"><circle cx="120" cy="100" r="60" /></clipPath>
      </defs>
      <g transform="rotate(-26 120 100)">
        <ellipse cx="120" cy="100" rx="110" ry="23" fill="none" stroke="#cd9bfe" strokeWidth="11" opacity=".65" />
        <circle cx="120" cy="100" r="60" fill="url(#gs-planet)" />
        <g clipPath="url(#gs-globe)" fill="none" stroke="#ffcbf7" opacity=".24">
          <path d="M51 67Q123 98 184 66M42 115Q135 155 199 110" strokeWidth="10" />
          <path d="M45 83Q119 111 189 81M47 48Q95 72 180 51" strokeWidth="4" />
        </g>
        <path d="M10 100a110 23 0 0 0 220 0" fill="none" stroke="#dab6ff" strokeWidth="11" />
        <ellipse cx="120" cy="100" rx="119" ry="30" fill="none" stroke="#ffe1ff" opacity=".65" strokeWidth="1.5"
          strokeDasharray="330 180" strokeDashoffset="47" />
      </g>
    </svg>
    <svg className="glow-horizon" viewBox="0 0 1200 240" preserveAspectRatio="none">
      <path fill="#46327d" d="M0 6 80 99 138 76 266 157 401 119 603 204 830 109 946 145 1120 44 1200 70V240H0Z" />
      <path fill="#201753" d="M0 39 160 128 265 119 422 176 650 200 806 142 902 166 1200 48V240H0Z" />
      <path fill="#0e0b2e" d="M0 66 270 169 560 216 775 168 900 196 1200 90V240H0Z" />
    </svg>
  </>;
}

function Ocean() {
  return <>
    <svg className="glow-jelly" viewBox="0 0 160 226" fill="none" stroke="#85faff" strokeWidth="4" strokeLinecap="round">
      <path d="M18 86C18 5 142 5 142 86Q128 103 111 86Q95 104 79 86Q64 103 49 86Q36 103 18 86Z" fill="#4acce5" fillOpacity=".45" />
      <path d="M44 66Q51 44 73 43M42 96Q56 121 40 146T48 199M68 103Q84 122 68 139T69 174M95 102Q113 122 95 143T100 212M119 95Q144 129 124 159" />
    </svg>
    <svg className="glow-horizon" viewBox="0 0 1200 240" preserveAspectRatio="none">
      {Array.from({ length: 28 }, (_, i) => <path key={i} transform={`translate(${(i * 277) % 1200} 240) scale(${.3 + (i % 5) * .16})`}
        fill={i % 2 ? '#247891' : '#0b495f'} d="M0 0C-38-55 23-106-13-186C49-128-16-66 17 0Z" />)}
      <path fill="#04162c" d="M0 112Q149 116 221 175T525 201T881 191T1200 120V240H0Z" />
    </svg>
  </>;
}

function Forest() {
  return <svg className="glow-horizon" viewBox="0 0 1200 240" preserveAspectRatio="none">
    <path fill="#106152" d="M0 24Q550 250 1200 34V240H0Z" />
    {Array.from({ length: 50 }, (_, i) => {
      const x = (i * 371) % 1200;
      const h = (.25 + .75 * Math.abs(x - 600) / 600) * (.64 + (i % 6) * .09);
      return <path key={i} fill={i < 26 ? '#093f40' : '#04282e'}
        transform={`translate(${x} 240) scale(${h})`} d="M0-225 39-137 23-140 59-73 36-79 80-10 7-10V0H-7V-10H-80L-36-79-59-73-23-140-39-137Z" />;
    })}
    <path fill="#03171f" d="M0 121Q141 153 300 215T1200 132V240H0Z" />
  </svg>;
}

function Neon() {
  return <svg className="glow-horizon" viewBox="0 0 1200 240" preserveAspectRatio="none">
    <path fill="#130a31" d="M0 0H1200V240H0Z" />
    <g fill="none" stroke="#ff66fc" strokeWidth="1.5">
      {Array.from({ length: 23 }, (_, i) => <path key={i} d={`M${600 + (i - 11) * 19} 0L${600 + (i - 11) * 165} 240`} />)}
      {Array.from({ length: 10 }, (_, i) => <path key={i} d={`M0 ${i * i * 2.9 + 1}h1200`} />)}
    </g>
  </svg>;
}

export const WorldArt = memo(function WorldArt({ world }: { world: World }) {
  return <div className="glow-world" aria-hidden="true">
    {world === 'Galaxy' ? <Galaxy /> : world === 'Ocean' ? <Ocean /> : world === 'Forest' ? <Forest /> : <Neon />}
    <svg className="glow-dust" width="100%" height="100%">
      {Array.from({ length: world === 'Ocean' ? 27 : 124 }, (_, i) => {
        const radius = 1 + (i * 13 % 27) / 15;
        return <circle key={i} cx={((i * 461) % 1009) / 10 + '%'} cy={((i * 813) % 997) / 10 + '%'}
          r={world === 'Ocean' ? radius * 4 : radius * .7} opacity={.14 + (i % 12) * .048} />;
      })}
    </svg>
  </div>;
});
