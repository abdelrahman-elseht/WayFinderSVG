// Owns: browser compression of a shop logo (CMS upload kind "logo", docs/DECISIONS.md D090): decode, fit into the square slot on transparent pixels, then the
// sharpest file under the 5000 byte cap (LOGO_SLOT). Lossless WebP, which is exact, is kept when it fits; otherwise AVIF at full colour resolution, of the pixels
// with their edge noise removed (clean-edges.ts), at the highest level that fits, scored with its transparency against the uncleaned logo. No compressed logo is over
// the cap; the original is uploaded as it is only when it is smaller and itself under the cap, or when this browser cannot re-encode it. Lazy loaded by index.ts; never imported by the kiosk.
// Does not own: photos and posters (image.ts), the search itself (quality-search.ts, avif-worker.ts) or the size maths (plan.ts).
import { AVIF_RESCUE_SPEED, AVIF_SPEED, LOGO_SLOT, SSIM_FLOOR, WEBP_LAST_RESORT_QUALITIES, WEBP_QUALITIES } from './constants';
import { fitLogo, replacesLogo, selectRendition, type Candidate, type CompressionOutcome, type Stages } from './plan';
import { COMPRESSIBLE_IMAGE_TYPES, contextOf, createSurface, drawScaled, formatLabel, safeBaseName, toBlob } from './image';
import { transparentSimilarity } from './ssim';
import { cleanEdges } from './clean-edges';
import type { AvifSession } from './avif-client';

type Output = { bytes: ArrayBuffer | Blob; type: 'image/avif' | 'image/webp' };

export async function compressLogo(file: File, onProgress: (percent: number) => void = () => {}): Promise<CompressionOutcome> {
  const started = performance.now();
  const elapsed = () => Math.round(performance.now() - started);
  const keep = (notes: string[], width?: number, height?: number): CompressionOutcome => ({ file, compressed: false, originalBytes: file.size, outputBytes: file.size, format: formatLabel(file.type), width, height, notes: file.size > LOGO_SLOT.cap ? [...notes, `over the ${LOGO_SLOT.cap} byte logo limit`] : notes, durationMs: elapsed() });
  if (!COMPRESSIBLE_IMAGE_TYPES.includes(file.type)) return keep(['unsupported type for compression']);
  if (typeof createImageBitmap !== 'function') return keep(['this browser cannot decode images for compression']);
  onProgress(0);
  let bitmap: ImageBitmap;
  try { bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch { return keep(['the browser could not decode this image']); }
  const original = { width: bitmap.width, height: bitmap.height, bytes: file.size };
  const box = fitLogo(original.width, original.height, LOGO_SLOT.side);
  const surface = createSurface(box.side, box.side); const context = contextOf(surface);
  try { context.drawImage(drawScaled(bitmap, box.width, box.height), box.x, box.y); }
  finally { bitmap.close(); }
  const reference = context.getImageData(0, 0, box.side, box.side);
  onProgress(10);

  let encodes = 0;
  const onTrial = () => { encodes += 1; onProgress(10 + 85 * (encodes / (encodes + 4))); };
  /** One WebP from the browser's own encoder, measured by decoding it again. Quality 100 is lossless in Chromium; the measure catches a browser where it is not. */
  const webpTrial = async (quality: number) => {
    const blob = await toBlob(surface, 'image/webp', quality / 100);
    if (!blob || blob.type !== 'image/webp') throw new Error('WebP encoding is not supported.');
    onTrial();
    const decoded = await createImageBitmap(blob);
    try {
      const check = contextOf(createSurface(box.side, box.side)); check.drawImage(decoded, 0, 0);
      return { blob, ssim: transparentSimilarity(reference, check.getImageData(0, 0, box.side, box.side)) };
    } finally { decoded.close(); }
  };
  const webpCandidate = (trial: { blob: Blob; ssim: number }, quality: number, stage: Candidate<Output>['stage']): Candidate<Output> => ({
    value: { bytes: trial.blob, type: 'image/webp' }, bytes: trial.blob.size, quality, ssim: trial.ssim, format: 'WebP', stage, degraded: !(trial.ssim >= SSIM_FLOOR),
  });
  const lossless = async () => {
    const trial = await webpTrial(100);
    return trial.blob.size <= LOGO_SLOT.cap && trial.ssim >= SSIM_FLOOR ? webpCandidate(trial, 100, 'primary') : undefined;
  };
  let session: Promise<AvifSession> | null = null;
  const avif = async (stage: 'primary' | 'rescue' | 'lastResort', cap: number): Promise<Candidate<Output> | undefined> => {
    session ??= import('./avif-client').then(({ openAvifSession }) => openAvifSession({ width: box.side, height: box.side, pixels: reference.data.buffer.slice(0) as ArrayBuffer, encodePixels: cleanEdges(reference.data, box.side, box.side).buffer, profile: 'logo' }, onTrial));
    const found = await (await session).run(stage, { cap, speed: AVIF_SPEED, rescueSpeed: AVIF_RESCUE_SPEED });
    return found ? { value: { bytes: found.bytes, type: 'image/avif' }, bytes: found.bytes.byteLength, quality: found.quality, ssim: found.ssim, format: 'AVIF', speed: found.speed, stage: stage === 'lastResort' ? 'last-resort' : stage, degraded: found.degraded } : undefined;
  };
  const webp = async (qualities: readonly number[], cap: number, gated: boolean) => {
    for (const quality of qualities) {
      const trial = await webpTrial(quality);
      if (gated && trial.blob.size > cap) return undefined; // ascending: higher qualities only grow
      if (trial.blob.size <= cap && (!gated || trial.ssim >= SSIM_FLOOR)) return webpCandidate(trial, quality, gated ? 'webp' : 'webp-last-resort');
    }
    return undefined;
  };
  const stages: Stages<Output> = {
    primary: async () => await lossless().catch(() => undefined) ?? avif('primary', LOGO_SLOT.cap),
    webp: () => webp(WEBP_QUALITIES, LOGO_SLOT.cap, true),
    rescue: () => avif('rescue', LOGO_SLOT.rescueCap),
    lastResort: () => avif('lastResort', LOGO_SLOT.rescueCap),
    webpLastResort: () => webp(WEBP_LAST_RESORT_QUALITIES, LOGO_SLOT.rescueCap, false),
  };
  let outcome: Awaited<ReturnType<typeof selectRendition<Output>>>;
  try { outcome = await selectRendition(stages); }
  finally { void (session as Promise<AvifSession> | null)?.then(open => open.close(), () => {}); }
  const { candidate } = outcome;
  if (!candidate) return keep(['no encoder available'], original.width, original.height);
  if (!replacesLogo(original, candidate.bytes, LOGO_SLOT.side)) return keep([`${candidate.format} result (${candidate.bytes} B) is not smaller`], original.width, original.height);
  onProgress(100);
  const blob = candidate.value.bytes instanceof Blob ? candidate.value.bytes : new Blob([candidate.value.bytes], { type: candidate.value.type });
  return {
    file: new File([blob], `${safeBaseName(file.name)}${candidate.format === 'AVIF' ? '.avif' : '.webp'}`, { type: candidate.value.type }),
    compressed: true, originalBytes: file.size, outputBytes: blob.size, format: candidate.format, width: box.side, height: box.side,
    notes: candidate.degraded ? [`below the quality floor to fit ${Math.round(LOGO_SLOT.rescueCap / 1024)} KB`] : [], durationMs: elapsed(),
    quality: candidate.quality, ssim: candidate.ssim, speed: candidate.speed, stage: candidate.stage, degraded: candidate.degraded, encodes,
  };
}
