import { useState } from 'react'
import { Ticket, KeyRound } from 'lucide-react'

export const CHECKOUT_URL: string = import.meta.env.VITE_CHECKOUT_URL?.trim() ?? ''
// A format check is a convenience gate. The issuer must use the same format.
const LICENSE_PATTERN = /^PSAR-(?:[A-Z0-9]{5}-){3}[A-Z0-9]{5}$/

export function UnlockModal({ description, unlock }: { description: string, unlock: () => void }) {
  const [invalid,setInvalid] = useState(false)
  const action = 'Unlock All AR Worlds — $9.99 One-Time'
  return <>
    <Ticket className="badge" />
    <h2 id="dialog-title">AR Adventure Pass</h2>
    <p>{description}</p>
    {CHECKOUT_URL.startsWith('https://')
      ? <a className="primary buy" href={CHECKOUT_URL} target="_blank" rel="noopener noreferrer">{action}</a>
      : <><button className="primary buy" disabled>{action}</button><small>Checkout is not configured on this site.</small></>}
    <form onSubmit={e => {
      e.preventDefault()
      const input = new FormData(e.currentTarget).get('license')
      if (LICENSE_PATTERN.test(String(input).trim().toUpperCase())) unlock()
      else setInvalid(true)
    }}>
      <label>Already have a license key?
        <input name="license" placeholder="Paste your license key" autoComplete="off" spellCheck={false}
          onChange={() => setInvalid(false)} aria-invalid={invalid} required />
      </label>
      {invalid && <p role="alert">Check the key in your receipt, including the dashes.</p>}
      <button className="secondary"><KeyRound size={20}/> Activate on this device</button>
    </form>
  </>
}
