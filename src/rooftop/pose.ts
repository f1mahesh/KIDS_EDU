export type RooftopLane = -1 | 0 | 1;
export type RooftopReading = {
  lane: RooftopLane;
  duck: boolean;
  jump: boolean;
  status: 'calibrating' | 'ready' | 'lost';
};

type Landmark = { x: number; y: number; visibility: number };
type Body = { center: number; shoulders: number; hips: number; feet: number; width: number };

function readBody(points: readonly Landmark[] | undefined): Body | undefined {
  if (!points) return;
  const [leftShoulder, rightShoulder, leftHip, rightHip, leftFoot, rightFoot] =
    [11, 12, 23, 24, 27, 28].map(index => points[index]);
  if (![leftShoulder, rightShoulder, leftHip, rightHip, leftFoot, rightFoot].every(point =>
    point && point.visibility >= .52 && point.x > .015 && point.x < .985 && point.y > .01 && point.y < .99)) return;

  return {
    center: 1 - ((leftHip.x + rightHip.x) * .4 + (leftShoulder.x + rightShoulder.x) * .1),
    shoulders: (leftShoulder.y + rightShoulder.y) / 2,
    hips: (leftHip.y + rightHip.y) / 2,
    feet: (leftFoot.y + rightFoot.y) / 2,
    width: Math.abs(leftShoulder.x - rightShoulder.x)
  };
}

const initialReading: RooftopReading = { lane: 0, duck: false, jump: false, status: 'calibrating' };

export class RooftopPose {
  private neutral?: Body;
  private candidate?: Body;
  private candidateSince = 0;
  private stableSamples = 0;
  private missingSince?: number;
  private recoverySamples = 0;
  private lastSample = -Infinity;
  private side = 0;
  private drop = 0;
  private reading = initialReading;

  sample(points: readonly Landmark[] | undefined, now: number): RooftopReading {
    const body = readBody(points);
    if (!body) {
      this.missingSince ??= now;
      this.recoverySamples = 0;
      this.candidate = undefined;
      if (now - this.missingSince >= 460) this.reading = { lane: 0, duck: false, jump: false, status: 'lost' };
      return this.reading;
    }

    this.missingSince = undefined;
    if (!this.neutral) {
      // Ignore crouched, sideways, cropped, or tiny poses during standing calibration.
      if (body.feet - body.shoulders < .24 || body.width < .045 ||
          body.feet - body.hips < (body.hips - body.shoulders) * .93 || Math.abs(body.center - .5) > .22) {
        this.candidate = undefined;
        this.reading = initialReading;
        return this.reading;
      }
      const candidate = this.candidate;
      if (!candidate || Math.abs(body.center - candidate.center) > .03 ||
          Math.abs(body.hips - candidate.hips) > .035 || Math.abs(body.feet - candidate.feet) > .035) {
        this.candidate = body;
        this.candidateSince = now;
        this.stableSamples = 1;
      } else {
        this.stableSamples++;
      }
      if (this.stableSamples < 5 || now - this.candidateSince < 375) {
        this.reading = initialReading;
        return this.reading;
      }
      this.neutral = candidate ?? body;
    }

    const recovering = this.reading.status === 'lost';
    if (recovering && ++this.recoverySamples < 2) return this.reading;
    const neutral = this.neutral;
    const side = body.center - neutral.center;
    // Require shoulders and hips to lower together relative to the feet. A bow alone leaves the hips high.
    const drop = Math.min(body.shoulders - neutral.shoulders, body.hips - neutral.hips) - (body.feet - neutral.feet);
    const alpha = 1 - Math.exp(-(now - this.lastSample) / 42);
    this.side += (side - this.side) * alpha;
    this.drop += (drop - this.drop) * alpha;
    this.lastSample = now;

    const laneThreshold = Math.min(.14, Math.max(.052, neutral.width * .69));
    const direction = Math.sign(this.side) as RooftopLane;
    const lane = Math.abs(this.side) > laneThreshold * (direction === this.reading.lane ? .63 : 1) ? direction : 0;
    const legLength = neutral.feet - neutral.hips;
    const duck = this.drop > legLength * (this.reading.duck ? .11 : .20);
    const wrists = [points?.[15], points?.[16]];
    const jump = wrists.every(wrist => wrist && wrist.visibility >= .55 && wrist.y > .01 &&
      wrist.y < body.shoulders - neutral.width * (this.reading.jump ? .12 : .35));
    this.reading = { lane, duck, jump, status: 'ready' };
    return this.reading;
  }
}
