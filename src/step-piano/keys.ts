import type { Note } from './steps'

export type Pitch = { name: string; midi: number; step: number; accidental: string }
const letters = 'CDEFGAB'
const semitones = [0, 2, 4, 5, 7, 9, 11]

function pitch(name: string): Pitch {
  const [, letter, accidental, octaveText] = /^([A-G])([#b]?)(\d)$/.exec(name)!
  const octave = Number(octaveText)
  const index = letters.indexOf(letter)
  return {
    name: letter + (accidental === '#' ? '♯' : accidental === 'b' ? '♭' : ''),
    midi: 12 * (octave + 1) + semitones[index] + (accidental === '#' ? 1 : accidental === 'b' ? -1 : 0),
    step: octave * 7 + index,
    accidental
  }
}

export const keySets = [
  { name: 'C major', pitches: ['C4','D4','E4','F4','G4'] },
  { name: 'G major', pitches: ['G4','A4','B4','C5','D5'] },
  { name: 'F major', pitches: ['F4','G4','A4','Bb4','C5'] },
  { name: 'D major', pitches: ['D4','E4','F#4','G4','A4'] },
  { name: 'E minor', pitches: ['E4','F#4','G4','A4','B4'] },
  { name: 'B♭ major', pitches: ['Bb4','C5','D5','Eb5','F5'] },
  { name: 'D minor', pitches: ['D4','E4','F4','G4','A4'] },
  { name: 'A minor', pitches: ['A4','B4','C5','D5','E5'] },
  { name: 'C pentatonic', pitches: ['C4','D4','E4','G4','A4'] },
  { name: 'High C major', pitches: ['C5','D5','E5','F5','G5'] }
].map(set => ({ name: set.name, pitches: set.pitches.map(pitch) }))

export const frequency = (pitch: Pitch) => 440 * 2 ** ((pitch.midi - 69) / 12)
export const staffY = (pitch: Pitch) => 80 - (pitch.step - 30) * 6
export const letterKey = (set: number, key: string): Note | undefined => {
  const index = key.length === 1 ? keySets[set].pitches.findIndex(p => p.name[0] === key.toUpperCase()) : -1
  return index < 0 ? undefined : index as Note
}
