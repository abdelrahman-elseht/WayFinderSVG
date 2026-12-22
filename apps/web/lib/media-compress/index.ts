// Owns: the single entry the CMS calls before uploading a media file. Dynamic imports keep the encoders (AVIF WASM worker, mediabunny)
// out of the CMS first load and out of the kiosk bundle entirely: they load only when an upload actually happens.
import { MAX_INPUT_BYTES, type MediaKind } from './constants';
import { formatBytes, type CompressionOutcome } from './plan';

export { compressingLine, uploadedLine, formatBytes, videoLine } from './plan';
export type { CompressionOutcome } from './plan';
export type { MediaKind } from './constants';

/** `options` are for videos: the size box, cancelling, and the phase and time left. */
export async function compressForUpload(file: File, kind: MediaKind, onProgress: (percent: number) => void = () => {}, options: Parameters<typeof import('./video').compressVideo>[2] = {}): Promise<CompressionOutcome> {
  if (file.size > MAX_INPUT_BYTES) throw new Error(`File is ${formatBytes(file.size)}; choose a file under ${formatBytes(MAX_INPUT_BYTES)}.`);
  if (kind === 'video') return (await import('./video')).compressVideo(file, onProgress, options);
  if (kind === 'logo') return (await import('./logo')).compressLogo(file, onProgress);
  return (await import('./image')).compressImage(file, kind, onProgress);
}
