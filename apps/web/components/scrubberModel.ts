// Owns: pure maths of the route scrubber: pixel <-> progress (including right-to-left), part and floor-change marks on the track,
// the floor at a progress value, and keyboard steps. No React, no DOM.
// Does not own: drawing and pointer wiring (RouteScrubber.tsx), playback timing (WayfindingApp.tsx), plan building (routePlayback.ts).
// Direction: the bar runs the same way as the sidebar <progress> element, so in Arabic (dir=rtl) progress grows from right to left.
// Tests: tests/unit/scrubber-model.test.ts
import { clampProgress, playbackPlanDuration, playbackPlanPosition, type RoutePlaybackPart } from './routePlayback';

export const KEY_STEP = .02;
export const KEY_PAGE_STEP = .1;

/** Track fraction (0 = left edge) for a progress value. */
export const trackFraction = (progress: number, rtl: boolean) => rtl ? 1 - clampProgress(progress) : clampProgress(progress);

/** Progress for a pointer x position over a track box. */
export function progressFromPixel(x: number, left: number, width: number, rtl: boolean): number {
  if (!(width > 0)) return 0;
  const fraction = clampProgress((x - left) / width);
  return rtl ? 1 - fraction : fraction;
}

export interface FloorMark { /** Progress where the new floor starts. */ progress: number; floorId: string }

/** Progress at which each floor change starts (the transition part, or the escalator ride, which starts on the new floor), in route order. */
export function floorMarks(parts: readonly RoutePlaybackPart[]): FloorMark[] {
  const total = playbackPlanDuration(parts);
  if (!(total > 0)) return [];
  const marks: FloorMark[] = [];
  let elapsed = 0;
  for (const part of parts) {
    if (part.kind === 'transition' || part.kind === 'ride') marks.push({ progress: clampProgress(elapsed / total), floorId: part.floorId });
    elapsed += part.duration;
  }
  return marks;
}

export const floorAtProgress = (parts: readonly RoutePlaybackPart[], progress: number): string | null => playbackPlanPosition(parts, progress)?.part.floorId ?? null;

/** Index of the active part, or -1. */
export function partIndexAt(parts: readonly RoutePlaybackPart[], progress: number): number {
  const position = playbackPlanPosition(parts, progress);
  return position ? parts.indexOf(position.part) : -1;
}

/**
 * Next progress for a key, or null when the key is not a slider key. Left/Right follow the screen direction
 * (in RTL the right arrow moves the thumb toward the start); Up/Down always increase/decrease.
 */
export function stepForKey(progress: number, key: string, rtl: boolean): number | null {
  const now = clampProgress(progress);
  switch (key) {
    case 'ArrowRight': return clampProgress(now + (rtl ? -KEY_STEP : KEY_STEP));
    case 'ArrowLeft': return clampProgress(now + (rtl ? KEY_STEP : -KEY_STEP));
    case 'ArrowUp': return clampProgress(now + KEY_STEP);
    case 'ArrowDown': return clampProgress(now - KEY_STEP);
    case 'PageUp': return clampProgress(now + KEY_PAGE_STEP);
    case 'PageDown': return clampProgress(now - KEY_PAGE_STEP);
    case 'Home': return 0;
    case 'End': return 1;
    default: return null;
  }
}

export const percentOf = (progress: number) => Math.round(clampProgress(progress) * 100);
