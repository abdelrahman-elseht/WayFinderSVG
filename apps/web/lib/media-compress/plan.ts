// Owns: the pure decisions of CMS media compression (size math, quality search, encoder fallback, "keep the original", status text).
// No DOM, no WASM: everything here is unit tested with fake encoders (tests/unit/media-compress.test.ts).
import { VIDEO_MAX_FPS, VIDEO_MAX_LONG_SIDE, VIDEO_MAX_SHORT_SIDE } from './constants';

export type Size = { width: number; height: number };

/** Scales (width, height) so the longest side is at most maxSide, keeping aspect ratio. Never upscales; sides stay >= 1. */
export function fitLongestSide(width: number, height: number, maxSide: number): Size & { scaled: boolean } {
  if (!(width > 0) || !(height > 0)) throw new Error('Image has no pixels.');
  const longest = Math.max(width, height);
  if (longest <= maxSide) return { width: Math.round(width), height: Math.round(height), scaled: false };
  const scale = maxSide / longest;
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)), scaled: true };
}

const even = (value: number) => Math.max(2, Math.round(value / 2) * 2);

/** Video output size: inside 1280x720 (or 720x1280 portrait), aspect kept, never upscaled, even sides (H.264 needs them). */
export function fitVideoSize(width: number, height: number): Size & { scaled: boolean } {
  if (!(width > 0) || !(height > 0)) throw new Error('Video has no pixels.');
  const long = Math.max(width, height); const short = Math.min(width, height);
  const scale = Math.min(1, VIDEO_MAX_LONG_SIDE / long, VIDEO_MAX_SHORT_SIDE / short);
  if (scale === 1) return { width: even(width), height: even(height), scaled: false };
  return { width: even(width * scale), height: even(height * scale), scaled: true };
}

/** Output frame rate: the source rate capped at 30; an unknown rate means 30. */
export const outputFrameRate = (sourceFps: number | null | undefined) => (sourceFps && sourceFps > 0 ? Math.min(sourceFps, VIDEO_MAX_FPS) : VIDEO_MAX_FPS);

export type Encoded<T> = { quality: number; size: number; data: T };
export type QualitySearchResult<T> = Encoded<T> & { withinBudget: boolean; encodes: number };

/** Number of encodes a search over [min, max] makes at most (binary search plus the fallback re-encode at the floor). */
export const maxSearchSteps = (min: number, max: number) => Math.max(1, Math.ceil(Math.log2(Math.max(1, max - min + 1)))) + 1;

/**
 * Finds the highest integer quality in [min, max] whose encoded size is within `budget`. If even `min` is over budget the result for
 * `min` is returned with withinBudget false (a quality floor beats an unbounded size). Each quality is encoded at most once.
 */
export async function searchQuality<T>(encode: (quality: number) => Promise<{ size: number; data: T }>, options: { budget: number; min: number; max: number; onStep?: (done: number, quality: number, size: number) => void }): Promise<QualitySearchResult<T>> {
  const { budget, min, max, onStep } = options;
  if (!(min <= max)) throw new Error('Invalid quality range.');
  const cache = new Map<number, Encoded<T>>();
  let encodes = 0;
  const run = async (quality: number) => {
    const known = cache.get(quality);
    if (known) return known;
    const result = await encode(quality);
    const entry = { quality, size: result.size, data: result.data };
    cache.set(quality, entry);
    encodes++; onStep?.(encodes, quality, result.size);
    return entry;
  };
  let low = min; let high = max; let best: Encoded<T> | null = null;
  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    const entry = await run(mid);
    if (entry.size <= budget) { best = entry; low = mid + 1; } else high = mid - 1;
  }
  if (best) return { ...best, withinBudget: true, encodes };
  const floor = await run(min);
  return { ...floor, withinBudget: false, encodes };
}

/** The compressed result replaces the original only when it is strictly smaller. */
export const keepCompressed = (originalBytes: number, compressedBytes: number | null | undefined) => typeof compressedBytes === 'number' && compressedBytes > 0 && compressedBytes < originalBytes;

export type EncoderAttempt<T> = { name: string; run: () => Promise<T | null> };

/** Tries encoders in order; the first that returns a result wins. Failures (throw or null) are recorded and the next one is tried. */
export async function encodeWithFallback<T>(attempts: EncoderAttempt<T>[]): Promise<{ result: T | null; used: string | null; failures: { name: string; reason: string }[] }> {
  const failures: { name: string; reason: string }[] = [];
  for (const attempt of attempts) {
    try {
      const result = await attempt.run();
      if (result) return { result, used: attempt.name, failures };
      failures.push({ name: attempt.name, reason: 'unavailable' });
    } catch (reason) { failures.push({ name: attempt.name, reason: reason instanceof Error ? reason.message : String(reason) }); }
  }
  return { result: null, used: null, failures };
}

export function formatBytes(bytes: number) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

export type CompressionOutcome = {
  file: File;
  /** True when `file` is the re-encoded result; false when the original is uploaded. */
  compressed: boolean;
  originalBytes: number;
  outputBytes: number;
  /** 'AVIF' | 'WebP' | 'MP4' | 'WebM' for a re-encode, or the original's format label. */
  format: string;
  width?: number;
  height?: number;
  /** Why the original is uploaded, or what was dropped (e.g. audio). English text for logs; the UI line is built by statusLine. */
  notes: string[];
  durationMs: number;
};

export const compressingLine = (percent: number) => `Compressing… ${Math.max(0, Math.min(100, Math.round(percent)))}% / جارٍ الضغط… ${Math.max(0, Math.min(100, Math.round(percent)))}٪`;

/** "Uploaded: 3.4 MB → 96 KB (AVIF, 1600×900)", or the original-upload variants with the reason. */
export function uploadedLine(outcome: CompressionOutcome) {
  const from = formatBytes(outcome.originalBytes); const to = formatBytes(outcome.outputBytes);
  const dims = outcome.width && outcome.height ? `, ${outcome.width}×${outcome.height}` : '';
  if (outcome.compressed) return `Uploaded: ${from} → ${to} (${outcome.format}${dims}) / تم الرفع`;
  const why = outcome.notes.length ? ` — ${outcome.notes.join('; ')}` : '';
  return `Uploaded original: ${to} (${outcome.format}${dims}, not compressed${why}) / تم رفع الأصل دون ضغط`;
}
