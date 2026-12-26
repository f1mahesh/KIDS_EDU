import type { Hand } from '../handTracking';

export const colors = ['#ff568f', '#ffac42', '#f9ed60', '#5cf6ac', '#49caff', '#bb8bff'];
const rainbow = [...colors, '#64f5fe', '#ff855e', '#ccfa55', '#f681ff'];
export const widths = [4, 9, 17];
export type Limit = 1 | 5 | 10;
export type Point = { x: number; y: number };
export type Mark = { from: Point; to: Point; color: string; width: number; aspect: number };
type Pen = { at: Point; color: string };

// Keep the fingers that are already painting when more fingers enter the
// frame than the selected limit allows. Prefer a pointing index on entry.
export function drawingTips(hands: (Hand | undefined)[], now: number, limit: Limit, active: Map<number, Pen>) {
  const tips = new Map<number, Point>();
  for (const id of [...active.keys(), 1, 0, 2, 3, 4, 6, 5, 7, 8, 9]) {
    const hand = hands[Math.floor(id / 5)];
    if (!hand || now - hand.seen > 100 || !hand.raised[id % 5]) continue;
    const tip = hand.tips[id % 5];
    if (tip.x < 0 || tip.x > 1 || tip.y < 0 || tip.y > 1) continue;
    tips.set(id, tip);
    if (tips.size === limit) break;
  }
  return tips;
}

export class Drawing {
  aspect = 1;
  limit: Limit = 10;
  color = -1;
  size = 1;
  paused = false;
  pens = new Map<number, Pen>();
  // Coordinates are fractions of the canvas, so rotating or switching input
  // keeps the picture. Each simultaneous gesture is one undoable action.
  private history: (Mark[] | null)[] = [];
  private nextColor = 0;

  get canUndo() { return this.history.length > 0; }
  get empty() { return !this.history.at(-1); }

  move(id: number, point: Point, camera = false): Mark | undefined {
    if (this.paused) return;
    let pen = this.pens.get(id);
    if (pen && camera) {
      const distance = Math.hypot(pen.at.x - point.x, pen.at.y - point.y);
      if (distance < .003) return;
      // Break the stroke if tracking jumps across the picture.
      if (distance > .2) {
        this.pens.delete(id);
        pen = undefined;
      }
    }
    if (!pen) {
      if (this.pens.size >= this.limit) return;
      if (!this.pens.size) this.history.push([]);
      const index = camera ? id : this.nextColor++ % rainbow.length;
      pen = { at: point, color: this.color < 0 ? rainbow[index] : colors[this.color] };
      this.pens.set(id, pen);
    }
    const mark = { from: pen.at, to: point, color: pen.color, width: widths[this.size], aspect: this.aspect };
    pen.at = point;
    this.history.at(-1)!.push(mark);
    return mark;
  }

  clear() {
    this.pens.clear();
    if (!this.empty) this.history.push(null);
  }

  undo() {
    this.pens.clear();
    this.history.pop();
  }

  replay(paint: (mark: Mark) => void) {
    for (let i = this.history.lastIndexOf(null) + 1; i < this.history.length; i++) {
      this.history[i]?.forEach(paint);
    }
  }
}
