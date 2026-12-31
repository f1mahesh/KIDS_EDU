export type Note = 0 | 1 | 2 | 3 | 4
export const notes = ['C', 'D', 'E', 'F', 'G'] as const
export type Point = { x: number; y: number; visibility: number }
export type StepStatus = 'calibrating' | 'ready' | 'lost'
export type StepReading = { status: StepStatus; progress: number; steps?: Note[] }

type Feet = { x: number; y: number }[]
type FootState = { zone?: Note; last: number; liftTop?: number }
const visible = (p: Point | undefined): p is Point => !!p && p.visibility >= .55 &&
  p.x > .01 && p.x < .99 && p.y > .01 && p.y < .99

/** Camera coordinates are mirrored so the player's left is the screen's left. */
export class StepTracker {
  private baseline?: { feet: Feet; center: number; width: number; height: number }
  private candidate?: { feet: Feet; center: number; width: number; height: number }
  private since = 0
  private samples = 0
  private missing?: number
  private needsSync = false
  private feet: FootState[] = [0, 1].map(() => ({ last: -Infinity }))

  get guide() {
    if (!this.baseline) return
    // Use the full camera width for generous targets, independent of shoulder width.
    const spacing = .196
    const bottom = Math.min(.985, Math.max(...this.baseline.feet.map(f => f.y)) + .025)
    return { center: .5, spacing, bottom, top: Math.max(.01, bottom - spacing * 4 / 3) }
  }

  private zone(foot: { x: number; y: number }): Note | undefined {
    const guide = this.guide
    if (!guide || foot.y < guide.top || foot.y > guide.bottom) return
    const index = Math.floor((foot.x - guide.center) / guide.spacing + 2.5)
    return index >= 0 && index < 5 ? index as Note : undefined
  }

  sample(points: readonly Point[] | undefined, now: number): StepReading {
    const [a, b, h1, h2, f1, f2] = [11, 12, 23, 24, 27, 28].map(i => points?.[i])
    if (![a, b, h1, h2, f1, f2].every(visible)) {
      this.missing ??= now
      if (now - this.missing > 450) {
        this.feet.forEach(f => { f.zone = undefined; f.liftTop = undefined })
        this.needsSync = true
        return { status: 'lost', progress: 0 }
      }
      return { status: this.baseline ? 'ready' : 'calibrating', progress: 0 }
    }
    this.missing = undefined
    const feet = [f1!, f2!].map(p => ({ x: 1 - p.x, y: p.y }))
    const center = 1 - (h1!.x + h2!.x) / 2
    const width = Math.abs(a!.x - b!.x)
    const height = (f1!.y + f2!.y - a!.y - b!.y) / 2
    if (!this.baseline) {
      if (width < .045 || height < .27 || Math.abs(center - .5) > .24 || Math.abs(f1!.y - f2!.y) > .10) {
        this.candidate = undefined
        return { status: 'calibrating', progress: 0 }
      }
      const c = this.candidate
      if (!c || Math.abs(c.center - center) > .025 || feet.some((f, i) =>
        Math.hypot(f.x - c.feet[i].x, f.y - c.feet[i].y) > .025)) {
        this.candidate = { feet, center, width, height }
        this.since = now
        this.samples = 0
      }
      this.samples++
      const progress = Math.min(1, (now - this.since) / 700, this.samples / 6)
      if (progress < 1) return { status: 'calibrating', progress }
      this.baseline = this.candidate
      feet.forEach((foot, i) => { this.feet[i].zone = this.zone(foot) })
      return { status: 'ready', progress: 1 }
    }
    const steps: Note[] = []
    if (this.needsSync) {
      feet.forEach((foot, i) => { this.feet[i].zone = this.zone(foot) })
      this.needsSync = false
      return { status: 'ready', progress: 1, steps }
    }
    feet.forEach((foot, i) => {
      const state = this.feet[i]
      const zone = this.zone(foot)
      let trigger = false
      if (zone !== state.zone) {
        state.zone = zone
        state.liftTop = undefined
        trigger = zone !== undefined
      } else if (zone !== undefined) {
        // A small lift and landing also plays when the foot stays inside the square.
        const lift = Math.max(.012, this.baseline!.height * .035)
        const rest = this.baseline!.feet[i].y
        if (state.liftTop === undefined && foot.y < rest - lift) state.liftTop = foot.y
        else if (state.liftTop !== undefined) {
          state.liftTop = Math.min(state.liftTop, foot.y)
          if (foot.y - state.liftTop >= lift) { trigger = true; state.liftTop = undefined }
        }
      }
      if (trigger && zone !== undefined && now - state.last >= 65) {
        steps.push(zone)
        state.last = now
      }
    })
    return { status: 'ready', progress: 1, steps }
  }
}
