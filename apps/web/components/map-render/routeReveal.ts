// Owns: allocation-free arc-length reveal of a VisualRoute (same maths as clipVisualRouteAtProgress in ../routePlayback.ts).
// Does not own: drawing the line (RouteLine.tsx) or playback timing (WayfindingApp.tsx).
import type { VisualRoute } from '../../../../packages/routing/src/visual-route';
import { clampProgress } from '../routePlayback';

export interface RouteReveal {
  /** Number of visible line segments, counted from the route start. */
  segments: number;
  /** True when the last visible segment ends at an interpolated tip rather than at its source vertex. */
  tipInterpolated: boolean;
  tipX: number;
  tipY: number;
}

export const createReveal = (): RouteReveal => ({ segments: 0, tipInterpolated: false, tipX: 0, tipY: 0 });

export function revealRoute(route: VisualRoute, progress: number, out: RouteReveal): RouteReveal {
  const points = route.points;
  out.segments = 0; out.tipInterpolated = false;
  if (!points.length) { out.tipX = 0; out.tipY = 0; return out; }
  if (points.length === 1 || route.sourceLength <= 0) { out.tipX = points[0][0]; out.tipY = points[0][1]; return out; }
  const normalized = clampProgress(progress);
  if (normalized === 1) {
    const last = points[points.length - 1];
    out.segments = points.length - 1; out.tipX = last[0]; out.tipY = last[1];
    return out;
  }
  const target = normalized * route.sourceLength;
  const distances = route.sourceDistances;
  let low = 1; let high = distances.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (distances[middle] <= target) low = middle + 1; else high = middle;
  }
  const segment = Math.min(low, points.length - 1);
  const from = distances[segment - 1]; const to = distances[segment];
  const a = points[segment - 1];
  if (target > from && to > from) {
    const t = (target - from) / (to - from); const b = points[segment];
    out.segments = segment; out.tipInterpolated = true;
    out.tipX = a[0] + (b[0] - a[0]) * t; out.tipY = a[1] + (b[1] - a[1]) * t;
  } else {
    out.segments = segment - 1; out.tipX = a[0]; out.tipY = a[1];
  }
  return out;
}

const visualKeys = new WeakMap<object, number>();
/** Tags a drawn visual with the index of the playback part whose reveal it takes (see effectiveReveal). Returns the visual. */
export function keyVisual<T extends object>(visual: T, key: number): T { visualKeys.set(visual, key); return visual; }
/** The live reveal ref: its number is the reveal of playback part `key` (set together, in the same tick). */
export type LiveReveal = { current: number; key?: number };
/**
 * The reveal to draw `visual` with. The live reveal changes the moment playback enters a part, but React hands the map the visual of that part a little later, so for a few
 * frames the map holds the previous part's visual: that one is finished (1), not restarted at the new part's reveal (a wrong tip, a camera yank). A visual of a part that has
 * not been reached yet is at 0.
 */
export function effectiveReveal(visual: object | undefined, live: LiveReveal): number {
  const key = visual ? visualKeys.get(visual) : undefined;
  if (key === undefined || live.key === undefined || key === live.key) return live.current;
  return live.key > key ? 1 : 0;
}
