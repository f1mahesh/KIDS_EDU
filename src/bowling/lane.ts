export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
export const deck = 11
const ballRadius = .16
const pinRadius = .12

export type Shot = { start: number; target: number; hook: number; power: number }
export type Pin = { x: number; z: number; vx: number; vz: number; fall: number; angle: number }

export function rack(): Pin[] {
  return Array.from({ length: 4 }, (_, row) =>
    Array.from({ length: row + 1 }, (_, index) => ({
      x: (index - row / 2) * .30, z: deck + row * .275, vx: 0, vz: 0, fall: 0, angle: 0
    }))).flat()
}

export function laneX(shot: Shot, z: number, bumpers: boolean) {
  const progress = z / deck
  const x = shot.start + (shot.target - shot.start) * progress + shot.hook * progress * (progress - 1)
  const edge = 1 - ballRadius * .6
  if (!bumpers) return x
  const wrapped = ((x + edge) % (4 * edge) + 4 * edge) % (4 * edge)
  return edge - Math.abs(wrapped - 2 * edge)
}

export class Delivery {
  readonly pins: Pin[]
  x: number
  z = 0
  spin = 0
  gutter = false
  hit = false
  time = 0
  private finishAt = Infinity
  private remaining = 0
  private speed: number
  private deflection = 0
  private sideways = 0
  private readonly shot: Shot
  private readonly bumpers: boolean

  constructor(pins: Pin[], shot: Shot, bumpers: boolean) {
    this.pins = pins
    this.shot = shot
    this.bumpers = bumpers
    this.x = shot.start
    this.speed = 5.6 + shot.power * 5.5
  }

  advance(seconds: number) {
    this.remaining += seconds
    const step = 1 / 180
    while (this.remaining >= step && !this.done) {
      this.tick(step)
      this.remaining -= step
    }
  }

  private tick(dt: number) {
    this.time += dt
    if (this.z < 13) {
      const oldX = this.x
      this.z += this.speed * dt
      this.deflection += this.sideways * dt
      this.x = laneX(this.shot, this.z, this.bumpers) + this.deflection
      if (this.bumpers) this.x = clamp(this.x, -.92, .92)
      this.spin += this.speed * dt * 2.7
      if (!this.bumpers && (Math.abs(this.x) > 1.02 || this.gutter)) {
        this.x = Math.sign(oldX || this.x) * 1.13
        this.gutter = true
      }
      if (!this.gutter) {
        for (const pin of this.pins) {
          const dx = pin.x - this.x, dz = pin.z - this.z
          const distance = Math.hypot(dx, dz)
          if (pin.fall || distance >= ballRadius + pinRadius) continue
          const nx = dx / Math.max(distance, .001)
          const nz = Math.max(.32, dz / Math.max(distance, .001))
          const impulse = (.55 + this.shot.power * 2.85) * nz
          this.tip(pin, nx * impulse, nz * impulse)
          this.sideways -= nx * impulse * .36
          this.speed = Math.max(3.8, this.speed * .90)
          this.hit = true
        }
      }
    }
    for (const pin of this.pins) {
      if (!pin.fall) continue
      pin.x += pin.vx * dt
      pin.z += pin.vz * dt
      pin.vx *= Math.exp(-2.8 * dt)
      pin.vz *= Math.exp(-2.8 * dt)
      pin.fall = Math.min(1, pin.fall + 3.8 * dt)
      for (const neighbor of this.pins) {
        if (neighbor.fall) continue
        const dx = neighbor.x - pin.x, dz = neighbor.z - pin.z
        const distance = Math.hypot(dx, dz)
        if (!distance || distance > (pin.fall < .96 ? .33 : .255)) continue
        const nx = dx / distance, nz = dz / distance
        const transfer = (pin.vx * nx + pin.vz * nz) * .82
        if (transfer < .42) continue
        this.tip(neighbor, nx * transfer, nz * transfer)
        pin.vx -= nx * transfer * .42
        pin.vz -= nz * transfer * .42
      }
    }
    if (this.z >= 12.8 && this.finishAt === Infinity) this.finishAt = this.time + .52
  }

  private tip(pin: Pin, vx: number, vz: number) {
    pin.vx = vx
    pin.vz = vz
    pin.fall = .002
    pin.angle = Math.atan2(vx, Math.max(.23, vz)) + (vx < 0 ? -.47 : .47)
  }

  get done() { return this.time >= this.finishAt }
  get knocked() { return this.pins.filter(pin => pin.fall > 0).length }
}
