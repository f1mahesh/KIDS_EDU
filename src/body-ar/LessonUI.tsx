import { useEffect, useRef, useState } from 'react'
import { Flower2, Gem, RefreshCw } from 'lucide-react'
import type { Round } from './game'
import { drawFigure } from './art'
import { mannequin, moves, type Move } from './pose'
import { lanes } from './lavaWorldBackdrop'

export function DanceIcon({move}:{move:Move}){
  const canvas=useRef<HTMLCanvasElement>(null)
  useEffect(()=>{
    const c=canvas.current!.getContext('2d')!
    c.clearRect(0,0,180,122)
    drawFigure(c,mannequin(90,103,202,move),'child')
  },[move])
  return <canvas ref={canvas} width="180" height="122" aria-hidden="true"/>
}

export function PatternStrip({round:g,repeat}:{round:Round;repeat:()=>void}){
  const row=g.pattern!
  const last=row.length-1
  return <div className={'ba-instruction ba-dance'+(g.showing?' good':'')}>
    <div className="ba-dance-title">
      <span aria-live="polite">{g.message}</span>
      <span className="ba-flowers"><Flower2 size={22}/>{Math.min(g.total,g.index+Number(g.showing))} / {g.total}</span>
    </div>
    <div className="ba-phrase">
      <div className="ba-beats" role="img" aria-label={row.map((m,i)=>i===last && !g.waiting?'What comes next?':moves[m]).join(', ')}>
        {row.map((m,i)=>{
          const blank=i===last && !g.waiting
          const highlight=g.retrying && i<(g.step<2?2:3)
          return <span key={i} data-beat={blank?'blank':m}
            className={highlight?'hint':g.demoBeat===i?'playing':i===last && g.showing?'solved':''}>
            {blank?'?':<DanceIcon move={m}/>}
          </span>
        })}
      </div>
      <button className="ba-icon" aria-label="Replay pattern" title="Replay pattern" disabled={g.waiting} onClick={repeat}><RefreshCw size={19}/></button>
    </div>
  </div>
}

function Star(){
  return <svg viewBox="0 0 42 42" aria-hidden="true">
    <path d="M19 4Q21 0 23 4L28 14L39 15Q43 16 39 20L31 27L33 37Q34 41 30 39L21 34L11 39Q8 41 9 37L11 27L3 20Q0 16 4 15L14 14Z" fill="#ffcb38" stroke="#fff3a1" strokeWidth="1.4"/>
    <path d="m21 5 1 16-16-4 10-1Z" fill="#fff39b"/>
    <path d="m38 18-17 4 10 15-2-11Z" fill="#ff9f36"/>
  </svg>
}

export function IslandBoard({round:g,refresh,paused}:{round:Round;refresh:()=>void;paused:boolean}){
  const [World,setWorld]=useState<typeof import('./LavaWorld').default>()
  const [reduced]=useState(()=>matchMedia('(prefers-reduced-motion: reduce)').matches)
  const q=g.question!
  useEffect(()=>{
    // The static illustrated islands remain playable while the 3D scene loads,
    // including an offline visit where the optional 3D chunk is unavailable.
    void import('./LavaWorld').then(m=>setWorld(()=>m.default)).catch(()=>{})
  },[])
  return <>
    {World && <World selected={g.selection} step={g.step} won={g.showing} reduced={reduced} paused={paused}/>}
    <div className="ba-island-progress" aria-label="Islands crossed"><Gem size={21}/>{Math.min(g.total,g.index+Number(g.showing))} / {g.total}</div>
    <div className={'ba-sum ba-instruction'+(g.showing?' good':'')} aria-live="polite">
      <span>{g.message}</span>
      {q.stars && <div className="ba-star-row" role="img" aria-label={q.stars+' stars'}>
        {Array.from({length:q.stars},(_,i)=><Star key={i}/>)}
      </div>}
      {q.puzzle && !g.showing && <b>{q.puzzle}</b>}
    </div>
    {q.numbers.map((value,i)=><button type="button" key={i} className="ba-island"
      data-target={value} data-selected={i===g.selection} data-won={g.showing}
      style={{left:lanes[i]*100+'%'}} disabled={g.waiting}
      onClick={()=>{g.choose(String(value));refresh()}}>{value}</button>)}
    {g.options.camera && !g.waiting && <div className="ba-lane-guide">
      <span>{g.islands.lowerHands?'Lower your hands':g.islands.lane<0?'Start in the middle':
        g.held[0]>0?'Hold still':g.seated?'Lean to choose. Hands up to cross!':'Step to choose. Hands up to cross!'}</span>
      <progress max={1} value={g.held[0]} aria-label="Crossing hold"/>
    </div>}
  </>
}
