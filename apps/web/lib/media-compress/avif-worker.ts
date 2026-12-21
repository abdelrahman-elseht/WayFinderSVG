// Owns: AVIF encoding off the main thread (Web Worker). Uses @jsquash/avif's single-thread libavif build with the Compression app
// settings; the multi-thread build needs cross-origin isolation (SharedArrayBuffer), which the kiosk does not send.
// Loaded only by avif-client.ts, only when a CMS upload happens. Does not own: decoding/resizing (image.ts) or the byte budget (constants.ts).
import avifModuleFactory from '@jsquash/avif/codec/enc/avif_enc.js';
import { defaultOptions } from '@jsquash/avif/meta.js';
import { AVIF_OPTIONS } from './constants';
import { maxSearchSteps, searchQuality } from './plan';
import type { AvifWorkerRequest, AvifWorkerResponse } from './avif-protocol';

// The bundler emits the .wasm as a static asset and gives its URL; the emscripten loader would otherwise guess it from import.meta.url.
const wasmUrl = new URL('@jsquash/avif/codec/enc/avif_enc.wasm', import.meta.url).href;
type AvifModule = { encode(data: BufferSource, width: number, height: number, options: Record<string, unknown>): Uint8Array | null };
let modulePromise: Promise<AvifModule> | null = null;
const loadModule = () => (modulePromise ??= (avifModuleFactory as unknown as (options: Record<string, unknown>) => Promise<AvifModule>)({
  noInitialRun: true,
  locateFile: (path: string) => (path.endsWith('.wasm') ? wasmUrl : path),
}));

const post = (message: AvifWorkerResponse, transfer: Transferable[] = []) => (self as unknown as Worker).postMessage(message, transfer);

self.onmessage = async (event: MessageEvent<AvifWorkerRequest>) => {
  const request = event.data;
  if (request?.type !== 'encode') return;
  const { id, width, height, budget, minQuality, maxQuality } = request;
  try {
    const encoder = await loadModule();
    const pixels = new Uint8Array(request.pixels);
    const total = maxSearchSteps(minQuality, maxQuality);
    const found = await searchQuality<Uint8Array>(async quality => {
      const output = encoder.encode(pixels, width, height, { ...defaultOptions, ...AVIF_OPTIONS, quality });
      if (!output) throw new Error('AVIF encoder returned no data.');
      const copy = new Uint8Array(output.byteLength); copy.set(output);
      // Yield so progress messages and a pending terminate() are handled between the (synchronous) encodes.
      await new Promise(resolve => setTimeout(resolve, 0));
      return { size: copy.byteLength, data: copy };
    }, { budget, min: minQuality, max: maxQuality, onStep: (done, quality, size) => post({ type: 'progress', id, done, total, quality, size }) });
    const bytes = found.data.buffer.slice(found.data.byteOffset, found.data.byteOffset + found.data.byteLength) as ArrayBuffer;
    post({ type: 'done', id, bytes, quality: found.quality, withinBudget: found.withinBudget, encodes: found.encodes }, [bytes]);
  } catch (reason) {
    post({ type: 'error', id, message: reason instanceof Error ? reason.message : String(reason) });
  }
};
