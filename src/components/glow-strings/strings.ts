export type Point = { x: number; y: number };
export type Node = Point & { vx: number; vy: number; held: boolean };
export const fingers = ['Thumb', 'Index finger', 'Middle finger', 'Ring finger', 'Pinky'];
export const colors = ['#ff448c', '#ffb52e', '#37f298', '#2ecaff', '#b478ff'];

const segments = 24;
const step = 1 / 180;
const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);

// On large screens two neighboring simulation points can be further apart
// than a fingertip. Test the entire half-segment on either side of a node.
function hitDistance(point: Point, node: Point, neighbor: Point) {
  const dx = neighbor.x - node.x, dy = neighbor.y - node.y;
  const x = point.x - node.x, y = point.y - node.y;
  const t = Math.max(0, Math.min(.5, (x * dx + y * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - t * dx, y - t * dy);
}

export class GlowString {
  nodes: Node[] = Array.from({ length: segments + 1 }, () => ({ x: 0, y: 0, vx: 0, vy: 0, held: false }));
  ends = [this.nodes[0], this.nodes[segments]];
  tension = 0;
  private remainder = 0;
  // Distance along the string, direction and remaining brightness.
  waves: { t: number; direction: number; energy: number }[] = [];

  excite(t: number, intensity: number, size: number) {
    const index = Math.round(t * segments);
    const left = this.ends[0], right = this.ends[1];
    const length = Math.max(1, distance(left, right));
    for (const direction of [-1, 1]) {
      if (index + direction < 0 || index + direction > segments) continue;
      this.waves.push({ t, direction, energy: intensity });
      // Send a transverse impulse away from the moving finger.
      for (let i = 1; i <= 3; i++) {
        const p = this.nodes[index + direction * i];
        if (!p || p.held || this.ends.includes(p)) continue;
        const impulse = size * intensity * (4 - i) * 1.7 / length;
        p.vx += (right.y - left.y) * impulse;
        p.vy -= (right.x - left.x) * impulse;
      }
    }
    this.waves = this.waves.slice(-6);
  }

  reset(finger: number, width: number, height: number) {
    this.waves.length = 0;
    const inset = width * [.215, .16, .125, .15, .20][finger];
    const y = !finger && width < 490 ? Math.min(height * .16, Math.max(78, height * .105))
      : height * (.105 + finger * .18);
    this.ends[0].x = inset;
    this.ends[1].x = width - inset;
    this.ends[0].y = this.ends[1].y = y;
    for (const node of this.nodes) node.held = false;
    this.advance(0, width, height, true);
  }

  // Straight segments between the fingertips and any held points. Keep the
  // hit targets on the line even after a large drag, without spring motion.
  stretch() {
    this.waves.length = 0;
    this.remainder = 0;
    let start = 0;
    for (let end = 1; end <= segments; end++) {
      if (end !== segments && !this.nodes[end].held) continue;
      const a = this.nodes[start], b = this.nodes[end];
      for (let i = start + 1; i < end; i++) {
        const p = this.nodes[i];
        const t = (i - start) / (end - start);
        p.x = a.x + t * (b.x - a.x);
        p.y = a.y + t * (b.y - a.y);
        p.vx = p.vy = 0;
      }
      start = end;
    }
  }

  // Solve the damped wave equation between pinned points. A longer string
  // carries waves faster and sags less under the same gravity.
  advance(seconds: number, width: number, height: number, settle: boolean) {
    let length = 0;
    let start = 0;
    for (let i = 1; i <= segments; i++) {
      if (i === segments || this.nodes[i].held) {
        length += distance(this.nodes[start], this.nodes[i]);
        start = i;
      }
    }
    this.tension = Math.min(1, length / (.94 * width));
    const speed = 1.9 + 4.3 * this.tension ** 2;
    const gravity = Math.min(width, height) * 5.5;
    if (settle) {
      this.waves.length = 0;
      // Exact resting parabola, also used for reduced motion.
      start = 0;
      for (let i = 1; i <= segments; i++) {
        if (i !== segments && !this.nodes[i].held) continue;
        const a = this.nodes[start], b = this.nodes[i];
        const sag = gravity * ((i - start) / (segments * speed)) ** 2 / 2;
        for (let j = start + 1; j < i; j++) {
          const p = this.nodes[j];
          const t = (j - start) / (i - start);
          p.x = a.x + (b.x - a.x) * t;
          p.y = a.y + (b.y - a.y) * t + sag * t * (1 - t);
          p.vx = p.vy = 0;
        }
        start = i;
      }
      this.remainder = 0;
      return;
    }

    // Keep the integration step small even on slower camera frames.
    for (const wave of this.waves) {
      wave.t += wave.direction * seconds * speed * .48;
      if (wave.t < 0 || wave.t > 1) {
        wave.t = wave.t < 0 ? -wave.t : 2 - wave.t;
        wave.direction *= -1;
        wave.energy *= .52;
      }
      wave.energy -= seconds * .52;
    }
    if (this.waves.length) this.waves = this.waves.filter(wave => wave.energy > 0);
    const stiffness = (segments * speed) ** 2;
    const damping = Math.exp(-7 * step);
    this.remainder += Math.min(seconds, .067);
    while (this.remainder >= step) {
      this.remainder -= step;
      for (let i = 1; i < segments; i++) {
        const a = this.nodes[i - 1], p = this.nodes[i], b = this.nodes[i + 1];
        if (p.held) continue;
        p.vx = (p.vx + (a.x + b.x - 2 * p.x) * stiffness * step) * damping;
        p.vy = (p.vy + ((a.y + b.y - 2 * p.y) * stiffness + gravity) * step) * damping;
      }
      for (let i = 1; i < segments; i++) {
        const p = this.nodes[i];
        p.x += p.vx * step;
        p.y += p.vy * step;
      }
    }
  }
}

export type Grab = { string: GlowString; node: Node };

export function grab(strings: GlowString[], point: Point): Grab | undefined {
  // Prefer the large end targets. A second finger can still pick up the
  // other end, even after the two ends have been dragged together.
  for (const endsOnly of [true, false]) {
    let closest: Grab | undefined;
    let best = endsOnly ? 36 : 28;
    for (const string of strings) {
      const nodes = endsOnly ? string.ends : string.nodes;
      for (const [i, node] of nodes.entries()) {
        if (node.held) continue;
        const d = endsOnly ? distance(point, node) : Math.min(
          hitDistance(point, node, nodes[i - 1] ?? node),
          hitDistance(point, node, nodes[i + 1] ?? node)
        );
        if (d < best) {
          best = d;
          closest = { string, node };
        }
      }
    }
    if (closest) {
      closest.node.held = true;
      closest.node.vx = closest.node.vy = 0;
      return closest;
    }
  }
}
