export type TracePoint = { x: number; y: number };

export const traceDistance = (a: TracePoint, b: TracePoint) => Math.hypot(a.x - b.x, a.y - b.y);

const sampleSpacing = 4;
const laneRadius = 22;
const lookAhead = 6;

export function advanceTrace(points: readonly TracePoint[], reached: number, from: TracePoint, to: TracePoint) {
  const steps = Math.ceil(traceDistance(from, to) / sampleSpacing);
  const end = points.length - 1;
  for (let step = 1; step <= steps && reached < end; step++) {
    const fraction = step / steps;
    const point = { x: from.x + (to.x - from.x) * fraction, y: from.y + (to.y - from.y) * fraction };
    let bestDistance = traceDistance(point, points[reached]);
    let bestIndex = reached;

    for (let index = reached + 1; index <= Math.min(end, reached + lookAhead); index++) {
      const distance = traceDistance(point, points[index]);
      if (distance >= bestDistance) continue;
      bestDistance = distance;
      bestIndex = index;
    }

    if (bestDistance <= laneRadius) {
      reached = bestIndex;
      // A finger can cover the final dot, so accept a close finish after tracing the lane.
      if (end - reached <= 3 && traceDistance(point, points[end]) <= 16) return end;
    }
  }
  return reached;
}
