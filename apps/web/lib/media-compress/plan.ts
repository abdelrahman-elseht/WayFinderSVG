// Owns: the pure decisions of CMS media compression (size math, the fallback ladder, encoder fallback, "keep the original", status text). The quality search is in quality-search.ts.
// No DOM, no WASM: everything here is unit tested with fake encoders (tests/unit/media-compress.test.ts).
import type { ImageSlot } from './constants';

export type Size = { width: number; height: number };

/**
 * Stored size of a picture for a slot: the smallest scale at which it still covers the slot box in both directions (the hero crops with
 * `object-fit: cover`), bounded by the slot's long-side cap (a tall portrait photo is shown as a landscape slice, so it does not need to cover the
 * box at full height), and never above 1 (no upscaling). The picture is never cropped.
 */
export function fitSlot(width: number, height: number, slot: ImageSlot): Size & { scaled: boolean } {
  if (!(width > 0) || !(height > 0)) throw new Error('Image has no pixels.');
  const scale = Math.min(1, Math.max(slot.width / width, slot.height / height), slot.longSide / Math.max(width, height));
  if (scale >= 1) return { width: Math.round(width), height: Math.round(height), scaled: false };
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)), scaled: true };
}

/**
 * Where a logo goes in its square file: scaled to fit inside `side` x `side` (whole logo, never cropped, never upscaled) and centred. The file is as large as
 * the logo's longer side, so a small logo gives a small square and nothing is stored that carries no detail.
 */
export function fitLogo(width: number, height: number, side: number): { side: number; x: number; y: number; width: number; height: number } {
  if (!(width > 0) || !(height > 0)) throw new Error('Image has no pixels.');
  const scale = Math.min(1, side / Math.max(width, height));
  const w = Math.max(1, Math.round(width * scale)); const h = Math.max(1, Math.round(height * scale)); const square = Math.max(w, h);
  return { side: square, x: Math.floor((square - w) / 2), y: Math.floor((square - h) / 2), width: w, height: h };
}

/**
 * Whether the re-encoded logo replaces the original. Fewer bytes is not enough to keep the original: a flat 4000 px logo can be a tiny file and still cost the kiosk
 * 64 MB once decoded. A re-encode is never over LOGO_SLOT.cap (logo.ts), so an original that is over it is always replaced.
 */
export const replacesLogo = (original: Size & { bytes: number }, encodedBytes: number, side: number) => Math.max(original.width, original.height) > side || keepCompressed(original.bytes, encodedBytes);

export type Stage = 'primary' | 'webp' | 'rescue' | 'last-resort' | 'webp-last-resort';
/** One finished encode: the file (`value`), its measured similarity and how it was chosen. `degraded` = below SSIM_FLOOR (rescue or last resort). */
export type Candidate<T> = { value: T; bytes: number; quality: number; ssim: number; format: 'AVIF' | 'WebP'; speed?: number; stage: Stage; degraded: boolean };
export type Stages<T> = Record<'primary' | 'webp' | 'rescue' | 'lastResort' | 'webpLastResort', () => Promise<Candidate<T> | undefined>>;

/**
 * The fallback ladder of the image compressor (NexTap automatic-compression-worker.ts order): AVIF that reaches the SSIM floor under the cap, else WebP
 * that does (same cap, same floor), else the best AVIF under the larger rescue cap, else the last-resort AVIF (any SSIM, descending quality), else (no AVIF
 * at all) the last-resort WebP. A stage that throws or finds nothing is recorded and the next one runs; the first candidate wins.
 */
export async function selectRendition<T>(stages: Stages<T>): Promise<{ candidate: Candidate<T> | null; failures: { stage: string; reason: string }[] }> {
  const failures: { stage: string; reason: string }[] = [];
  const order: [string, () => Promise<Candidate<T> | undefined>][] = [['primary', stages.primary], ['webp', stages.webp], ['rescue', stages.rescue], ['last-resort', stages.lastResort], ['webp-last-resort', stages.webpLastResort]];
  for (const [stage, run] of order) {
    try {
      const candidate = await run();
      if (candidate) return { candidate, failures };
      failures.push({ stage, reason: 'no file fits' });
    } catch (reason) { failures.push({ stage, reason: reason instanceof Error ? reason.message : String(reason) }); }
  }
  return { candidate: null, failures };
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
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`; // one decimal under 10 KB, so "4.9 KB" is not rounded up to the 5 KB logo limit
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
  /** Images only, when re-encoded: the chosen quality level, its SSIM against the resized original, the encoder speed, the stage that produced it, and whether it is below the SSIM floor. */
  quality?: number; ssim?: number; speed?: number; stage?: Stage; degraded?: boolean; encodes?: number;
  /** Videos, when re-encoded or remuxed (video.ts): `kept` = the picture data is the source's; `modern` = the second file in a newer codec. */
  video?: { kept: boolean; reduced: string | null; score: { mean: number; p5: number } | null; modern: { file: File; type: string; label: string; score: { mean: number; p5: number } | null } | null };
};

const clock = (seconds: number) => seconds >= 90 ? `${Math.round(seconds / 60)} min` : `${seconds} s`;
/** "Analysing… 24% (about 30 s left)" for a video. */
export const videoLine = (phase: 'analysing' | 'encoding', percent: number, secondsLeft: number | null) => {
  const left = secondsLeft === null ? '' : ` (about ${clock(secondsLeft)} left)`;
  return `${phase === 'analysing' ? 'Analysing' : 'Encoding'}… ${Math.round(percent)}%${left} / ${phase === 'analysing' ? 'جارٍ التحليل' : 'جارٍ الترميز'}… ${Math.round(percent)}٪`;
};
export const compressingLine = (percent: number) => `Compressing… ${Math.max(0, Math.min(100, Math.round(percent)))}% / جارٍ الضغط… ${Math.max(0, Math.min(100, Math.round(percent)))}٪`;

/** "Uploaded: 3.4 MB → 96 KB (AVIF, 1600×900)", or the original-upload variants with the reason. */
export function uploadedLine(outcome: CompressionOutcome) {
  const from = formatBytes(outcome.originalBytes); const to = formatBytes(outcome.outputBytes);
  const dims = outcome.width && outcome.height ? `, ${outcome.width}×${outcome.height}` : '';
  const video = outcome.video;
  if (video) {
    const second = video.modern ? ` + ${formatBytes(video.modern.file.size)} ${video.modern.label}` : '';
    const quality = video.kept ? 'picture unchanged' : video.score ? `quality SSIM ${video.score.mean.toFixed(3)}, worst ${video.score.p5.toFixed(3)}` : '';
    const notes = outcome.notes.length ? ` — ${outcome.notes.join('; ')}` : '';
    // Cut to fit the limit is said as such; a measured miss asks the editor to look.
    const reduced = video.reduced ? ` — ${video.reduced} / ${/^(QUALITY REDUCED|stored at)/.test(video.reduced) ? 'تم خفض الجودة' : 'راجع جودة الفيديو'}` : '';
    return `Uploaded: ${from} → ${to}${second} (${outcome.format}${dims}; ${quality})${notes}${reduced} / تم الرفع`;
  }
  if (outcome.compressed) return `Uploaded: ${from} → ${to} (${outcome.format}${dims}) / تم الرفع`;
  const why = outcome.notes.length ? ` — ${outcome.notes.join('; ')}` : '';
  return `Uploaded original: ${to} (${outcome.format}${dims}, not compressed${why}) / تم رفع الأصل دون ضغط`;
}
