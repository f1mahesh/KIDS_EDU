import type { Pose } from '../pose'

type Frame = { x: number; y: number; width: number; height: number }

// Use the same centered crop or letterbox for the video, pose and mask.
export function fitFrame(videoWidth: number, videoHeight: number, width: number, height: number, fit=true): Frame {
  const scale = (fit ? Math.min : Math.max)(width / videoWidth, height / videoHeight)
  const w = videoWidth * scale, h = videoHeight * scale
  return { x: (width - w) / 2, y: (height - h) / 2, width: w, height: h }
}

const torso = (pose: Pose) => {
  const shoulderX = (pose[11].x + pose[12].x) / 2, shoulderY = (pose[11].y + pose[12].y) / 2
  const hipX = (pose[23].x + pose[24].x) / 2, hipY = (pose[23].y + pose[24].y) / 2
  return {
    x: (shoulderX + hipX) / 2, y: (shoulderY + hipY) / 2,
    length: Math.hypot(shoulderX - hipX, shoulderY - hipY)
  }
}

// Both game cameras face the player. Reflect image coordinates once, then
// apply the same viewport crop to the pose and any hand overlays.
export function mirrorPoint(x: number, y: number, view: Frame) {
  return { x: view.x + (1 - x) * view.width, y: view.y + y * view.height }
}

export function project(points: Pose, world: Pose | undefined, view: Frame) {
  const pose = points.map(({ x, y, z, visibility }) => ({
    ...mirrorPoint(x, y, view),
    z: z * view.width,
    visibility: x < 0 || x > 1 || y < 0 || y > 1 ? 0 : visibility
  }))
  // World coordinates are hip-relative metres. Estimate pixels per metre from
  // the visible torso. Keep normalized depth for extreme foreshortening.
  if (world?.length === pose.length) {
    const metres = torso(world).length
    const scale = torso(pose).length / metres
    if (metres > .1 && scale > 0 && scale < 3 * Math.max(view.width, view.height)) {
      pose.forEach((point, i) => {
        if (Number.isFinite(world[i].z)) point.z = world[i].z * scale
      })
    }
  }
  return pose
}

type Track = ReturnType<typeof torso> & {
  pose: Pose; seen: number; vx: number; vy: number; visibleAt: number[]
}

function follow(pose: Pose, now: number, last: Track | null): Track {
  const body = torso(pose)
  const fresh = !last || now - last.seen > 300 ||
    Math.hypot(last.x - body.x, last.y - body.y) > 1.3 * Math.max(body.length, last.length)
  if (!last || fresh) {
    return { ...body, pose, seen: now, vx: 0, vy: 0, visibleAt: pose.map(p => p.visibility >= .45 ? now : -Infinity) }
  }
  const dt = Math.max(1, now - last.seen)
  const dx = body.x - last.x, dy = body.y - last.y
  pose.forEach((p, i) => {
    const old = last.pose[i]
    // Briefly move occluded joints with the torso. Keep the low confidence
    // so estimated hands and feet cannot trigger a game action.
    if (p.visibility < .45 && now - last.visibleAt[i] < 240) {
      p.x = old.x + dx
      p.y = old.y + dy
      p.z = old.z
      return
    }
    if (p.visibility >= .45) last.visibleAt[i] = now
    const move = Math.hypot(p.x - old.x, p.y - old.y) / Math.max(1, body.length)
    const amount = Math.min(1, 1 - Math.exp(-dt / 66) + move * 2.5)
    p.x = old.x + (p.x - old.x) * amount
    p.y = old.y + (p.y - old.y) * amount
    p.z = old.z + (p.z - old.z) * amount
  })
  return {
    ...body, pose, seen: now, visibleAt: last.visibleAt,
    vx: .4 * last.vx + .6 * dx / dt, vy: .4 * last.vy + .6 * dy / dt
  }
}

// MediaPipe does not promise a consistent detection order. Match all players
// together (at most 4! assignments) instead of giving the first one priority.
export class Players {
  private readonly tracks: (Track | null)[]

  constructor(count: number) {
    this.tracks = Array(count).fill(null)
  }

  update(poses: Pose[], now: number, view: Frame) {
    const costs = poses.map(pose => {
      const body = torso(pose)
      return this.tracks.map((t, slot) => {
        if (!t || now - t.seen > 900) {
          const home = view.x + view.width * (slot + .5) / this.tracks.length
          return .24 * view.width + .3 * Math.abs(home - body.x)
        }
        const dt = Math.min(130, now - t.seen)
        return Math.hypot(body.x - t.x - t.vx * dt, body.y - t.y - t.vy * dt)
          + .6 * Math.abs(body.length - t.length)
      })
    })
    let best: number[] = [], cheapest = Infinity
    const search = (order: number[], cost: number) => {
      if (cost >= cheapest) return
      if (order.length === poses.length) {
        best = order
        cheapest = cost
        return
      }
      costs[order.length].forEach((delta, slot) => {
        if (!order.includes(slot)) search([...order, slot], cost + delta)
      })
    }
    search([], 0)
    const observed: (Pose | null)[] = this.tracks.map(() => null)
    best.forEach((slot, i) => {
      observed[slot] = poses[i]
      this.tracks[slot] = follow(poses[i].map(point => ({...point})), now, this.tracks[slot])
    })
    return observed
  }

  read(now: number): (Pose | null)[] {
    return this.tracks.map(t => t && now - t.seen < 180 ? t.pose : null)
  }
}
