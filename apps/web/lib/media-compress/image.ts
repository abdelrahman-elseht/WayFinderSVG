// Owns: browser image compression for the CMS "image" and "poster" uploads: decode (EXIF orientation applied), scale to the slot's size (never up, never
// cropped), then the SSIM-gated search: the smallest AVIF (worker) that reaches SSIM_FLOOR under the slot's cap, WebP with the same gate, a larger rescue cap
// only when the floor cannot be met, a last resort that always fits; the original when nothing is smaller. Lazy loaded by index.ts; never imported by the kiosk.
// Ported from NexTapCodex release/staging (0268f0a) workers/phase1-foundation/src/browser-media/automatic-compression-worker.ts (searchWebp, cropAndResize
// without the crop, keepOriginal as keepCompressed); the AVIF stages run in avif-worker.ts.
import { SSIM_FLOOR, AVIF_RESCUE_SPEED, AVIF_SPEED, WEBP_LAST_RESORT_QUALITIES, WEBP_QUALITIES, slotFor, type ImageSlot, type MediaKind } from './constants';
import { fitSlot, keepCompressed, selectRendition, type Candidate, type CompressionOutcome, type Stages } from './plan';
import { structuralSimilarity, type Pixels } from './ssim';
import type { AvifSession } from './avif-client';

type Surface = OffscreenCanvas | HTMLCanvasElement;
type Context2d = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;
type Output = { bytes: ArrayBuffer | Blob; type: 'image/avif' | 'image/webp' };

export const formatLabel = (type: string) => ({ 'image/jpeg': 'JPEG', 'image/png': 'PNG', 'image/webp': 'WebP', 'image/avif': 'AVIF' } as Record<string, string>)[type] || type;
export const COMPRESSIBLE_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];

export function createSurface(width: number, height: number): Surface {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(width, height);
  const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height; return canvas;
}
export const contextOf = (surface: Surface): Context2d => {
  const context = surface.getContext('2d', { willReadFrequently: true }) as Context2d | null;
  if (!context) throw new Error('no 2d context');
  context.imageSmoothingEnabled = true; context.imageSmoothingQuality = 'high';
  return context;
};
export function toBlob(surface: Surface, type: string, quality: number): Promise<Blob | null> {
  if ('convertToBlob' in surface) return surface.convertToBlob({ type, quality });
  return new Promise(resolve => surface.toBlob(resolve, type, quality));
}

/** Draws the bitmap at width x height in halving steps (a single big step samples too few pixels in browsers whose "high" smoothing is plain bilinear). */
export function drawScaled(bitmap: ImageBitmap, width: number, height: number): Surface {
  let source: CanvasImageSource = bitmap; let sw = bitmap.width; let sh = bitmap.height;
  while (sw > width * 2 || sh > height * 2) {
    const nw = Math.max(width, Math.ceil(sw / 2)); const nh = Math.max(height, Math.ceil(sh / 2));
    const step = createSurface(nw, nh); contextOf(step).drawImage(source, 0, 0, nw, nh);
    source = step; sw = nw; sh = nh;
  }
  const surface = createSurface(width, height);
  contextOf(surface).drawImage(source, 0, 0, width, height);
  return surface;
}

export const safeBaseName = (name: string) => name.replace(/\.[^.]*$/, '').replace(/[\\/\0-\x1f\x7f]/g, '_').slice(0, 120) || 'image';

/** The WebP stage: the browser's canvas encoder, measured against the reference by decoding the file again. Null when the browser silently falls back to PNG. */
async function webpTrial(surface: Surface, reference: Pixels, quality: number, measureSsim: boolean): Promise<{ blob: Blob; ssim: number } | null> {
  const blob = await toBlob(surface, 'image/webp', quality / 100);
  if (!blob || blob.type !== 'image/webp') return null;
  if (!measureSsim) return { blob, ssim: Number.NaN };
  const bitmap = await createImageBitmap(blob);
  try {
    const check = createSurface(bitmap.width, bitmap.height); const context = contextOf(check); context.drawImage(bitmap, 0, 0);
    return { blob, ssim: structuralSimilarity(reference, context.getImageData(0, 0, bitmap.width, bitmap.height)) };
  } finally { bitmap.close(); }
}

export type ImageOverrides = { slot?: ImageSlot; speed?: number };

export async function compressImage(file: File, kind: Exclude<MediaKind, 'video' | 'logo'>, onProgress: (percent: number) => void = () => {}, overrides: ImageOverrides = {}): Promise<CompressionOutcome> {
  const started = performance.now();
  const keep = (notes: string[], width?: number, height?: number): CompressionOutcome => ({ file, compressed: false, originalBytes: file.size, outputBytes: file.size, format: formatLabel(file.type), width, height, notes, durationMs: Math.round(performance.now() - started) });
  if (!COMPRESSIBLE_IMAGE_TYPES.includes(file.type)) return keep(['unsupported type for compression']);
  if (typeof createImageBitmap !== 'function') return keep(['this browser cannot decode images for compression']);
  onProgress(0);
  let bitmap: ImageBitmap;
  try { bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch { return keep(['the browser could not decode this image']); }
  const slot = overrides.slot ?? slotFor(kind); const speed = overrides.speed ?? AVIF_SPEED;
  const sourceWidth = bitmap.width; const sourceHeight = bitmap.height;
  const target = fitSlot(sourceWidth, sourceHeight, slot);
  let surface: Surface; let reference: ImageData;
  try {
    surface = drawScaled(bitmap, target.width, target.height);
    reference = contextOf(surface).getImageData(0, 0, target.width, target.height);
  } catch { bitmap.close(); return keep(['the browser could not resize this image']); }
  bitmap.close();
  onProgress(5);

  let encodes = 0;
  const onTrial = () => { encodes += 1; onProgress(5 + 90 * (encodes / (encodes + 4))); };
  let session: Promise<AvifSession> | null = null;
  const avif = (stage: 'primary' | 'rescue' | 'lastResort', cap: number): Promise<Candidate<Output> | undefined> => {
    session ??= import('./avif-client').then(({ openAvifSession }) => openAvifSession({ width: target.width, height: target.height, pixels: reference.data.buffer.slice(0) as ArrayBuffer }, onTrial));
    return session.then(async open => {
      const found = await open.run(stage, { cap, speed, rescueSpeed: AVIF_RESCUE_SPEED });
      if (!found) return undefined;
      const name = stage === 'lastResort' ? 'last-resort' : stage;
      return { value: { bytes: found.bytes, type: 'image/avif' }, bytes: found.bytes.byteLength, quality: found.quality, ssim: found.ssim, format: 'AVIF', speed: found.speed, stage: name, degraded: found.degraded } as Candidate<Output>;
    });
  };
  const webp = async (cap: number, gated: boolean): Promise<Candidate<Output> | undefined> => {
    if (!gated) { // no AVIF at all: the highest quality that fits the rescue cap
      for (const quality of WEBP_LAST_RESORT_QUALITIES) {
        const trial = await webpTrial(surface, reference, quality, false);
        if (!trial) throw new Error('WebP encoding is not supported.');
        encodes += 1; onProgress(5 + 90 * (encodes / (encodes + 4)));
        if (trial.blob.size <= cap) return { value: { bytes: trial.blob, type: 'image/webp' }, bytes: trial.blob.size, quality, ssim: Number.NaN, format: 'WebP', stage: 'webp-last-resort', degraded: true };
      }
      return undefined;
    }
    for (const quality of WEBP_QUALITIES) { // ascending: the first file that reaches the floor is the smallest
      const trial = await webpTrial(surface, reference, quality, true);
      if (!trial) throw new Error('WebP encoding is not supported.');
      encodes += 1; onProgress(5 + 90 * (encodes / (encodes + 4)));
      if (trial.blob.size > cap) return undefined; // higher qualities only grow
      if (trial.ssim >= SSIM_FLOOR) return { value: { bytes: trial.blob, type: 'image/webp' }, bytes: trial.blob.size, quality, ssim: trial.ssim, format: 'WebP', stage: 'webp', degraded: false };
    }
    return undefined;
  };
  const stages: Stages<Output> = {
    primary: () => avif('primary', slot.cap),
    webp: () => webp(slot.cap, true),
    rescue: () => avif('rescue', slot.rescueCap),
    lastResort: () => avif('lastResort', slot.rescueCap),
    webpLastResort: () => webp(slot.rescueCap, false),
  };
  let outcome: Awaited<ReturnType<typeof selectRendition<Output>>>;
  try { outcome = await selectRendition(stages); }
  finally { void (session as Promise<AvifSession> | null)?.then(open => open.close(), () => {}); }
  const notes = [...new Set(outcome.failures.filter(failure => failure.reason !== 'no file fits').map(failure => `${failure.stage} unavailable (${failure.reason})`))];
  const candidate = outcome.candidate;
  if (!candidate) return keep([...notes, 'no encoder available'], sourceWidth, sourceHeight);
  if (!keepCompressed(file.size, candidate.bytes)) return keep([...notes, `${candidate.format} result (${candidate.bytes} B) is not smaller`], sourceWidth, sourceHeight);
  if (candidate.degraded) notes.push(`below the quality floor (SSIM ${Number.isFinite(candidate.ssim) ? candidate.ssim.toFixed(3) : 'unmeasured'} < ${SSIM_FLOOR}) to fit ${Math.round(slot.rescueCap / 1024)} KB`);
  onProgress(100);
  const blob = candidate.value.bytes instanceof Blob ? candidate.value.bytes : new Blob([candidate.value.bytes], { type: candidate.value.type });
  return {
    file: new File([blob], `${safeBaseName(file.name)}${candidate.format === 'AVIF' ? '.avif' : '.webp'}`, { type: candidate.value.type }),
    compressed: true, originalBytes: file.size, outputBytes: blob.size, format: candidate.format,
    width: target.width, height: target.height, notes, durationMs: Math.round(performance.now() - started),
    quality: candidate.quality, ssim: candidate.ssim, speed: candidate.speed, stage: candidate.stage, degraded: candidate.degraded, encodes,
  };
}
