import { useState } from 'react'
import { LockKeyhole } from 'lucide-react'

export function ParentalGate({ passed }: { passed: () => void }) {
  const [[a,b]] = useState(() => [14 + Math.floor(Math.random()*25), 26 + Math.floor(Math.random()*30)])
  const [wrong,setWrong] = useState(false)
  return <form onSubmit={e => {
    e.preventDefault()
    const field = e.currentTarget.elements.namedItem('sum') as HTMLInputElement
    if (Number(field.value) === a+b) passed()
    else { setWrong(true); field.select() }
  }}>
    <LockKeyhole className="badge" />
    <h2 id="dialog-title">Parents only</h2>
    <p>Ask a grown-up to solve this sum.</p>
    <label className="equation">What is {a} + {b}?
      <input name="sum" inputMode="numeric" pattern="[0-9]*" maxLength={3} required
        placeholder="Answer" autoComplete="off" aria-invalid={wrong} onChange={() => setWrong(false)} />
    </label>
    {wrong && <p role="alert">Check the sum and try again.</p>}
    <button className="primary">Continue</button>
  </form>
}
