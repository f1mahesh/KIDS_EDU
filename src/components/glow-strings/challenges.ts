import { fingers, type GlowString, type Point } from './strings.ts';

export const modes = ['Free Play', 'Simple Stretch', 'Gravity Ball', 'Star Catcher'] as const;
export type Mode = typeof modes[number];
export type Bounds = Point & { width: number; height: number };
export const names = ['pink', 'gold', 'green', 'blue', 'purple'];
const starOrder = [2, 0, 3, 1, 4];
const goals = [.76, .24, .5];

// Sample a position on the actual vibrating string, including dragged bends.
export function along(nodes: Point[], t: number) {
  const at = Math.max(0, Math.min(1, t)) * (nodes.length - 1);
  const i = Math.min(nodes.length - 2, Math.floor(at));
  const a = nodes[i], b = nodes[i + 1];
  return { x: a.x + (b.x - a.x) * (at - i), y: a.y + (b.y - a.y) * (at - i) };
}

function touches(nodes: Point[], p: Point, radius: number) {
  for (let i = 1; i < nodes.length; i++) {
    const a = nodes[i - 1], b = nodes[i];
    const dx = b.x - a.x, dy = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    if (Math.hypot(a.x + dx * t - p.x, a.y + dy * t - p.y) < radius) return true;
  }
  return false;
}

export class Round {
  mode: Mode = 'Free Play';
  score = 0;
  ball = .5;
  speed = 0;
  balance = 0;
  star?: Point;
  private starHome?: Point;
  private time = 0;
  private wait = 0;

  get simple() { return this.mode === 'Simple Stretch'; }
  get total() {
    return this.mode === 'Gravity Ball' ? goals.length : this.mode === 'Star Catcher' ? starOrder.length : 0;
  }
  get complete() { return this.total > 0 && this.score === this.total; }
  get finger() { return this.mode === 'Star Catcher' ? starOrder[this.score] ?? 4 : 2; }
  get goal() { return goals[this.score] ?? .5; }

  start(mode: Mode) {
    this.mode = mode;
    this.score = this.speed = this.balance = this.time = this.wait = 0;
    this.ball = .5;
    this.reframe();
  }

  reframe() {
    this.starHome = this.star = undefined;
  }

  hint(camera: boolean) {
    if (this.simple) return camera ? 'Move your hands apart and together.' : 'Drag the ends or stretch the middle.';
    if (this.complete) return this.mode === 'Gravity Ball' ? 'All three rings balanced!' : 'You caught all five colors!';
    if (this.mode === 'Gravity Ball') return camera
      ? 'Tilt your middle fingers to roll the ball into the ring.'
      : 'Lift one end to roll the ball into the ring.';
    if (this.mode === 'Star Catcher') {
      const finger = fingers[this.finger].toLowerCase();
      return 'Catch the star with the ' + names[this.finger] + ' ' + finger + ' string.';
    }
    return camera ? 'Stretch your hands or wiggle a finger to play.' : 'Drag the glowing ends or pluck a string.';
  }

  // A goal is worth one catch. There is no penalty for missing or losing a hand.
  update(dt: number, string: GlowString, frame: Bounds, radius: number, reduced: boolean) {
    if (!this.total || this.complete) return false;
    this.time += dt;
    if (this.wait > 0) {
      this.wait -= dt;
      this.star = undefined;
      return false;
    }
    if (this.mode === 'Gravity Ball') {
      // Gravity projected onto a short stretch of the cord, with rolling
      // friction and a gentle brake in the ring to help small hands settle.
      const a = along(string.nodes, this.ball - .08), b = along(string.nodes, this.ball + .08);
      const slope = (b.y - a.y) / Math.max(1, Math.hypot(b.y - a.y, b.x - a.x));
      const near = Math.abs(this.ball - this.goal) < .085;
      // A finger can only travel a short vertical distance on a wide screen.
      const sensitivity = Math.max(1, Math.min(2.4, frame.width / frame.height * .85));
      const acceleration = near ? (this.goal - this.ball) * 46 : Math.max(-3, Math.min(3, 3.6 * sensitivity * slope));
      this.speed = (this.speed + acceleration * dt) * Math.exp(-(near ? 13 : 2.8) * dt);
      this.ball += this.speed * dt;
      if (this.ball < .04 || this.ball > .96) {
        this.ball = Math.max(.04, Math.min(.96, this.ball));
        this.speed *= -.35;
      }
      this.balance = near ? this.balance + dt : 0;
      if (this.balance < .5) return false;
      this.ball = this.goal;
      this.balance = this.speed = 0;
    } else {
      // Put the star a short reach away, never directly on the correct cord.
      if (!this.starHome) {
        const mid = along(string.nodes, .5);
        const offset = Math.min(frame.height * .21, Math.max(radius * 3, frame.height * .135));
        const x = frame.x + frame.width * [.46, .58, .4, .55, .48][this.score];
        const y = mid.y + (mid.y > frame.y + frame.height / 2 ? -offset : offset);
        this.starHome = { x, y: Math.min(frame.y + frame.height * .84, Math.max(frame.y + frame.height * .16, y)) };
        if (touches(string.nodes, this.starHome, radius * 1.6)) {
          this.starHome.y = frame.y + frame.height * (mid.y > frame.y + frame.height / 2 ? .22 : .78);
        }
      }
      this.star = { x: this.starHome.x, y: this.starHome.y + (reduced ? 0 : Math.sin(this.time * 2) * radius * .24) };
      if (!touches(string.nodes, this.star, radius * 1.12)) return false;
      this.starHome = undefined;
    }
    this.score++;
    this.wait = .4;
    return true;
  }
}
