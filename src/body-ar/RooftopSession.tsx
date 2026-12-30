import { useEffect, useRef, useState } from 'react'
import { getKidApp } from '../types/kidapp'
import '../rooftop/rooftop.css'

type Props = { camera:boolean; rear:boolean; sound:boolean; exit:()=>void }

export function RooftopSession({ camera, rear, sound, exit }:Props){
  const mount=useRef<HTMLDivElement>(null)
  const [status,setStatus]=useState('Opening Rooftop Rescue…')
  useEffect(()=>{
    const session=new AbortController()
    const {signal}=session
    import('../rooftop/game').then(({startRooftopRescue})=>{
      if(signal.aborted)return
      startRooftopRescue(mount.current!,{camera,rear,signal,sounds:sound?getKidApp()?.AudioEngine:undefined})
      setStatus('')
      mount.current?.querySelector<HTMLElement>('#rr-heading')?.focus()
    }).catch(error=>{
      if(signal.aborted)return
      console.error(error)
      setStatus('The 3D game could not open. Go back and try again.')
    })
    return ()=>session.abort()
  },[camera,rear,sound])

  return <main className="rr-session" data-game="rooftop" onClick={event=>{
    if((event.target as Element).closest('[data-rooftop-exit]'))exit()
  }}>
    {status && <div className="rr-loading">
      <button type="button" onClick={exit}>← Back</button>
      <span role="status">{status}</span>
    </div>}
    <div className="rr-mount" ref={mount}/>
  </main>
}
