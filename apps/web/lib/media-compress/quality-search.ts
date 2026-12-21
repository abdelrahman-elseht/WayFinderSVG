// Owns: the quality search of the image compressor: which quality levels to encode and which result to keep. Pure: the caller supplies one
// encode-and-measure trial per level (bytes, SSIM), so everything here is unit tested with fake tables (tests/unit/media-compress-search.test.ts).
// Ported from NexTapCodex release/staging (0268f0a) workers/phase1-foundation/src/browser-media/quality-search.ts (searchQuality, searchRescueQuality,
// estimateCapLevel); refineLowest is new (WayFinder): it bisects the levels between two grid steps.
import { SSIM_FLOOR } from './constants';

export type QualityTrial<T> = { quality: number; bytes: number; ssim: number; value: T };
export type Trial<T> = (quality: number) => Promise<QualityTrial<T>>;

/** The grid levels min, min+step, ... up to max. */
export const qualityGrid = (min: number, max: number, step: number) => Array.from({ length: Math.floor((max - min) / step) + 1 }, (_, index) => min + index * step);

/**
 * The smallest file that passes (SSIM >= floor and at most cap bytes) among the levels of the grid, the same file a sweep of every level keeps, while
 * encoding only the levels around the answer. Size grows with the quality level, so the smallest passing file is the lowest passing level. From the
 * start level the search walks down while SSIM holds (a level over the cap with good SSIM keeps it walking down: lower levels are smaller) and stops
 * after two levels in a row fail SSIM, so one dip does not end it early. When the start level fails SSIM it also tries the level below, then walks up
 * to the first level whose SSIM passes (higher levels are only larger).
 */
export async function searchQuality<T>(grid: readonly number[], start: number, cap: number, trial: Trial<T>): Promise<QualityTrial<T> | undefined> {
  const levels = [...grid].sort((a, b) => a - b);
  const index = levels.indexOf(start);
  if (index < 0) throw new Error('The start quality must be one of the grid levels.');
  const tried = new Map<number, QualityTrial<T>>();
  const at = async (position: number) => {
    const quality = levels[position]!;
    let result = tried.get(quality);
    if (!result) { result = await trial(quality); tried.set(quality, result); }
    return result;
  };
  const first = await at(index);
  let misses = 0;
  for (let position = index - 1; position >= 0 && misses < 2; position -= 1) {
    if (first.ssim < SSIM_FLOOR && position < index - 1) break;
    misses = (await at(position)).ssim >= SSIM_FLOOR ? 0 : misses + 1;
  }
  if (first.ssim < SSIM_FLOOR) {
    for (let position = index + 1; position < levels.length; position += 1) {
      if ((await at(position)).ssim >= SSIM_FLOOR) break;
    }
  }
  const order = [start, ...levels.filter(quality => quality !== start)];
  const passing = order.map(quality => tried.get(quality)).filter((result): result is QualityTrial<T> => Boolean(result && result.bytes <= cap && result.ssim >= SSIM_FLOOR));
  return passing.sort((a, b) => a.bytes - b.bytes)[0];
}

/**
 * Bisects the untested levels between `failedBelow` (the level below the winner known to fail, or -1) and the winner, and returns the smallest
 * passing file among the winner and what it finds. At most ceil(log2(gap)) encodes (2 for a step of 5).
 */
export async function refineLowest<T>(best: QualityTrial<T>, failedBelow: number, cap: number, trial: Trial<T>): Promise<QualityTrial<T>> {
  let low = Math.max(0, failedBelow + 1); let high = best.quality;
  let kept = best;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (mid === high) break;
    const result = await trial(mid);
    if (result.bytes <= cap && result.ssim >= SSIM_FLOOR) { if (result.bytes < kept.bytes) kept = result; high = mid; } else low = mid + 1;
  }
  return kept;
}

/**
 * The rescue-size search: the smallest file that reaches the floor within cap or, when no level does, the fitting file with the best SSIM. Same answer as
 * a binary search over every level from min to max (size and SSIM grow with the quality level) with fewer encodes: levels already encoded (`known`, from
 * the first search at the same encoder settings) are reused and narrow the range, and the first new level is the one the two known files nearest the cap
 * point to (sizes grow about 4 % per level). From there one step finds the cap boundary of a photo that cannot reach the floor; a photo that can goes on
 * with a bisection for its smallest passing level.
 */
export async function searchRescueQuality<T>(known: readonly QualityTrial<T>[], cap: number, trial: Trial<T>, min = 0, max = 90): Promise<QualityTrial<T> | undefined> {
  const tried = new Map<number, QualityTrial<T>>();
  for (const result of known) if (result.quality >= min && result.quality <= max) tried.set(result.quality, result);
  let low = min; let high = max;
  for (const result of tried.values()) {
    if (result.bytes > cap || result.ssim >= SSIM_FLOOR) high = Math.min(high, result.quality - 1);
    else low = Math.max(low, result.quality + 1);
  }
  const estimate = estimateCapLevel([...tried.values()], cap);
  let next = estimate ?? (low + high) >> 1;
  let afterEstimate = estimate !== undefined;
  while (low <= high) {
    const quality = Math.min(high, Math.max(low, next));
    let result = tried.get(quality);
    if (!result) { result = await trial(quality); tried.set(quality, result); }
    const over = result.bytes > cap;
    const fails = !over && !(result.ssim >= SSIM_FLOOR);
    if (fails) low = quality + 1; else high = quality - 1;
    next = afterEstimate && (fails || over) ? (fails ? low : high) : (low + high) >> 1;
    afterEstimate = false;
  }
  const fitting = [...tried.values()].filter(result => result.bytes <= cap);
  const passing = fitting.filter(result => result.ssim >= SSIM_FLOOR).sort((a, b) => a.bytes - b.bytes || a.quality - b.quality);
  return passing[0] ?? fitting.sort((a, b) => b.ssim - a.ssim || b.quality - a.quality)[0];
}

/** The level whose file the two known files nearest the cap (in log size) point to, or undefined without two distinct sizes. */
export function estimateCapLevel<T>(trials: readonly QualityTrial<T>[], cap: number): number | undefined {
  const byDistance = [...trials].sort((a, b) => Math.abs(Math.log(a.bytes / cap)) - Math.abs(Math.log(b.bytes / cap)));
  const nearest = byDistance[0];
  const other = byDistance.find(result => nearest && result.quality !== nearest.quality && result.bytes !== nearest.bytes);
  if (!nearest || !other) return undefined;
  const growth = Math.log(other.bytes / nearest.bytes) / (other.quality - nearest.quality);
  if (!(growth > 0)) return undefined;
  return Math.floor(nearest.quality + Math.log(cap / nearest.bytes) / growth);
}

/** Last resort: the first quality of `qualities` (highest first) whose file fits the cap, whatever its SSIM; undefined when none fits. */
export async function searchLastResort<T>(qualities: readonly number[], cap: number, trial: Trial<T>): Promise<QualityTrial<T> | undefined> {
  for (const quality of qualities) {
    const result = await trial(quality);
    if (result.bytes <= cap) return result;
  }
  return undefined;
}
