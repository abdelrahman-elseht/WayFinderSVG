// Owns: the pure decisions of video compression: the size box, whether the original picture data can be kept, where the samples are, the bitrate search,
// what a quality score is, and what fits the server's limit. No DOM, no codecs: tests/unit/video-plan.test.ts drives it with made-up tables.
// Does not own: decoding and encoding (video-engine.ts).
import { VIDEO_KEEP_BPP, VIDEO_MAX_FPS, VIDEO_REENCODE_SAVING, VIDEO_SEARCH_AIM, VIDEO_SEARCH_CLOSE, VIDEO_SEARCH_PRECISION, VIDEO_SEARCH_RANGE, VIDEO_SEARCH_SLOPE, VIDEO_SEARCH_STEPS, VIDEO_START_BPP, VIDEO_TARGET } from './constants';
import type { Size } from './plan';

export type VideoCodecName = 'avc' | 'av1' | 'vp9';
export type Score = { mean: number; p5: number };
const even = (value: number) => Math.max(2, Math.round(value / 2) * 2);

/** Inside the box (turned for a portrait video), shape kept, never upscaled, even sides. */
export function fitBox(width: number, height: number, box: { long: number; short: number }): Size {
  if (!(width > 0) || !(height > 0)) throw new Error('Video has no pixels.');
  const scale = Math.min(1, box.long / Math.max(width, height), box.short / Math.min(width, height));
  return { width: even(width * scale), height: even(height * scale) };
}
export const outputFrameRate = (sourceFps: number | null | undefined) => (sourceFps && sourceFps > 0 ? Math.min(sourceFps, VIDEO_MAX_FPS) : 30);

export type SourceFacts = { container: string; videoCodec: string | null; codecString: string | null; width: number; height: number; fps: number | null; audioCodec: string | null; bytes: number; /** Average of the picture data alone. */ videoBitrate: number | null };
/** H.264 profiles that are 8-bit 4:2:0 and play everywhere: baseline (66), main (77), extended (88), high (100). */
const PLAIN_PROFILES = new Set(['42', '4d', '58', '64']);
/** H.264 8-bit 4:2:0 with AAC or no sound, in MP4, inside the box, the frame rate and the size limit: its data can be stored as it is. */
export function playsEverywhere(source: SourceFacts, box: { long: number; short: number }, limit: number): boolean {
  return source.container === 'mp4' && source.videoCodec === 'avc' && PLAIN_PROFILES.has((source.codecString ?? '').slice(5, 7).toLowerCase())
    && Math.max(source.width, source.height) <= box.long && Math.min(source.width, source.height) <= box.short
    && (source.fps ?? 0) <= VIDEO_MAX_FPS + .5 && (source.audioCodec === null || source.audioCodec === 'aac') && source.bytes <= limit;
}
/** Plays everywhere and is already small: stored at once, without a search (the index moves to the front so playing starts at once). */
export function keepsOriginal(source: SourceFacts, box: { long: number; short: number }, limit: number): boolean {
  return playsEverywhere(source, box, limit) && !!source.videoBitrate && source.videoBitrate <= VIDEO_KEEP_BPP * source.width * source.height * (source.fps || 30);
}
/** Whether `bytes` of new H.264 are worth storing instead of the original's. */
export const worthReencoding = (bytes: number, originalBytes: number) => bytes <= originalBytes * (1 - VIDEO_REENCODE_SAVING);

/** The first frame of each sample, as frame indexes: at the given shares of the video, and the busiest stretch (most bytes in the source). */
export function sampleStarts(packetBytes: readonly number[], perSample: number, at: readonly number[], busiest: boolean): number[] {
  const last = Math.max(0, packetBytes.length - perSample);
  const starts = at.map(share => Math.min(last, Math.round(packetBytes.length * share)));
  if (busiest && last > 0) {
    let sum = 0; let best = 0; let bestSum = -1;
    packetBytes.forEach((size, index) => {
      sum += size; if (index >= perSample) sum -= packetBytes[index - perSample]!;
      if (index >= perSample - 1 && sum > bestSum) { bestSum = sum; best = index - perSample + 1; }
    });
    starts.push(best);
  }
  // Overlapping samples say the same thing twice.
  return starts.sort((a, b) => a - b).filter((start, index, all) => index === 0 || start - all[index - 1]! >= perSample / 2);
}
/** `count` of the `length` frames of a sample, spread over it, leaving out the `skip` frames the encoder warms up on (never more than a third). */
export function pickedFrames(length: number, count: number, skip = 0): number[] {
  const from = Math.min(skip, Math.floor(length / 3)); const rest = length - from;
  return rest <= count ? Array.from({ length: rest }, (_, i) => from + i) : Array.from({ length: count }, (_, i) => from + Math.floor((i + .5) * rest / count));
}

export function scoreOf(values: readonly number[]): Score {
  const sorted = [...values].sort((a, b) => a - b);
  return { mean: values.reduce((sum, value) => sum + value, 0) / values.length, p5: sorted[Math.floor((sorted.length - 1) * .05)]! };
}
export const reaches = (score: Score) => score.mean >= VIDEO_TARGET.mean && score.p5 >= VIDEO_TARGET.p5;
export const startBitrate = (codec: VideoCodecName, size: Size, fps: number) => Math.round(VIDEO_START_BPP[codec] * size.width * size.height * fps);

/** How far from the target a score is, as a share of the distortion allowed: the worse of mean and worst 5%. 1 or less passes. */
export const distortion = (score: Score) => Math.max(1e-3, (1 - score.mean) / (1 - VIDEO_TARGET.mean), (1 - score.p5) / (1 - VIDEO_TARGET.p5));

export type Found = { bitrate: number; score: Score; reached: boolean; encodes: number };
type Point = { bitrate: number; score: Score };
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
/** The bitrate to try next, from the points so far (`high` the lowest passing, `low` the highest failing under it). */
function nextBitrate(points: readonly Point[], low: Point | undefined, high: Point | undefined): number {
  const y = (point: Point) => Math.log(distortion(point.score)); const x = (point: Point) => Math.log(point.bitrate);
  const aim = Math.log(VIDEO_SEARCH_AIM);
  if (low && high) {
    const drop = y(low) - y(high);
    // Kept inside the bracket, so it always shrinks, also when noise bends the line.
    const share = drop > 0 ? (y(low) - aim) / drop : .5;
    return Math.exp(x(low) + (x(high) - x(low)) * clamp(share, .2, .8));
  }
  const last = points[points.length - 1]!; const before = points[points.length - 2];
  let slope = before && before.bitrate !== last.bitrate ? (y(last) - y(before)) / (x(last) - x(before)) : VIDEO_SEARCH_SLOPE;
  if (!(slope < -.15)) slope = VIDEO_SEARCH_SLOPE;
  const factor = Math.exp((aim - y(last)) / slope);
  // One side only: at least a real step towards the other side, never a wild one.
  return last.bitrate * (high ? clamp(factor, .4, .85) : clamp(factor, 1.25, 2.5));
}
/**
 * The lowest bitrate that reaches the target, each try read off the earlier ones (log distortion against log bitrate) inside the bracket of a failing
 * and a passing one. Between `start / down` and `ceiling` (never above `start * up`): a source that cannot reach the target there is `reached: false`.
 */
export async function searchBitrate(measure: (bitrate: number) => Promise<Score>, start: number, ceiling = Infinity): Promise<Found> {
  const max = Math.min(ceiling, start * VIDEO_SEARCH_RANGE.up); const min = Math.min(max, start / VIDEO_SEARCH_RANGE.down);
  const points: Point[] = []; let bitrate = clamp(start, min, max);
  for (;;) {
    points.push({ bitrate, score: await measure(Math.round(bitrate)) });
    const high = points.filter(point => reaches(point.score)).sort((a, b) => a.bitrate - b.bitrate)[0];
    const low = points.filter(point => !reaches(point.score) && (!high || point.bitrate < high.bitrate)).sort((a, b) => b.bitrate - a.bitrate)[0];
    const done = points.length >= VIDEO_SEARCH_STEPS
      || (high ? distortion(high.score) >= VIDEO_SEARCH_CLOSE || high.bitrate <= min || (!!low && high.bitrate / low.bitrate <= VIDEO_SEARCH_PRECISION) : low!.bitrate >= max);
    if (done) {
      const chosen = high ?? low!;
      return { bitrate: Math.round(chosen.bitrate), score: chosen.score, reached: !!high, encodes: points.length };
    }
    bitrate = clamp(nextBitrate(points, low, high), min, max);
  }
}

export const predictedBytes = (bitrate: number, audioBitrate: number, seconds: number) => Math.round((bitrate + audioBitrate) * seconds / 8);
/** The video bitrate that fills `bytes`. */
export const bitrateFitting = (bytes: number, audioBitrate: number, seconds: number) => Math.floor(bytes * 8 / Math.max(.1, seconds) - audioBitrate);
