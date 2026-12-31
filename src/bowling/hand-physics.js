// Camera samples are torso-relative, in image coordinates with mirrored X.
export function swingVelocity(samples) {
  if (samples.length < 2 || samples.at(-1).at - samples[0].at < 30) return { x: 0, up: 0 }
  const last = samples.at(-1)
  let w = 0, t = 0, tt = 0, x = 0, y = 0, tx = 0, ty = 0
  for (const sample of samples) {
    const time = (sample.at - last.at) / 1000
    const weight = Math.exp(time * 4)
    w += weight
    t += weight * time
    tt += weight * time * time
    x += weight * sample.x
    y += weight * sample.y
    tx += weight * time * sample.x
    ty += weight * time * sample.y
  }
  const spread = w * tt - t * t
  return { x: (w * tx - t * x) / spread, up: -(w * ty - t * y) / spread }
}

const clamp = (value, min, max) => Math.min(max, Math.max(min, value))

/** Estimates a roll from the held hand and fires on the first open-palm observation. */
export class HandPhysics {
  samples = []
  swingAt = undefined
  swingShot = undefined

  reset() {
    this.samples = []
    this.swingAt = this.swingShot = undefined
  }

  update(sample, aim, open) {
    this.samples = this.samples.filter(point => point.at >= sample.at - 380)
    this.samples.push(sample)
    const velocity = swingVelocity(this.samples)
    const pace = Math.hypot(velocity.up, velocity.x * .65)
    const shot = {
      start: clamp(aim * .53, -.70, .70),
      target: clamp(aim + velocity.x * .32, -1.34, 1.34),
      hook: clamp(velocity.x * .22, -.40, .40),
      power: clamp(.22 + pace * .32, .22, 1)
    }
    const first = this.samples[0]
    const distance = Math.hypot((sample.x - first.x) * .8, sample.y - first.y)
    if (distance >= .12 && Math.hypot(velocity.x * .8, velocity.up) >= .38) {
      this.swingAt = sample.at
      this.swingShot = shot
    }
    const armed = this.swingAt !== undefined && sample.at - this.swingAt <= 1400
    return { shot: armed && open ? this.swingShot : undefined, prediction: shot, armed }
  }
}
