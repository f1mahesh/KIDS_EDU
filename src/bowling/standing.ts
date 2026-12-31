import { visible, type Hand, type Point } from './motion.ts'

// The square is measured in image pixels so it stays square in either orientation.
export function standingBox(width = 4, height = 3) {
  const size = Math.min(width, height) * .92
  return { x: (width - size) / 2, y: (height - size) / 2, size }
}

type StandingPose = { points: Point[]; feet: Point; hips: Point; torso: number }

function midpoint(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
}

function standingPose(points: Point[], close: boolean): StandingPose | undefined {
  if (!(close ? [0, 11, 12] : [0, 11, 12, 23, 24, 25, 26, 27, 28]).every(index => visible(points[index]))) return
  const shoulders = midpoint(points[11], points[12])
  if (close && ![23, 24].every(index => visible(points[index]))) {
    const torso = Math.min(.38, Math.max(.12, Math.abs(points[12].x - points[11].x) * .85))
    const hips = { x: shoulders.x, y: shoulders.y + torso }
    return { points, hips, feet: hips, torso }
  }
  const hips = midpoint(points[23], points[24])
  const torso = hips.y - shoulders.y
  if (torso < .075) return
  if (close) {
    if (Math.abs(hips.x - shoulders.x) > torso * .75) return
    return { points, hips, feet: { x: hips.x, y: hips.y }, torso }
  }
  const knees = midpoint(points[25], points[26])
  const feet = midpoint(points[27], points[28])
  const legs = feet.y - hips.y
  if (torso < .075 || legs < torso * .85 || knees.y < hips.y + legs * .2 || knees.y > feet.y - legs * .2) return
  if (Math.abs(hips.x - feet.x) > .15 || Math.abs(points[27].y - points[28].y) > .13) return
  return { points, hips, feet, torso }
}

function insideBox({ feet }: StandingPose, width: number, height: number) {
  const box = standingBox(width, height)
  return feet.x * width >= box.x && feet.x * width <= box.x + box.size &&
    feet.y * height >= box.y && feet.y * height <= box.y + box.size
}

function lineDistance({ feet }: StandingPose) {
  return Math.hypot(feet.x - .5, (feet.y - .83) * .35)
}

export class StandingBowler {
  private locked?: { pose: StandingPose; at: number }

  reset() { this.locked = undefined }

  read(poses: Point[][], at: number, width = 4, height = 3, close = false): { points: Point[]; fresh: boolean } | undefined {
    const candidates = poses.map(points => standingPose(points, close))
      .filter((pose): pose is StandingPose => !!pose && insideBox(pose, width, height))
    const previous = this.locked
    if (previous && at - previous.at <= 650) {
      const { pose } = previous
      const matches = candidates.filter(candidate =>
        Math.hypot(candidate.feet.x - pose.feet.x, candidate.feet.y - pose.feet.y) < .095 &&
        Math.abs(candidate.hips.x - pose.hips.x) < .14 && Math.abs(candidate.torso - pose.torso) < .075)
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
  const lowestWrist = visible(points[25]) && visible(points[26])
    ? Math.min(points[25].y, points[26].y) - .025
    : shoulderY + torso * 1.35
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
      if (distance < .18) {
        arm = grip.arm
        nearest = distance
      }
    }
    if (!arm || otherWrists.some(wrist => Math.hypot(hand.wrist.x - wrist.x, hand.wrist.y - wrist.y) <= nearest + .02)) return []
    return [{ ...hand, arm }]
  })
}
