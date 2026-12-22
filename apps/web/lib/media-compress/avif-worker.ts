// Owns: AVIF encoding and the SSIM quality search off the main thread (Web Worker). Uses @jsquash/avif's single-thread libavif build; the multi-thread
// build needs cross-origin isolation (SharedArrayBuffer), which the kiosk does not send. Loaded only by avif-client.ts, only when a CMS upload happens.
// The worker holds the resized reference picture, the pixels to encode (the same ones, except for a logo) and the files of the first search, so the rescue stage reuses them instead of encoding again.
// Ported from NexTapCodex release/staging (0268f0a) workers/phase1-foundation/src/browser-media/automatic-compression-worker.ts (search, searchRescue,
// searchDegraded, decodePixels, encodeAt). Does not own: decoding/resizing the upload (image.ts) or the constants (constants.ts).
import avifModuleFactory from '@jsquash/avif/codec/enc/avif_enc.js';
import { defaultOptions } from '@jsquash/avif/meta.js';
import { AVIF_GRID, AVIF_LAST_RESORT_QUALITIES, AVIF_OPTIONS, AVIF_REFINE, AVIF_RESCUE_RANGE, LOGO_AVIF_QUALITIES, LOGO_AVIF_SUBSAMPLE, SSIM_FLOOR } from './constants';
import { qualityGrid, refineLowest, searchLastResort, searchQuality, searchRescueQuality, type QualityTrial } from './quality-search';
import { structuralSimilarity, transparentSimilarity, type Pixels } from './ssim';
import type { AvifFound, AvifProfile, AvifRunRequest, AvifWorkerRequest, AvifWorkerResponse } from './avif-protocol';

// The bundler emits the .wasm as a static asset and gives its URL; the emscripten loader would otherwise guess it from import.meta.url.
const wasmUrl = new URL('@jsquash/avif/codec/enc/avif_enc.wasm', import.meta.url).href;
type AvifModule = { encode(data: BufferSource, width: number, height: number, options: Record<string, unknown>): Uint8Array | null };
let modulePromise: Promise<AvifModule> | null = null;
const loadModule = () => (modulePromise ??= (avifModuleFactory as unknown as (options: Record<string, unknown>) => Promise<AvifModule>)({
  noInitialRun: true,
  locateFile: (path: string) => (path.endsWith('.wasm') ? wasmUrl : path),
}));

const post = (message: AvifWorkerResponse, transfer: Transferable[] = []) => (self as unknown as Worker).postMessage(message, transfer);

let profile: AvifProfile = 'photo';
let reference: { width: number; height: number; data: Uint8ClampedArray<ArrayBuffer> } | null = null;
/** What the encoder is given; every score is still against `reference`. */
let source: Uint8ClampedArray<ArrayBuffer> | null = null;
/** The files of the first search (search speed): the rescue stage reuses them. */
let known: QualityTrial<Uint8Array>[] = [];

async function encodeAt(quality: number, speed: number): Promise<Uint8Array> {
  const encoder = await loadModule();
  const { width, height } = reference!;
  const output = encoder.encode(source!, width, height, { ...defaultOptions, ...AVIF_OPTIONS, ...(profile === 'logo' ? { subsample: LOGO_AVIF_SUBSAMPLE } : {}), speed, quality });
  if (!output) throw new Error('AVIF encoder returned no data.');
  const copy = new Uint8Array(output.byteLength); copy.set(output);
  // Yield so a pending terminate() and the progress messages are handled between the (synchronous) encodes.
  await new Promise(resolve => setTimeout(resolve, 0));
  return copy;
}

/** What the browser's own decoder makes of the file: the picture a visitor sees, compared with the reference. */
async function decodePixels(bytes: Uint8Array): Promise<Pixels> {
  const bitmap = await createImageBitmap(new Blob([bytes as BlobPart], { type: 'image/avif' }));
  try {
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('Image processing is unavailable in this browser.');
    context.drawImage(bitmap, 0, 0);
    return context.getImageData(0, 0, bitmap.width, bitmap.height);
  } finally { bitmap.close(); }
}
const measure = async (bytes: Uint8Array) => (profile === 'logo' ? transparentSimilarity : structuralSimilarity)(reference!, await decodePixels(bytes));

function trialAt(id: number, speed: number, options: { skipOverCap?: number; tolerateDecodeFailure?: boolean; remember?: boolean }) {
  return async (quality: number): Promise<QualityTrial<Uint8Array>> => {
    const value = await encodeAt(quality, speed);
    let ssim: number;
    if (options.skipOverCap !== undefined && value.byteLength > options.skipOverCap) ssim = Number.NaN; // a file over the cap is never kept, so its SSIM is not measured
    else if (options.tolerateDecodeFailure) ssim = await measure(value).catch(() => 0);
    else ssim = await measure(value);
    const result = { quality, bytes: value.byteLength, ssim, value };
    if (options.remember) known.push(result);
    post({ type: 'trial', id, quality, bytes: result.bytes, ssim, speed });
    return result;
  };
}

const found = (result: QualityTrial<Uint8Array>, speed: number): AvifFound => {
  const bytes = result.value.buffer.slice(result.value.byteOffset, result.value.byteOffset + result.value.byteLength) as ArrayBuffer;
  return { bytes, quality: result.quality, ssim: result.ssim, speed, degraded: !(result.ssim >= SSIM_FLOOR) };
};

/** The smallest AVIF with SSIM >= the floor within the cap (NexTap `search`), then the untested levels below the winner. */
async function primary(request: AvifRunRequest, id: number) {
  const trial = trialAt(id, request.speed, { remember: true });
  if (profile === 'logo') {
    const logo = await searchLastResort(LOGO_AVIF_QUALITIES, request.cap, trial);
    return logo && logo.ssim >= SSIM_FLOOR ? found(logo, request.speed) : undefined;
  }
  const grid = qualityGrid(AVIF_GRID.min, AVIF_GRID.max, AVIF_GRID.step);
  let best = await searchQuality(grid, AVIF_GRID.start, request.cap, trial);
  if (best && AVIF_REFINE) {
    const failed = known.filter(result => result.quality < best!.quality && result.ssim < SSIM_FLOOR).map(result => result.quality);
    best = await refineLowest(best, failed.length ? Math.max(...failed) : best.quality - AVIF_GRID.step, request.cap, trial);
  }
  return best && found(best, request.speed);
}

/**
 * Only for a photo that cannot reach the floor within the normal cap (NexTap `searchRescue`): the smallest AVIF that reaches it up to the rescue cap or, when none
 * does, the best one that fits. Below the floor at the largest fitting level, that level is encoded once more at the slower rescue speed (more detail for about the same size).
 */
async function rescue(request: AvifRunRequest, id: number) {
  const trial = trialAt(id, request.speed, { skipOverCap: request.cap, remember: true });
  let best = await searchRescueQuality(known, request.cap, trial, AVIF_RESCUE_RANGE.min, AVIF_RESCUE_RANGE.max);
  if (!best) return undefined;
  let speed = request.speed;
  if (!(best.ssim >= SSIM_FLOOR)) {
    const slower = await trialAt(id, request.rescueSpeed, {})(best.quality).catch(() => undefined);
    if (slower && slower.bytes <= request.cap && slower.ssim > best.ssim) { best = slower; speed = request.rescueSpeed; }
  }
  return found(best, speed);
}

/** Last resort (NexTap `searchDegraded`): ignores the floor and steps quality down until a file fits, so the upload always has a picture. */
async function lastResort(request: AvifRunRequest, id: number) {
  const best = await searchLastResort(AVIF_LAST_RESORT_QUALITIES, request.cap, trialAt(id, request.speed, { tolerateDecodeFailure: true }));
  return best && found(best, request.speed);
}

self.onmessage = async (event: MessageEvent<AvifWorkerRequest>) => {
  const request = event.data;
  if (request?.type === 'init') {
    try {
      await loadModule();
      reference = { width: request.width, height: request.height, data: new Uint8ClampedArray(request.pixels) as Uint8ClampedArray<ArrayBuffer> };
      source = request.encodePixels ? new Uint8ClampedArray(request.encodePixels) as Uint8ClampedArray<ArrayBuffer> : reference.data;
      known = []; profile = request.profile ?? 'photo';
      post({ type: 'ready' });
    } catch (reason) { post({ type: 'error', id: 0, message: reason instanceof Error ? reason.message : String(reason) }); }
    return;
  }
  if (request?.type !== 'run') return;
  const { id } = request;
  try {
    if (!reference) throw new Error('AVIF worker has no picture.');
    const result = request.stage === 'primary' ? await primary(request, id) : request.stage === 'rescue' ? await rescue(request, id) : await lastResort(request, id);
    post({ type: 'result', id, found: result ?? null }, result ? [result.bytes] : []);
  } catch (reason) {
    post({ type: 'error', id, message: reason instanceof Error ? reason.message : String(reason) });
  }
};
