import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Camera, FlipHorizontal2, Hand, X } from 'lucide-react'
import '../body-ar/body.css'

export function Dialog({children,label,onClose,className}:{children:ReactNode;label:string;onClose?:()=>void;className?:string}){
  const el=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const dialog=el.current!
    dialog.showModal()
    return ()=>dialog.close()
  },[])
  return <dialog className={className ? `ba-ui ${className}` : 'ba-ui'} aria-label={label} ref={el} onCancel={e=>{e.preventDefault();onClose?.()}} onClick={e=>{if(e.target===el.current)onClose?.()}}>
    <div className="ba-dialog">
      {onClose && <button className="ba-close ba-icon" aria-label="Close" onClick={onClose}><X/></button>}
      {children}
    </div>
  </dialog>
}

export function LensButton({rear, onChange}: {rear: boolean; onChange: (rear: boolean) => void}) {
  const label = rear ? 'Use front camera' : 'Use rear camera'
  return <button type="button" aria-label={label} title={label} onClick={() => onChange(!rear)}>
    <FlipHorizontal2 size={20}/>{rear ? 'Rear' : 'Front'}
  </button>
}

export function ModeButtons({ready, rear, onRear, touchLabel = 'Play with buttons'}: {
  ready: boolean; rear: boolean; onRear: (rear: boolean) => void; touchLabel?: string
}) {
  return <div className="ba-modes">
    <button type="submit" value="camera" className="ba-primary"><Camera/>{ready ? 'Start camera' : 'Use camera'}</button>
    <LensButton rear={rear} onChange={onRear}/>
    <button type="submit" value="buttons"><Hand/>{touchLabel}</button>
  </div>
}

type PlayModeProps = {
  start: (camera: boolean, rear: boolean) => void
  initialRear?: boolean
  touchLabel?: string
  hint?: string
  checking?: boolean
  onCheck?: () => void
  children?: ReactNode
}

export function PlayModes({start, initialRear = false, touchLabel = 'Play with buttons',
  hint = 'Face the camera. Camera video stays on this device.', checking, onCheck, children}: PlayModeProps) {
  const [rear, setRear] = useState(initialRear)
  const [confirm, setConfirm] = useState(false)
  const ready = checking ?? confirm
  return <form onSubmit={event => {
    event.preventDefault()
    if ((event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'buttons') start(false, rear)
    else if (ready) start(true, rear)
    else if (onCheck) onCheck()
    else setConfirm(true)
  }}>
    {ready && <><p role="status">Grown-ups, check the space around the player before choosing Start camera.</p>{children}</>}
    <ModeButtons ready={ready} rear={rear} onRear={setRear} touchLabel={touchLabel}/>
    <small>{hint}</small>
  </form>
}
