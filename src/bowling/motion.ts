import { clamp, type Shot } from './lane.ts'

export type Point = { x: number; y: number; z?: number; visibility?: number }
export type Hand = { wrist: Point; points?: Point[]; side?: string; arm?: 15 | 16; name: string; score: number }
export type MotionStatus = 'frame' | 'center' | 'hand' | 'ready' | 'grabbing' | 'held' | 'release' | 'swing' | 'lost'
type Sample = { x: number; y: number; at: number }
type TrackedHand = { hand: Hand; at: number }
type Grip = TrackedHand & { since: number; count: number }
type Body = { x: number; shoulders: number; height: number; scale: number }
type HandShape = 'fist' | 'palm'
export const restingPower = .22
export const palmHoldMs = 3000
export const palmHoldGapMs = 450

export const bodyLinks = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
  [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]]

export function visible(point?: Point) {
  return !!point && (point.visibility ?? 1) >= .48 && point.x > .015 && point.x < .985 &&
    point.y > .015 && point.y < .985
}

const fingers = [5, 9, 13, 17]

function fingerShape(hand: Hand): HandShape | undefined {
  const points = hand.points
  if (!points || points.length < 21) return
  const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y, (a.z ?? 0) - (b.z ?? 0))
  const palm = distance(points[0], points[9])
  if (palm < .009) return
  let curled = 0, extended = 0
  for (const root of fingers) {
    const [base, middle, joint, tip] = points.slice(root, root + 4)
    const length = distance(base, middle) + distance(middle, joint) + distance(joint, tip)
    const straightness = distance(base, tip) / length
    const reach = distance(points[0], tip) - distance(points[0], base)
    if (straightness < .76 && reach < palm * .26) curled++
    if (straightness > .86 && reach > palm * .35) extended++
  }
  if (curled >= 3 && extended === 0) return 'fist'
  if (extended >= 3 && curled === 0) return 'palm'
}

export function handShape(hand: Hand): HandShape | undefined {
  if (hand.name === 'Closed_Fist' && hand.score >= .5) return 'fist'
  if (hand.name === 'Open_Palm' && hand.score >= .5) return 'palm'
  return fingerShape(hand)
}

function handDistance(a: Hand, b: Hand) {
  return Math.hypot(a.wrist.x - b.wrist.x, a.wrist.y - b.wrist.y)
}

function sameHand(hands: Hand[], previous: Hand, travel: number) {
  let nearest: Hand | undefined
  let best = Infinity
  for (const hand of hands) {
    if (previous.arm !== undefined ? hand.arm !== previous.arm : previous.side && hand.side && previous.side !== hand.side) continue
    const distance = handDistance(hand, previous)
    const knownSide = previous.arm !== undefined || (!!previous.side && previous.side === hand.side)
    if (distance > (knownSide ? travel : Math.min(travel, .26))) continue
    const cost = distance - (knownSide ? .12 : 0)
    if (cost >= best) continue
    nearest = hand
    best = cost
  }
  return nearest
}

function bodyPosition(points: Point[]): Body | undefined {
  if (!visible(points[11]) || !visible(points[12])) return
  const height = (points[11].y + points[12].y) / 2
  const shoulders = 1 - (points[11].x + points[12].x) / 2
  if (!visible(points[23]) || !visible(points[24])) {
    return { height, shoulders, x: shoulders, scale: clamp(Math.abs(points[12].x - points[11].x) * 1.5, .1, .4) }
  }
  const hips = 1 - (points[23].x + points[24].x) / 2
  return { height, shoulders, x: hips * .38 + shoulders * .62,
    scale: clamp((points[23].y + points[24].y) / 2 - height, .1, .46) }
}

function handsNearBody(hands: Hand[], body: Body) {
  return hands.filter(({ wrist }) => Math.abs(1 - wrist.x - body.shoulders) <= Math.max(.25, body.scale * 1.75) &&
    wrist.y >= body.height - Math.max(.20, body.scale) && wrist.y <= body.height + body.scale * 2.9)
}

/** Counts consecutive camera observations of the same raised palm. */
export class PalmHold {
  private grip?: TrackedHand & { since: number }
  hand?: Hand

  reset() {
    this.grip = this.hand = undefined
  }

  read(points: Point[], hands: Hand[], at: number) {
    const body = bodyPosition(points)
    const palms = body ? handsNearBody(hands, body).filter(hand => handShape(hand) === 'palm') : []
    const previous = this.grip
    const current = previous && at - previous.at <= palmHoldGapMs ? sameHand(palms, previous.hand, .09) : undefined
    const hand = current ?? palms[0]
    this.hand = hand
    this.grip = hand ? { hand, at, since: current && previous ? previous.since : at } : undefined
    return this.grip ? Math.min(palmHoldMs, at - this.grip.since) : 0
  }
}

// Weighted fit over recent, torso-relative wrist positions. This estimates velocity
// from several frames instead of treating the last noisy camera frame as the swing.
export function swingVelocity(samples: Sample[]) {
  if (samples.length < 2 || samples.at(-1)!.at - samples[0].at < 75) return { x: 0, up: 0 }
  const last = samples.at(-1)!
  let weightSum = 0, timeSum = 0, timeSquared = 0, xSum = 0, ySum = 0, timeX = 0, timeY = 0
  for (const sample of samples) {
    const time = (sample.at - last.at) / 1000
    const weight = Math.exp(time * 4)
    weightSum += weight
    timeSum += weight * time
    timeSquared += weight * time * time
    xSum += weight * sample.x
    ySum += weight * sample.y
    timeX += weight * time * sample.x
    timeY += weight * time * sample.y
  }
  const spread = weightSum * timeSquared - timeSum * timeSum
  return {
    x: (weightSum * timeX - timeSum * xSum) / spread,
    up: -(weightSum * timeY - timeSum * ySum) / spread
  }
}

export class MotionBowler {
  status: MotionStatus = 'frame'
  aim = 0
  prediction?: Shot
  hand?: Hand
  private center?: { x: number; scale: number }
  private starting?: { x: number; at: number }
  private body?: Body
  private held?: TrackedHand
  private fist?: Grip
  private openAt?: number
  private swingAt?: number
  private samples: Sample[] = []

  recenter() {
    this.center = this.starting = this.body = undefined
    this.aim = 0
    this.cancelGrip()
  }

  cancelGrip() {
    this.held = this.fist = this.prediction = undefined
    this.clearSwing()
  }

  private clearSwing() {
    this.openAt = this.swingAt = undefined
    this.samples = []
  }

  read(points: Point[], hands: Hand[], at: number, active: boolean): Shot | undefined {
    this.hand = undefined
    const body = bodyPosition(points)
    if (!body) {
      this.starting = undefined
      const stillHeld = active && this.gripInView(at)
      if (stillHeld) this.clearSwing()
      else this.cancelGrip()
      this.status = stillHeld ? 'lost' : 'frame'
      return
    }
    this.body = body
    if (this.center === undefined) {
      if (!this.starting || Math.abs(body.x - this.starting.x) > .033) this.starting = { x: body.x, at }
      if (at - this.starting.at < 420) {
        this.status = 'center'
        return
      }
      this.center = { x: (body.x + this.starting.x) / 2, scale: body.scale }
    }
    const target = clamp((body.x - this.center.x) / this.center.scale * 3.5, -1.18, 1.18)
    this.aim += (target - this.aim) * .34
    if (active && this.gripInView(at)) return this.followGrip(hands, at)
    // Restrict pickup to the player. A grabbed hand can swing across the frame.
    // A wrist can extend beyond the pickup area after the hand grabs the ball.
    const nearby = handsNearBody(hands, body)
    this.hand = nearby[0]
    if (!active) {
      this.cancelGrip()
      this.status = this.hand ? 'ready' : 'hand'
      return
    }
    if (this.grab(nearby, at)) return this.followGrip(nearby, at)
  }

  private followGrip(hands: Hand[], at: number): Shot | undefined {
    const held = this.held!
    const gap = at - held.at
    const travel = Math.min(.48, .19 + gap * .0014)
    const hand = sameHand(hands, held.hand, travel)
    this.hand = hand
    if (!hand) {
      this.clearSwing()
      this.status = 'lost'
      return
    }
    if (gap > 280) this.clearSwing()
    this.held = { hand: { ...hand, side: held.hand.side ?? hand.side }, at }
    this.status = 'held'
    const { shoulders, height } = this.body!
    const { scale } = this.center!
    const sample = { at, x: (1 - hand.wrist.x - shoulders) / scale, y: (hand.wrist.y - height) / scale }
    this.samples = this.samples.filter(point => point.at >= at - 380)
    this.samples.push(sample)
    const velocity = swingVelocity(this.samples)
    const pace = Math.hypot(velocity.up, velocity.x * .65)
    const shot = {
      start: clamp(this.aim * .53, -.70, .70),
      target: clamp(this.aim + velocity.x * .32, -1.34, 1.34),
      hook: clamp(velocity.x * .22, -.40, .40),
      power: clamp(restingPower + pace * .32, restingPower, 1)
    }
    this.prediction = shot
    const shape = handShape(hand)
    if (shape === 'fist') {
      this.openAt = undefined
      const first = this.samples[0]
      const moved = Math.hypot((sample.x - first.x) * .8, Math.max(0, first.y - sample.y))
      if (moved >= .18 && Math.hypot(velocity.x * .8, Math.max(0, velocity.up)) >= .65) this.swingAt = at
    }
    const swung = this.swingAt !== undefined && at - this.swingAt <= 400
    this.status = swung ? 'release' : 'held'
    if (shape === 'palm' && !swung) {
      this.clearSwing()
      this.status = 'swing'
      return
    }
    if (!swung || hand.name !== 'Open_Palm' || hand.score < .7 || fingerShape(hand) !== 'palm') {
      this.openAt = undefined
      return
    }
    const confirmed = this.openAt !== undefined && at > this.openAt && at - this.openAt <= 260
    this.openAt = at
    if (!confirmed) return
    this.cancelGrip()
    this.status = 'ready'
    return shot
  }

  private gripInView(at: number) {
    if (this.held && at - this.held.at <= 600) return true
    if (this.held) this.cancelGrip()
    return false
  }

  private grab(hands: Hand[], at: number) {
    const previous = this.fist && at - this.fist.at <= 300 ? this.fist : undefined
    const fists = hands.filter(hand => handShape(hand) === 'fist')
    const matched = previous && sameHand(fists, previous.hand, .14)
    const hand = matched || fists[0]
    this.status = hands.length ? 'ready' : 'hand'
    if (!hand) {
      this.fist = previous
      return false
    }
    this.hand = hand
    const grip = { hand, at, since: matched && previous ? previous.since : at, count: matched && previous ? previous.count + 1 : 1 }
    this.fist = grip
    this.status = 'grabbing'
    if (grip.count < 2 || at - grip.since < 90) return false
    this.held = { hand, at }
    this.fist = undefined
    return true
  }
}
