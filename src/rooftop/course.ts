import type { RunnerTheme } from './themes.ts';

export type Lane = -1 | 0 | 1;
export type ObstacleKind = 'seed' | 'planter' | 'arch' | 'hurdle';
type ObjectState = 'ready' | 'collected' | 'hit' | 'passed';

export type CourseObject = {
  id: number;
  lane: Lane;
  distance: number;
  kind: ObstacleKind;
  state: ObjectState;
};

export const ROUND_SECONDS = 60;
export const SEED_GOAL = 12;

const START_SPEED = 6.4;
const ACCELERATION = 0.036;
const distanceAt = (seconds: number) => (START_SPEED + ACCELERATION * seconds / 2) * seconds;
export const COURSE_DISTANCE = distanceAt(ROUND_SECONDS);

// Entries are paced in seconds at the runner's unobstructed speed.
const route: readonly [number, Lane, ObstacleKind][] = [
  [3, 0, 'seed'], [4, 0, 'seed'], [6, -1, 'seed'], [7, -1, 'seed'],
  [9, 1, 'seed'], [10, 1, 'seed'], [11.5, 0, 'planter'],
  [13.2, 0, 'seed'], [15, 0, 'arch'], [15.9, 0, 'seed'],
  [18, -1, 'seed'], [19.4, -1, 'planter'], [19.4, 1, 'seed'], [20.3, 1, 'seed'],
  [22.2, 0, 'seed'], [23.3, 0, 'arch'], [23.3, -1, 'planter'], [24.1, 0, 'seed'],
  [26.1, 1, 'arch'], [26.9, 1, 'seed'], [28.6, -1, 'seed'], [29.5, -1, 'seed'],
  [31.4, -1, 'planter'], [31.4, 0, 'planter'], [31.4, 1, 'seed'], [32.4, 1, 'seed'],
  [34.3, -1, 'arch'], [34.3, 0, 'planter'], [35.2, -1, 'seed'],
  [37, 0, 'seed'], [38.5, 0, 'arch'], [38.5, 1, 'planter'], [39.3, 0, 'seed'],
  [41, 1, 'seed'], [42.7, -1, 'planter'], [42.7, 0, 'planter'], [42.7, 1, 'arch'],
  [43.5, 1, 'seed'], [45.2, -1, 'seed'], [46.1, -1, 'seed'], [47.5, -1, 'arch'],
  [47.5, 1, 'planter'], [48.2, -1, 'seed'], [49.8, 0, 'seed'], [51.3, 0, 'planter'],
  [51.3, 1, 'arch'], [52.1, 1, 'seed'], [53.7, -1, 'seed'], [55.1, -1, 'planter'],
  [55.1, 0, 'arch'], [55.1, 1, 'planter'], [56, 0, 'seed'], [57, -1, 'seed'],
  [58, 1, 'seed']
];

type CourseEvents = { seeds: number; hit: CourseObject | null; finish: boolean };

export class RooftopRun {
  readonly objects: CourseObject[];
  private readonly events: CourseEvents = { seeds: 0, hit: null, finish: false };
  private next = 0;
  private paceTime = 0;
  time = 0;
  distance = 0;
  speed = 0;
  lane = 0;
  duck = 0;
  seeds = 0;
  bumps = 0;
  impact = 0;
  pickup = 0;
  jump = 0;
  magnet = 0;
  finished = false;
  private jumpTime = 0;

  constructor(theme: RunnerTheme = 'rooftop') {
    this.objects = route.map(([time, lane, kind], id) => ({
      id, lane, kind: theme !== 'rooftop' && kind === 'planter' ? 'hurdle' : kind,
      distance: distanceAt(time), state: 'ready'
    }));
  }

  requestJump() {
    if (!this.finished && this.jumpTime === 0) this.jumpTime = .78;
  }

  activateMagnet() { if (!this.finished) this.magnet = 2.5; }

  get progress() { return this.distance / COURSE_DISTANCE; }
  get distanceLeft() { return COURSE_DISTANCE - this.distance; }

  step(dt: number, lane: Lane, duck: boolean): CourseEvents {
    const events = this.events;
    events.seeds = 0;
    events.hit = null;
    events.finish = false;
    if (this.finished) return events;

    this.time += dt;
    this.jumpTime = Math.max(0, this.jumpTime - dt);
    this.jump = this.jumpTime > 0 ? Math.sin(Math.PI * (1 - this.jumpTime / .78)) : 0;
    this.magnet = Math.max(0, this.magnet - dt);
    this.lane += (lane - this.lane) * (1 - Math.exp(-14 * dt));
    this.duck += (Number(duck) - this.duck) * (1 - Math.exp(-19 * dt));
    this.impact = Math.max(0, this.impact - dt * 1.85);
    this.pickup = Math.max(0, this.pickup - dt * 2.5);
    this.speed = (START_SPEED + ACCELERATION * this.paceTime) * (1 - this.impact * 0.44);
    this.paceTime = Math.min(ROUND_SECONDS, this.paceTime + dt * (1 - this.impact * 0.44));
    this.distance = distanceAt(this.paceTime);

    while (this.next < this.objects.length && this.objects[this.next].distance <= this.distance) {
      const object = this.objects[this.next++];
      const overlaps = Math.abs(this.lane - object.lane) <= (object.kind === 'seed' ? (this.magnet > 0 ? 1.12 : .47) : .42);
      if (!overlaps || (object.kind === 'arch' && this.duck >= .56) || (object.kind === 'hurdle' && this.jump >= .58)) {
        object.state = 'passed';
      } else if (object.kind === 'seed') {
        object.state = 'collected';
        this.seeds++;
        events.seeds++;
        this.pickup = 1;
      } else {
        object.state = 'hit';
        this.bumps++;
        this.impact = 1;
        events.hit = object;
      }
    }
    if (this.paceTime >= ROUND_SECONDS) {
      this.speed = 0;
      this.finished = true;
      events.finish = true;
    }
    return events;
  }
}
