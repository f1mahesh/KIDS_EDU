import type { Note } from './steps'

// Short original five-note exercises, progressing from adjacent notes to skips.
export const phrases: readonly (readonly Note[])[] = [
  [0, 1, 2, 1, 0],
  [2, 3, 4, 3, 2],
  [0, 2, 1, 3, 4, 2, 0]
]
export type PianoMode = 'free' | 'challenge'
export type PianoState = { mode: PianoMode; phrase: number; index: number; played: number; complete: boolean; feedback: string }
export const newPiano = (mode: PianoMode): PianoState => ({ mode, phrase: 0, index: 0, played: 0, complete: false, feedback: '' })

export function playNote(state: PianoState, note: Note): PianoState {
  if (state.complete) return state
  if (state.mode === 'free') return { ...state, played: state.played + 1, feedback: '' }
  const phrase = phrases[state.phrase]
  if (phrase[state.index] !== note) return { ...state, feedback: 'Try the highlighted note.' }
  const index = state.index + 1
  if (index < phrase.length) return { ...state, index, played: state.played + 1, feedback: 'Nice note!' }
  if (state.phrase === phrases.length - 1) return { ...state, index, played: state.played + 1, complete: true, feedback: 'Concert complete!' }
  return { ...state, phrase: state.phrase + 1, index: 0, played: state.played + 1, feedback: 'Phrase complete! Keep going.' }
}
