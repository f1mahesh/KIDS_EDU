import { type ReactNode, useLayoutEffect, useRef } from 'react'
import { X } from 'lucide-react'

export function Dialog({children,close}: {children: ReactNode,close: () => void}) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return <dialog ref={ref} aria-labelledby="dialog-title" onCancel={e => {e.preventDefault();close()}}>
    <button className="close" aria-label="Close" onClick={close}><X/></button>
    {children}
  </dialog>
}
