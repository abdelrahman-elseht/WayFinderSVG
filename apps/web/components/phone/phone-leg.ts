// Owns: which piece of the drawn floor route a phone frames for a step: from the step before to the step after, so the turn stands in the middle and stays large on a small screen.
// Pure. Tests: tests/unit/phone-leg.test.ts
import type { Point } from '@wayfinding/map-engine';
import type { RouteStep } from '../../lib/route-steps';
import { clipRouteAtProgress, pointAtProgress, routeArcLength } from '../routePlayback';

/** The part of a line between two shares (0 to 1) of its length. */
export function sliceRoute(points: readonly Point[], from: number, to: number): Point[] {
  const total = routeArcLength(points); const start = pointAtProgress(points, from);
  if (!start || total <= 0) return points.map(point => [point[0], point[1]]);
  const out: Point[] = [start]; let walked = 0;
  const upTo = clipRouteAtProgress(points, to);
  for (let index = 1; index < upTo.length; index += 1) { walked += Math.hypot(upTo[index][0] - upTo[index - 1][0], upTo[index][1] - upTo[index - 1][1]); if (walked > from * total) out.push(upTo[index]); }
  return out;
}
export function legPoints(points: readonly Point[], steps: readonly Pick<RouteStep, 'part' | 'frac'>[], index: number, part: number): Point[] {
  const before = steps[index - 1], after = steps[index + 1];
  const from = before?.part === part ? before.frac : 0;
  const to = after?.part === part ? after.frac : 1;
  return sliceRoute(points, from, Math.max(from, to));
}
