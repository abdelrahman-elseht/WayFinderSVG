// Owns: browser image compression for the CMS "image" and "poster" uploads: decode (EXIF orientation applied), downscale to the
// longest-side cap, then AVIF in a worker with a quality search to the byte budget; WebP (canvas) when AVIF is not possible;
// the original when nothing is smaller. Lazy loaded by index.ts; never imported by the kiosk.
import { AVIF_QUALITY_MAX, AVIF_QUALITY_MIN, WEBP_QUALITY_MAX, WEBP_QUALITY_MIN, byteBudgetFor, maxSideFor, type MediaKind } from './constants';
import { encodeWithFallback, fitLongestSide, keepCompressed, searchQuality, type CompressionOutcome } from './plan';

type Surface = OffscreenCanvas | HTMLCanvasElement;
type Candidate = { blob: Blob; format: 'AVIF' | 'WebP'; extension: '.avif' | '.webp' };

const formatLabel = (type: string) => ({ 'image/jpeg': 'JPEG', 'image/png': 'PNG', 'image/webp': 'WebP', 'image/avif': 'AVIF' } as Record<string, string>)[type] || type;
export const COMPRESSIBLE_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];

function createSurface(width: number, height: number): Surface {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(width, height);
  const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height; return canvas;
}

function toBlob(surface: Surface, type: string, quality: number): Promise<Blob | null> {
  if ('convertToBlob' in surface) return surface.convertToBlob({ type, quality });
  return new Promise(resolve => surface.toBlob(resolve, type, quality));
}

const safeBaseName = (name: string) => name.replace(/\.[^.]*$/, '').replace(/[\\/\0-\x1f\x7f]/g, '_').slice(0, 120) || 'image';

async function encodeWebp(surface: Surface, budget: number, onFraction: (fraction: number) => void): Promise<Candidate | null> {
  const probe = await toBlob(surface, 'image/webp', .8);
  if (!probe || probe.type !== 'image/webp') return null; // the browser silently falls back to PNG when it cannot encode WebP
  const found = await searchQuality<Blob>(async quality => {
    const blob = await toBlob(surface, 'image/webp', quality / 100);
    if (!blob || blob.type !== 'image/webp') throw new Error('WebP encoding is not supported.');
    return { size: blob.size, data: blob };
  }, { budget, min: WEBP_QUALITY_MIN, max: WEBP_QUALITY_MAX, onStep: done => onFraction(Math.min(1, done / 6)) });
  return { blob: found.data, format: 'WebP', extension: '.webp' };
}

export async function compressImage(file: File, kind: Exclude<MediaKind, 'video'>, onProgress: (percent: number) => void = () => {}): Promise<CompressionOutcome> {
  const started = performance.now();
  const keep = (notes: string[], width?: number, height?: number): CompressionOutcome => ({ file, compressed: false, originalBytes: file.size, outputBytes: file.size, format: formatLabel(file.type), width, height, notes, durationMs: Math.round(performance.now() - started) });
  if (!COMPRESSIBLE_IMAGE_TYPES.includes(file.type)) return keep(['unsupported type for compression']);
  if (typeof createImageBitmap !== 'function') return keep(['this browser cannot decode images for compression']);
  onProgress(0);
  let bitmap: ImageBitmap;
  try { bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch { return keep(['the browser could not decode this image']); }
  const target = fitLongestSide(bitmap.width, bitmap.height, maxSideFor(kind));
  let surface: Surface; let context: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D | null;
  try {
    surface = createSurface(target.width, target.height);
    context = surface.getContext('2d') as OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D | null;
    if (!context) throw new Error('no 2d context');
    context.imageSmoothingEnabled = true; context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, 0, 0, target.width, target.height);
  } catch { bitmap.close(); return keep(['the browser could not resize this image']); }
  const sourceWidth = bitmap.width; const sourceHeight = bitmap.height;
  bitmap.close();
  onProgress(5);
  const budget = byteBudgetFor(kind);
  const attempts = [
    { name: 'AVIF', run: async (): Promise<Candidate | null> => {
      const pixels = context.getImageData(0, 0, target.width, target.height).data.buffer.slice(0) as ArrayBuffer;
      const { encodeAvifInWorker } = await import('./avif-client');
      const result = await encodeAvifInWorker({ width: target.width, height: target.height, pixels, budget, minQuality: AVIF_QUALITY_MIN, maxQuality: AVIF_QUALITY_MAX, onProgress: fraction => onProgress(5 + fraction * 90) });
      return { blob: new Blob([result.bytes as BlobPart], { type: 'image/avif' }), format: 'AVIF', extension: '.avif' };
    } },
    { name: 'WebP', run: () => encodeWebp(surface, budget, fraction => onProgress(5 + fraction * 90)) },
  ];
  const { result, used, failures } = await encodeWithFallback(attempts);
  const notes = failures.map(failure => `${failure.name} unavailable (${failure.reason})`);
  if (!result) return keep([...notes, 'no encoder available'], sourceWidth, sourceHeight);
  if (!keepCompressed(file.size, result.blob.size)) return keep([...notes, `${used} result (${result.blob.size} B) is not smaller`], sourceWidth, sourceHeight);
  onProgress(100);
  const type = result.blob.type;
  return {
    file: new File([result.blob], `${safeBaseName(file.name)}${result.extension}`, { type }),
    compressed: true, originalBytes: file.size, outputBytes: result.blob.size, format: result.format,
    width: target.width, height: target.height, notes, durationMs: Math.round(performance.now() - started),
  };
}
