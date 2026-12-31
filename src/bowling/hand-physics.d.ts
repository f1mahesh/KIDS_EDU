import type { Shot } from './lane'

export type HandSample = { x: number; y: number; at: number }
export function swingVelocity(samples: HandSample[]): { x: number; up: number }
export class HandPhysics {
  reset(): void
  update(sample: HandSample, aim: number, open: boolean): { shot?: Shot; prediction: Shot; armed: boolean }
}
