import { visible, type Hand, type Point } from './motion.ts'

// The square is measured in image pixels so it stays square in either orientation.
export function standingBox(width = 4, height = 3, close = false) {
  const size = Math.min(width, height) * .92
  // Keep the standing area near the floor in portrait as well as landscape.
  return { x: (width - size) / 2, y: close ? (height - size) / 2 : height * .96 - size, size }
}

type StandingPose = { points: Point[]; feet: Point; shoulders: Point; width: number }
export const bowlerLockMs = 900

function midpoint(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
}

function standingPose(points: Point[], close: boolean): StandingPose | undefined {
  if (!(close ? [11, 12] : [11, 12, 23, 24, 27, 28]).every(index => visible(points[index]))) return
  const shoulders = midpoint(points[11], points[12])
  const width = shoulderWidth(points)
  if (close && ![23, 24].every(index => visible(points[index]))) {
    const torso = Math.min(.38, Math.max(.12, Math.abs(points[12].x - points[11].x) * .85))
    const hips = { x: shoulders.x, y: shoulders.y + torso }
    return { points, shoulders, feet: hips, width }
  }
  const hips = midpoint(points[23], points[24])
  const torso = hips.y - shoulders.y
  if (torso < .075) return
  if (close) {
    if (Math.abs(hips.x - shoulders.x) > torso * .75) return
    return { points, shoulders, feet: hips, width }
  }
  const feet = midpoint(points[27], points[28])
  const legs = feet.y - hips.y
  const knees = [points[25], points[26]].filter(visible)
  if (legs < torso * (knees.length ? .85 : 1.05) ||
    knees.some(knee => knee.y < hips.y + legs * .2 || knee.y > feet.y - legs * .2)) return
  if (Math.abs(hips.x - feet.x) > .15 || Math.abs(points[27].y - points[28].y) > .13) return
  return { points, shoulders, feet, width }
}

function shoulderWidth(points: Point[]) {
  return Math.hypot(points[11].x - points[12].x, points[11].y - points[12].y)
}

function insideBox(feet: Point, width: number, height: number, close: boolean, padding = 0) {
  const box = standingBox(width, height, close)
  return feet.x * width >= box.x - padding && feet.x * width <= box.x + box.size + padding &&
    feet.y * height >= box.y - padding && feet.y * height <= box.y + box.size + padding
}

function lineDistance({ feet }: StandingPose) {
  return Math.hypot(feet.x - .5, (feet.y - .83) * .35)
}

export class StandingBowler {
  private locked?: { pose: StandingPose; at: number }

  reset() { this.locked = undefined }

  read(poses: Point[][], at: number, width = 4, height = 3, close = false): { points: Point[]; fresh: boolean } | undefined {
    const candidates = poses.map(points => standingPose(points, close))
      .filter((pose): pose is StandingPose => !!pose && insideBox(pose.feet, width, height, close))
    const previous = this.locked
    if (previous && at - previous.at <= bowlerLockMs) {
      const matches = poses.flatMap(points => {
        const { pose } = previous
        if (!visible(points[11]) || !visible(points[12])) return []
        const shoulders = midpoint(points[11], points[12])
        const span = shoulderWidth(points)
        if (span < pose.width * .60 || span > pose.width * 1.60 ||
          Math.hypot(shoulders.x - pose.shoulders.x, shoulders.y - pose.shoulders.y) > .145) return []
        const full = standingPose(points, close)
        const anklesVisible = !close && visible(points[27]) && visible(points[28])
        const feet = full?.feet ?? (anklesVisible ? midpoint(points[27], points[28]) : pose.feet)
        if (!insideBox(feet, width, height, close, Math.min(width, height) * .035) ||
          Math.hypot(feet.x - pose.feet.x, feet.y - pose.feet.y) > .145) return []
        // Bending for a swing and missing knee landmarks are common after acquisition.
        return [{ points, feet, shoulders, width: span }]
      })
      if (matches.length === 1) {
        const next = matches[0]
        this.locked = { pose: next, at }
        return { points: next.points, fresh: false }
      }
      return
    }
    this.reset()
    const onLine = candidates.map(pose => ({ pose, distance: lineDistance(pose) }))
      .sort((a, b) => a.distance - b.distance)
    const closest = onLine[0]
    if (!closest || (onLine[1] && onLine[1].distance - closest.distance < .045)) return
    this.locked = { pose: closest.pose, at }
    return { points: closest.pose.points, fresh: true }
  }
}

/** Accept a gesture only where the selected pose has a visible forearm and wrist. */
export function bowlerHands(points: Point[], hands: Hand[], poses: Point[][] = [], grip?: Hand): Hand[] {
  if (!points.length) return []
  const shoulderY = (points[11].y + points[12].y) / 2
  const hipsVisible = [23, 24].every(index => visible(points[index]))
  const torso = hipsVisible ? (points[23].y + points[24].y) / 2 - shoulderY
    : Math.min(.38, Math.max(.12, Math.abs(points[12].x - points[11].x) * .85))
  const maxGap = Math.min(.105, Math.max(.042, torso * .38))
  const aboveAnkles = [points[27], points[28]].filter(visible).map(ankle => ankle.y - torso * .25)
  const lowestWrist = Math.min(shoulderY + torso * 2.05, ...aboveAnkles)
  const otherWrists = poses.filter(pose => pose !== points).flatMap(pose => [pose[15], pose[16]].filter(visible))
  return hands.flatMap(hand => {
    if (hand.wrist.y > lowestWrist) return []
    let arm: Hand['arm']
    let nearest = maxGap
    for (const wrist of [15, 16] as const) {
      const point = points[wrist]
      if (!visible(point) || !visible(points[wrist - 2]) || point.y > lowestWrist) continue
      const distance = Math.hypot(hand.wrist.x - point.x, hand.wrist.y - point.y)
      if (distance >= nearest) continue
      arm = wrist
      nearest = distance
    }
    // Pose wrists can disappear during a fast swing. Continue an established grip
    // briefly using the hand tracker, while still excluding nearby bystanders.
    if (!arm && grip?.arm && !(grip.side && hand.side && grip.side !== hand.side)) {
      const distance = Math.hypot(hand.wrist.x - grip.wrist.x, hand.wrist.y - grip.wrist.y)
      const elbow = points[grip.arm - 2]
      const compatibleWithArm = visible(elbow) && Math.hypot(hand.wrist.x - elbow.x, hand.wrist.y - elbow.y) < torso * 1.2
      if (distance < (compatibleWithArm && grip.side && grip.side === hand.side ? .25 : .15)) {
        arm = grip.arm
        nearest = distance
      }
    }
    if (!arm || otherWrists.some(wrist => Math.hypot(hand.wrist.x - wrist.x, hand.wrist.y - wrist.y) <= nearest + .02)) return []
    return [{ ...hand, arm }]
  })
}
