import { Scorecard, type GameLength } from './scoring.ts'
import type { BowlerLook } from './avatar'

export type BowlerProfile = { name: string; age?: number; gender: '' | 'female' | 'male' | 'another' }
export type Turn = {
  stage: 'practice' | 'start' | 'match' | 'done'
  player: number
}

export function defaultLook({ age, gender }: BowlerProfile): BowlerLook {
  if (age === undefined) return 'Prism'
  if (gender === 'female') return age < 18 ? 'Girl' : 'Woman'
  if (gender === 'male') return age < 18 ? 'Boy' : 'Man'
  return 'Prism'
}

export function scoreTotal(card: Scorecard) {
  return card.totals().filter(value => value !== null).at(-1) ?? 0
}

export class BowlingTurns {
  scores: Scorecard[]
  turn: Turn = { stage: 'practice', player: 0 }
  private next?: Turn

  constructor(frames: GameLength, count: number) {
    this.scores = Array.from({ length: count }, () => new Scorecard(frames))
  }

  get canRoll() { return !this.next && (this.turn.stage === 'practice' || this.turn.stage === 'match') }
  get awaitingStart() { return this.turn.stage === 'start' }

  roll(pins: number) {
    if (!this.canRoll) throw new Error('Wait for the next bowling turn.')
    const player = this.turn.player
    if (this.turn.stage === 'practice') {
      this.next = player + 1 < this.scores.length ? { stage: 'practice', player: player + 1 } : { stage: 'start', player: 0 }
      return { result: pins === 10 ? 'strike' : pins ? 'pins' : 'miss', rerack: true, scored: false } as const
    }

    const score = this.scores[player]
    const frame = score.frame
    const result = score.roll(pins)
    if (score.frame !== frame) {
      const next = this.scores.findIndex((card, index) => index > player && !card.done)
      const nextPlayer = next < 0 ? this.scores.findIndex(card => !card.done) : next
      if (nextPlayer < 0) this.next = { stage: 'done', player }
      else if (nextPlayer !== player) this.next = { stage: 'match', player: nextPlayer }
    }
    return { ...result, rerack: result.rerack || this.next?.stage === 'match', scored: true }
  }

  settle() {
    if (this.next) this.turn = this.next
    this.next = undefined
    return this.turn
  }

  start() {
    if (this.awaitingStart) this.turn = { stage: 'match', player: 0 }
    return this.turn
  }

  practiceAgain() {
    if (this.turn.stage === 'start') this.turn = { stage: 'practice', player: 0 }
    return this.turn
  }

  reset() {
    this.scores = this.scores.map(card => new Scorecard(card.length))
    this.next = undefined
    this.turn = { stage: this.turn.stage === 'done' ? 'match' : this.turn.stage, player: 0 }
    return this.turn
  }
}
