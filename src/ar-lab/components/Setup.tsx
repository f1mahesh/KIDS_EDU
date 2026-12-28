import { useState } from 'react'
import { Settings2 } from 'lucide-react'
import { ages } from '../config/quests'
import type { Profile } from '../utils/storage'

export function Setup({profile,apply}: { profile: Profile, apply: (profile: Profile) => void }) {
  const [age,setAge] = useState(profile.age)
  return <form onSubmit={e => {
    e.preventDefault()
    const name = String(new FormData(e.currentTarget).get('child')).trim()
    apply({name,age})
  }}>
    <Settings2 className="badge"/>
    <h2 id="dialog-title">Parent setup</h2>
    <p>Personalize the clues and certificate. Your settings stay on this device.</p>
    <label>First name or nickname (optional)
      <input name="child" maxLength={30} defaultValue={profile.name} autoComplete="off" placeholder="Little explorer"/>
    </label>
    <fieldset>
      <legend>Age group</legend>
      {ages.map(a => <button key={a} type="button" aria-pressed={age===a}
        onClick={() => setAge(a)}>Ages {a}</button>)}
    </fieldset>
    <p className="age-note">{age==='3–4' ? 'Three choices with extra clues.' :
      age==='5–6' ? 'All choices with extra ordering hints.' : 'All choices with fewer hints.'}</p>
    <button className="primary">Save and play</button>
  </form>
}
