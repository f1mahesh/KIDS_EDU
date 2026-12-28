export type Point = { x: number; y: number };

export type BagWeight = 'light' | 'classic' | 'heavy';
export type BoxingMode = 'free' | 'blitz' | 'targets';
export type TargetZone = 'left' | 'right' | 'center' | 'low';

export interface BagWeightConfig {
  id: BagWeight;
  label: string;
  stiffness: number;
  damping: number;
  mass: number;
}

export const BAG_WEIGHTS: Record<BagWeight, BagWeightConfig> = {
  light: { id: 'light', label: 'Bouncy', stiffness: 16, damping: 1.6, mass: 0.72 },
  classic: { id: 'classic', label: 'Classic', stiffness: 13.5, damping: 2.1, mass: 1.0 },
  heavy: { id: 'heavy', label: 'Heavy', stiffness: 10.5, damping: 2.7, mass: 1.4 }
};

export interface BagTheme {
  id: string;
  label: string;
  body: string;
  highlight: string;
  trim: string;
  glow: string;
}

export const BAG_THEMES: BagTheme[] = [
  { id: 'crimson', label: 'Red', body: '#e11d48', highlight: '#fb7185', trim: '#fbbf24', glow: '#f43f5e' },
  { id: 'cobalt', label: 'Blue', body: '#2563eb', highlight: '#60a5fa', trim: '#38bdf8', glow: '#3b82f6' },
  { id: 'galaxy', label: 'Purple', body: '#7c3aed', highlight: '#c084fc', trim: '#f472b6', glow: '#a855f7' }
];

export const TARGET_ZONES: { id: TargetZone; label: string; ox: number; oy: number }[] = [
  { id: 'center', label: 'Center Jab!', ox: 0, oy: -0.05 },
  { id: 'left', label: 'Left Hook!', ox: -0.65, oy: -0.1 },
  { id: 'right', label: 'Right Hook!', ox: 0.65, oy: -0.1 },
  { id: 'low', label: 'Body Shot!', ox: 0, oy: 0.62 }
];

export interface PunchBurst {
  x: number;
  y: number;
  text: string;
  subtext: string;
  color: string;
  age: number;
  duration: number;
}

export interface SparkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  age: number;
  duration: number;
}

export interface TrailPoint {
  x: number;
  y: number;
  age: number;
}

export interface PunchResult {
  power: number;      // 1..100
  speedMph: number;   // 6..99
  label: string;
  handIndex: number;
  hitX: number;
  hitY: number;
  hitTarget: boolean;
}

interface HandMemory {
  x: number;
  y: number;
  smoothSpan?: number;
  seen: number;
  handSeen?: number;
  vx: number;
  vy: number;
  vz: number;
  peakSpeed: number;
  peakAt: number;
  lastPunchVx: number;
  lastPunchVy: number;
  phase: 'ready' | 'retracting';
  retractUntil: number;
}

const MIN_PUNCH_SPEED = 0.85; // deliberate punch speed (normalized 3D units / sec)
const MAX_PUNCH_SPEED = 3.6;
const RETRACT_MIN_MS = 120;
const COMBO_WINDOW_MS = 2200;
export const BLITZ_DURATION_SEC = 30;

export const BAG_ANCHOR: Point = { x: 0.5, y: 0.08 };
export const BAG_LENGTH = 0.42;

export function powerLabel(power: number): string {
  if (power >= 90) return 'TURBO BOOM!';
  if (power >= 72) return 'SUPER POW!';
  if (power >= 50) return 'BAM!';
  if (power >= 30) return 'WHAM!';
  return 'TAP!';
}

export function speedToMetrics(normSpeed: number, isFist: boolean): { power: number; speedMph: number } {
  const clamped = Math.max(0, Math.min(MAX_PUNCH_SPEED, normSpeed));
  const ratio = Math.max(0, (clamped - MIN_PUNCH_SPEED * 0.45) / (MAX_PUNCH_SPEED - MIN_PUNCH_SPEED * 0.45));
  const curved = Math.pow(Math.min(1, ratio), 0.8);
  const fistBonus = isFist ? 12 : 0;
  const power = Math.max(8, Math.min(100, Math.round(curved * 88 + fistBonus)));
  const speedMph = Math.max(6, Math.min(99, Math.round(8 + curved * 84 + (isFist ? 5 : 0))));
  return { power, speedMph };
}

function pointToSegmentDist(p: Point, a: Point, b: Point): { dist: number; t: number; closest: Point } {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const lenSq = abx * abx + aby * aby;
  if (lenSq <= 1e-6) {
    return { dist: Math.hypot(p.x - a.x, p.y - a.y), t: 0.5, closest: a };
  }
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.y - a.y) * aby) / lenSq));
  const cx = a.x + abx * t;
  const cy = a.y + aby * t;
  return { dist: Math.hypot(p.x - cx, p.y - cy), t, closest: { x: cx, y: cy } };
}

/**
 * Shortest distance between swept hand path [p1, p2] and bag capsule [a, b].
 * Ensures ultra-fast punches that cross the bag between frames still register.
 */
function segmentToSegmentDist(p1: Point, p2: Point, a: Point, b: Point): { dist: number; hitPoint: Point } {
  let bestDist = Infinity;
  let bestPoint = p2;
  const samples = 4;
  for (let i = 0; i <= samples; i++) {
    const s = i / samples;
    const p = { x: p1.x + (p2.x - p1.x) * s, y: p1.y + (p2.y - p1.y) * s };
    const res = pointToSegmentDist(p, a, b);
    if (res.dist < bestDist) {
      bestDist = res.dist;
      bestPoint = p;
    }
  }
  return { dist: bestDist, hitPoint: bestPoint };
}

export class BoxingBagEngine {
  // Primary pendulum swing: left/right (angle) & forward/back into depth (depthZ)
  angle = 0;
  angularVel = 0;
  depthZ = 0;       // positive = pushed away from player (into screen)
  depthVel = 0;

  // Secondary bag-body whip & vertical bob from uppercuts/hooks
  whipAngle = 0;
  whipVel = 0;
  bounceY = 0;
  bounceVel = 0;

  // Localized impact deformation where the punch landed (-1..1 in bag space)
  dentX = 0;
  dentY = 0;
  dentAmount = 0;
  squash = 0;
  flash = 0;
  shake = 0;

  weight: BagWeight = 'classic';
  themeIndex = 0;
  mode: BoxingMode = 'free';

  // Target mode state
  targetZone: TargetZone = 'center';
  targetHits = 0;

  // Blitz 30s mode state
  blitzActive = false;
  blitzFinished = false;
  blitzTimeLeft = BLITZ_DURATION_SEC;
  blitzScore = 0;
  blitzBestScore = 0;

  punches = 0;
  combo = 0;
  bestCombo = 0;
  lastPower = 0;
  bestPower = 0;
  lastSpeedMph = 0;
  bestSpeedMph = 0;
  lastHitAt = -Infinity;

  bursts: PunchBurst[] = [];
  sparks: SparkParticle[] = [];
  trails: [TrailPoint[], TrailPoint[]] = [[], []];

  private handMem: [HandMemory | null, HandMemory | null] = [null, null];

  getBagSegment(): { top: Point; bottom: Point; center: Point; persp: number } {
    const persp = 1 / (1 + Math.max(-0.25, this.depthZ) * 0.42);
    const chainLen = 0.15 * persp;
    const bagH = 0.42 * persp;
    const ringX = BAG_ANCHOR.x + Math.sin(this.angle) * chainLen;
    const ringY = BAG_ANCHOR.y + Math.cos(this.angle) * chainLen - this.depthZ * 0.04 + this.bounceY;

    const bodyTilt = this.angle * 0.85 + this.whipAngle * 0.45;
    const sinB = Math.sin(bodyTilt);
    const cosB = Math.cos(bodyTilt);
    const top = { x: ringX + sinB * 0.03 * persp, y: ringY + cosB * 0.03 * persp };
    const bottom = { x: ringX + sinB * bagH, y: ringY + cosB * bagH };
    const center = { x: (top.x + bottom.x) * 0.5, y: (top.y + bottom.y) * 0.5 };
    return { top, bottom, center, persp };
  }

  getBagCenter(): Point {
    return this.getBagSegment().center;
  }

  startBlitz() {
    this.mode = 'blitz';
    this.blitzActive = true;
    this.blitzFinished = false;
    this.blitzTimeLeft = BLITZ_DURATION_SEC;
    this.blitzScore = 0;
    this.punches = 0;
    this.combo = 0;
    this.lastPower = 0;
    this.lastSpeedMph = 0;
  }

  pickNextTarget() {
    const choices = TARGET_ZONES.filter((z) => z.id !== this.targetZone);
    const next = choices[Math.floor(Math.random() * choices.length)] ?? TARGET_ZONES[0];
    this.targetZone = next.id;
  }

  resetStats() {
    this.punches = 0;
    this.combo = 0;
    this.bestCombo = 0;
    this.lastPower = 0;
    this.bestPower = 0;
    this.lastSpeedMph = 0;
    this.bestSpeedMph = 0;
    this.lastHitAt = -Infinity;
    this.targetHits = 0;
    this.blitzActive = false;
    this.blitzFinished = false;
    this.blitzTimeLeft = BLITZ_DURATION_SEC;
    this.blitzScore = 0;
    this.angle = 0;
    this.angularVel = 0;
    this.depthZ = 0;
    this.depthVel = 0;
    this.whipAngle = 0;
    this.whipVel = 0;
    this.bounceY = 0;
    this.bounceVel = 0;
    this.dentAmount = 0;
    this.squash = 0;
    this.flash = 0;
    this.shake = 0;
    this.bursts = [];
    this.sparks = [];
    this.trails = [[], []];
  }

  /**
   * Advance physics simulation. Returns true if a Blitz round just ended this frame.
   */
  step(dt: number, now: number): boolean {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    const cfg = BAG_WEIGHTS[this.weight];

    let blitzEnded = false;
    if (this.mode === 'blitz' && this.blitzActive) {
      this.blitzTimeLeft = Math.max(0, this.blitzTimeLeft - safeDt);
      if (this.blitzTimeLeft <= 0) {
        this.blitzActive = false;
        this.blitzFinished = true;
        this.blitzBestScore = Math.max(this.blitzBestScore, this.blitzScore);
        blitzEnded = true;
      }
    }

    // Left/right pendulum
    const accelX = -cfg.stiffness * Math.sin(this.angle);
    this.angularVel += accelX * safeDt;
    this.angularVel *= Math.exp(-cfg.damping * safeDt);
    this.angle += this.angularVel * safeDt;

    if (this.angle > 0.95) {
      this.angle = 0.95;
      this.angularVel = Math.min(0, this.angularVel * -0.45);
    } else if (this.angle < -0.95) {
      this.angle = -0.95;
      this.angularVel = Math.max(0, this.angularVel * -0.45);
    }

    // Forward/back depth pendulum
    const accelZ = -cfg.stiffness * 1.15 * this.depthZ;
    this.depthVel += accelZ * safeDt;
    this.depthVel *= Math.exp(-cfg.damping * 1.15 * safeDt);
    this.depthZ += this.depthVel * safeDt;

    if (this.depthZ > 0.85) {
      this.depthZ = 0.85;
      this.depthVel = Math.min(0, this.depthVel * -0.4);
    } else if (this.depthZ < -0.45) {
      this.depthZ = -0.45;
      this.depthVel = Math.max(0, this.depthVel * -0.4);
    }

    // Secondary whip of the lower bag
    const whipAccel = -cfg.stiffness * 2.1 * this.whipAngle;
    this.whipVel += whipAccel * safeDt;
    this.whipVel *= Math.exp(-cfg.damping * 1.8 * safeDt);
    this.whipAngle += this.whipVel * safeDt;

    // Vertical chain bounce
    const bounceAccel = -cfg.stiffness * 3.2 * this.bounceY;
    this.bounceVel += bounceAccel * safeDt;
    this.bounceVel *= Math.exp(-cfg.damping * 2.4 * safeDt);
    this.bounceY += this.bounceVel * safeDt;

    this.dentAmount = Math.max(0, this.dentAmount - safeDt * 3.6);
    this.squash = Math.max(0, this.squash - safeDt * 4.5);
    this.flash = Math.max(0, this.flash - safeDt * 3.8);
    this.shake = Math.max(0, this.shake - safeDt * 5.2);

    if (this.combo > 0 && now - this.lastHitAt > COMBO_WINDOW_MS) {
      this.combo = 0;
    }

    this.bursts = this.bursts.filter((b) => {
      b.age += safeDt;
      return b.age < b.duration;
    });

    this.sparks = this.sparks.filter((s) => {
      s.age += safeDt;
      s.x += s.vx * safeDt;
      s.y += s.vy * safeDt;
      s.vy += 0.55 * safeDt;
      return s.age < s.duration;
    });

    for (const i of [0, 1] as const) {
      this.trails[i] = this.trails[i].filter((tp) => {
        tp.age += safeDt;
        return tp.age < 0.18;
      });
    }

    return blitzEnded;
  }

  /**
   * Update hand tracking state and detect 3D air punches (2D swing + forward jab)
   * against the tilted bag capsule, using swept-segment collision and anti-jitter filtering.
   */
  trackHand(
    handIndex: 0 | 1,
    palm: Point | undefined,
    fist: boolean,
    now: number,
    span?: number,
    handSeen?: number
  ): PunchResult | null {
    const prev = this.handMem[handIndex];
    if (!palm) {
      if (prev && now - prev.seen > 160) {
        this.handMem[handIndex] = null;
      }
      return null;
    }

    // Ignore duplicate frames if the detector hasn't produced a new sample yet
    if (prev && handSeen !== undefined && prev.handSeen === handSeen) {
      return null;
    }

    // Reset memory after a tracking dropout so a teleport isn't mistaken for a punch
    if (!prev || now - prev.seen > 150) {
      this.handMem[handIndex] = {
        x: palm.x,
        y: palm.y,
        smoothSpan: span,
        seen: now,
        handSeen,
        vx: 0,
        vy: 0,
        vz: 0,
        peakSpeed: 0,
        peakAt: now,
        lastPunchVx: 0,
        lastPunchVy: 0,
        phase: 'ready',
        retractUntil: 0
      };
      return null;
    }

    const dt = Math.max(0.012, (now - prev.seen) / 1000);
    const dx = palm.x - prev.x;
    const dy = palm.y - prev.y;
    const frameDisp = Math.hypot(dx, dy);
    const vx = dx / dt;
    const vy = dy / dt;

    // Smooth palm span to reject 1-frame landmark noise; only count clear forward expansion
    let vz = 0;
    let spanGrowth = 0;
    if (span !== undefined) {
      if (prev.smoothSpan !== undefined) {
        const nextSmooth = prev.smoothSpan * 0.6 + span * 0.4;
        spanGrowth = nextSmooth - prev.smoothSpan;
        if (spanGrowth > 0.008) {
          vz = (spanGrowth / dt) * 4.2;
        }
        prev.smoothSpan = nextSmooth;
      } else {
        prev.smoothSpan = span;
      }
    }

    const speed3d = Math.hypot(vx, vy, vz);
    const prevPalm = { x: prev.x, y: prev.y };

    prev.x = palm.x;
    prev.y = palm.y;
    prev.seen = now;
    prev.handSeen = handSeen;
    prev.vx = prev.vx * 0.25 + vx * 0.75;
    prev.vy = prev.vy * 0.25 + vy * 0.75;
    prev.vz = prev.vz * 0.25 + vz * 0.75;

    // Record ribbon trail only for deliberate fast swings
    if (speed3d > 0.65) {
      this.trails[handIndex].push({ x: palm.x, y: palm.y, age: 0 });
      if (this.trails[handIndex].length > 9) this.trails[handIndex].shift();
    }

    // Keep rolling 95ms peak speed so fast snaps aren't under-measured
    if (now - prev.peakAt > 95 || speed3d >= prev.peakSpeed) {
      prev.peakSpeed = speed3d;
      prev.peakAt = now;
    }

    const seg = this.getBagSegment();
    const { dist, hitPoint } = segmentToSegmentDist(prevPalm, palm, seg.top, seg.bottom);
    const hitRadius = 0.2 * seg.persp;

    // Anti-retract: wait until minimum cooldown AND hand either stops or physically leaves the bag
    if (prev.phase === 'retracting') {
      const currentDist = pointToSegmentDist(palm, seg.top, seg.bottom).dist;
      if (now >= prev.retractUntil && (speed3d < 0.2 || currentDist > hitRadius + 0.04)) {
        prev.phase = 'ready';
      }
      return null;
    }

    // Require genuine displacement or forward expansion (prevents stationary jitter / head sway)
    const activeMotion = frameDisp >= 0.024 || spanGrowth >= 0.008;
    const effectiveSpeed = Math.max(speed3d, prev.peakSpeed);
    if (!activeMotion || effectiveSpeed < MIN_PUNCH_SPEED || dist > hitRadius) {
      return null;
    }

    prev.phase = 'retracting';
    prev.retractUntil = now + RETRACT_MIN_MS;
    prev.lastPunchVx = prev.vx;
    prev.lastPunchVy = prev.vy;
    prev.peakSpeed = 0;

    const { power, speedMph } = speedToMetrics(effectiveSpeed, fist);
    return this.applyHit(handIndex, power, speedMph, prev.vx, prev.vy, hitPoint.x, hitPoint.y, now);
  }

  /**
   * Apply a punch at (hitX, hitY) with velocity vector (vx, vy) and calculated power.
   */
  applyHit(
    handIndex: number,
    power: number,
    speedMph: number,
    vx: number,
    vy: number,
    hitX: number,
    hitY: number,
    now: number
  ): PunchResult {
    const cfg = BAG_WEIGHTS[this.weight];
    const seg = this.getBagSegment();

    // Normalized hit offset relative to bag center (-1..1)
    const offsetX = Math.max(-1, Math.min(1, (hitX - seg.center.x) / (0.11 * seg.persp)));
    const offsetY = Math.max(-1, Math.min(1, (hitY - seg.center.y) / (0.19 * seg.persp)));

    const force = Math.pow(Math.max(0.08, power / 100), 1.15);
    const velMag = Math.hypot(vx, vy);
    const unitVx = velMag > 0.1 ? vx / velMag : -offsetX * 0.7;
    const unitVy = velMag > 0.1 ? vy / velMag : 0;

    const leverArm = 1.0 + offsetY * 0.35;
    const pushX = unitVx * 0.7 - offsetX * 0.45;
    const lateralImpulse = (pushX * (0.8 + force * 4.4) * leverArm) / cfg.mass;
    this.angularVel += lateralImpulse;

    const centerFactor = 1 - Math.abs(offsetX) * 0.45;
    const depthImpulse = ((0.65 + force * 3.9) * centerFactor * leverArm) / cfg.mass;
    this.depthVel += depthImpulse;

    const whipDir = Math.sign(pushX) || 1;
    this.whipVel += (whipDir * force * (0.5 + offsetY * 1.4)) / cfg.mass;
    this.bounceVel += (unitVy * force * 0.42 - force * 0.12) / cfg.mass;

    this.dentX = offsetX;
    this.dentY = offsetY;
    this.dentAmount = Math.min(1, 0.25 + force * 0.75);
    this.squash = Math.min(1, 0.2 + force * 0.8);
    this.flash = 1;
    if (power >= 75) {
      this.shake = Math.min(1, (power - 70) / 30);
    }

    // Target mode check
    let hitTarget = false;
    if (this.mode === 'targets') {
      const target = TARGET_ZONES.find((z) => z.id === this.targetZone) ?? TARGET_ZONES[0];
      const targetDist = Math.hypot(offsetX - target.ox, offsetY - target.oy);
      if (targetDist <= 0.72) {
        hitTarget = true;
        this.targetHits += 1;
        this.pickNextTarget();
      }
    }

    this.punches += 1;
    const comboStep = hitTarget ? 2 : 1;
    this.combo = now - this.lastHitAt <= COMBO_WINDOW_MS ? this.combo + comboStep : comboStep;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    this.lastHitAt = now;
    this.lastPower = power;
    this.bestPower = Math.max(this.bestPower, power);
    this.lastSpeedMph = speedMph;
    this.bestSpeedMph = Math.max(this.bestSpeedMph, speedMph);

    if (this.mode === 'blitz' && this.blitzActive) {
      this.blitzScore += power + this.combo * 5;
    }

    const label = hitTarget ? 'TARGET! 2×' : powerLabel(power);
    const theme = BAG_THEMES[this.themeIndex % BAG_THEMES.length];

    this.bursts.push({
      x: hitX,
      y: hitY,
      text: label,
      subtext: `${power}% • ${speedMph} mph`,
      color: hitTarget ? '#4ade80' : power >= 75 ? '#fde047' : theme.highlight,
      age: 0,
      duration: 0.78
    });

    const sparkCount = hitTarget || power >= 75 ? 16 : 9;
    for (let i = 0; i < sparkCount; i++) {
      const theta = (Math.PI * 2 * i) / sparkCount + (Math.random() - 0.5) * 0.4;
      const spd = 0.25 + Math.random() * 0.55 * (0.5 + power / 100);
      this.sparks.push({
        x: hitX,
        y: hitY,
        vx: Math.cos(theta) * spd,
        vy: Math.sin(theta) * spd - 0.12,
        size: 3 + Math.random() * 4,
        color: hitTarget ? '#4ade80' : i % 2 === 0 ? '#fde047' : theme.highlight,
        age: 0,
        duration: 0.48 + Math.random() * 0.2
      });
    }

    return { power, speedMph, label, handIndex, hitX, hitY, hitTarget };
  }
}
