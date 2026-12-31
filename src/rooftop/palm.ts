type Point = { x: number; y: number; z?: number; visibility?: number };

function distance(a: Point, b: Point) {
  return Math.hypot(a.x - b.x, a.y - b.y, (a.z ?? 0) - (b.z ?? 0));
}

function straight(a: Point, joint: Point, tip: Point, minimum: number) {
  const u = [a.x - joint.x, a.y - joint.y, (a.z ?? 0) - (joint.z ?? 0)];
  const v = [tip.x - joint.x, tip.y - joint.y, (tip.z ?? 0) - (joint.z ?? 0)];
  const length = Math.hypot(...u) * Math.hypot(...v);
  return length > 0 && (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / length < Math.cos(minimum * Math.PI / 180);
}

// Use 3D hand coordinates so a tilted hand can still qualify.
export function isOpenPalm(hand: readonly Point[]) {
  if (hand.length < 21) return false;
  const span = distance(hand[5], hand[17]);
  if (span < .015) return false;
  const fingers = [5, 9, 13, 17].every(base =>
    straight(hand[base], hand[base + 1], hand[base + 3], 145) &&
    distance(hand[0], hand[base + 3]) > distance(hand[0], hand[base + 1]) * 1.12);
  const thumb = straight(hand[2], hand[3], hand[4], 135) && distance(hand[4], hand[5]) > span * .52;
  return fingers && thumb;
}

// Ignore a bystander's hand when it is not close to the tracked player's wrist.
export function playerHasOpenPalm(pose: readonly Point[] | undefined, hands: readonly Point[][],
  worldHands: readonly Point[][], aspect: number) {
  if (!pose) return false;
  return hands.some((hand, index) => {
    if (!hand[0] || !worldHands[index] || !isOpenPalm(worldHands[index])) return false;
    return [pose[15], pose[16]].some(wrist => wrist && (wrist.visibility ?? 0) >= .55 &&
      Math.hypot((wrist.x - hand[0].x) * aspect, wrist.y - hand[0].y) < .13);
  });
}

export class PalmHold {
  private since?: number;
  private lastSeen?: number;
  private fired = false;

  reset() { this.since = this.lastSeen = undefined; this.fired = false; }

  update(open: boolean, now: number) {
    if (!open) {
      if (this.lastSeen !== undefined && now - this.lastSeen <= 180) {
        return { progress: Math.min(1, (this.lastSeen - (this.since ?? this.lastSeen)) / 3000), activate: false };
      }
      this.reset();
      return { progress: 0, activate: false };
    }
    if (this.lastSeen !== undefined && now - this.lastSeen > 180) this.reset();
    this.since ??= now;
    this.lastSeen = now;
    const progress = Math.min(1, (now - this.since) / 3000);
    const activate = progress >= 1 && !this.fired;
    if (activate) this.fired = true;
    return { progress, activate };
  }
}
