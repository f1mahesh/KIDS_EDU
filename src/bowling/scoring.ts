export type GameLength = 5 | 10
type Result = 'strike' | 'spare' | 'pins' | 'miss'

export class Scorecard {
  readonly frames: number[][]
  readonly length: GameLength
  frame = 0
  standing = 10

  constructor(length: GameLength) {
    this.length = length
    this.frames = Array.from({ length }, () => [])
  }

  get done() { return this.frame === this.length }

  roll(pins: number): { result: Result; rerack: boolean } {
    if (this.done || !Number.isInteger(pins) || pins < 0 || pins > this.standing) {
      throw new RangeError('The roll must match the pins on the lane.')
    }
    const balls = this.frames[this.frame]
    const mark = ballMark(pins, balls.length, balls)
    const result: Result = mark === '/' ? 'spare' : mark === 'X' ? 'strike' : pins > 0 ? 'pins' : 'miss'
    balls.push(pins)
    this.standing -= pins
    const final = this.frame === this.length - 1
    const frameDone = final
      ? balls.length === 3 || (balls.length === 2 && balls[0] + balls[1] < 10)
      : pins === 10 || balls.length === 2
    if (frameDone) this.frame++
    const rerack = !this.done && (frameDone || this.standing === 0)
    if (rerack) this.standing = 10
    return { result, rerack }
  }

  totals() {
    let total = 0
    return this.frames.map((balls, index) => {
      const [first, second, third] = balls
      if (index === this.length - 1) {
        if (!this.done) return null
        return total + first + second + (third ?? 0)
      }
      const next = this.frames.slice(index + 1).flat()
      const bonus = first === 10 ? 2 : first + second === 10 ? 1 : 0
      if (first === undefined || (first < 10 && second === undefined) || next.length < bonus) return null
      total += first + (second ?? 0) + next.slice(0, bonus).reduce((sum, pins) => sum + pins, 0)
      return total
    })
  }
}

export function ballMark(pins: number, index: number, balls: number[]) {
  if (index === 1 && balls[0] < 10 && balls[0] + pins === 10) return '/'
  if (index === 2 && balls[0] === 10 && balls[1] < 10 && balls[1] + pins === 10) return '/'
  if (pins === 10) return 'X'
  return pins || '–'
}
