import type { NormalizedLandmark } from '@mediapipe/tasks-vision';

export class Steps {
  private samples = 0;
  private standing = [0, 0];
  private raised = [false, false];
  private lastFoot = -1;
  private lastStep = -Infinity;

  sample(points: NormalizedLandmark[], now: number) {
    const [leftHip, rightHip, leftAnkle, rightAnkle] = [23, 24, 27, 28].map(index => points[index]);
    if (![leftHip, rightHip, leftAnkle, rightAnkle].every(point => point && point.visibility >= .6)) {
      this.samples = 0;
      this.standing = [0, 0];
      this.raised = [false, false];
      this.lastFoot = -1;
      return 'tracking';
    }
    const hip = (leftHip.y + rightHip.y) / 2;
    const distances = [leftAnkle.y - hip, rightAnkle.y - hip];
    if (this.samples < 8) {
      this.samples++;
      this.standing = distances.map((value, index) => this.standing[index] + (value - this.standing[index]) / this.samples);
      return 'calibrate';
    }
    const feet = distances.map((distance, index) => {
      const lift = this.standing[index] - distance;
      return lift > this.standing[index] * (this.raised[index] ? .07 : .15);
    });
    const foot = feet.findIndex((raised, index) => raised && !this.raised[index] && !feet[1 - index]);
    this.raised = feet;
    if (foot < 0 || foot === this.lastFoot || now - this.lastStep < 220) return 'ready';
    this.lastFoot = foot;
    this.lastStep = now;
    return 'step';
  }
}

export function handAction(points: NormalizedLandmark[], aspect: number) {
  const distance = (a: number, b: number) => Math.hypot((points[a].x - points[b].x) * aspect, points[a].y - points[b].y);
  const palm = distance(0, 9);
  const pinch = distance(4, 8) / Math.max(palm, .001);
  return {
    x: 1 - points[9].x,
    pinch,
    open: pinch > .63 && [8, 12, 16, 20].every(tip => distance(0, tip) > distance(0, tip - 2) * 1.12)
  };
}
