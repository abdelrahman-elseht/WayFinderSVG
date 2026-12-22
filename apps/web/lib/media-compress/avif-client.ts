// Owns: starting the AVIF worker for one picture, running its search stages one at a time, and tearing it down afterwards (the WASM heap is freed with
// the worker). Rejects when Worker/WASM is unavailable or the encoder fails, so image.ts can fall back to WebP.
import type { AvifFound, AvifProfile, AvifStageName, AvifWorkerResponse } from './avif-protocol';

export type AvifTrial = { quality: number; bytes: number; ssim: number; speed: number };
export type AvifSession = {
  run(stage: AvifStageName, options: { cap: number; speed: number; rescueSpeed: number }): Promise<AvifFound | null>;
  close(): void;
};

/** Starts a worker holding `pixels` (RGBA, transferred) as the reference every search measures against, and encoding `encodePixels` instead when given; resolves when the encoder is loaded. */
export function openAvifSession(picture: { width: number; height: number; pixels: ArrayBuffer; encodePixels?: ArrayBuffer; profile?: AvifProfile }, onTrial: (trial: AvifTrial) => void = () => {}): Promise<AvifSession> {
  return new Promise((resolve, reject) => {
    if (typeof Worker === 'undefined') { reject(new Error('Web Workers are not available.')); return; }
    let worker: Worker;
    try { worker = new Worker(new URL('./avif-worker.ts', import.meta.url)); }
    catch (reason) { reject(reason instanceof Error ? reason : new Error(String(reason))); return; }
    let nextId = 1; let ready = false;
    const pending = new Map<number, { resolve: (found: AvifFound | null) => void; reject: (reason: Error) => void }>();
    const failAll = (error: Error) => { if (!ready) reject(error); for (const entry of pending.values()) entry.reject(error); pending.clear(); worker.terminate(); };
    worker.onmessage = (event: MessageEvent<AvifWorkerResponse>) => {
      const message = event.data;
      if (message.type === 'ready') { ready = true; resolve(session); }
      else if (message.type === 'trial') onTrial({ quality: message.quality, bytes: message.bytes, ssim: message.ssim, speed: message.speed });
      else if (message.type === 'result') { pending.get(message.id)?.resolve(message.found); pending.delete(message.id); }
      else if (message.id === 0 || !pending.has(message.id)) failAll(new Error(message.message));
      else { pending.get(message.id)!.reject(new Error(message.message)); pending.delete(message.id); }
    };
    worker.onerror = event => failAll(new Error(event.message || 'AVIF worker failed to load.'));
    const session: AvifSession = {
      run: (stage, options) => new Promise((done, fail) => { const id = nextId++; pending.set(id, { resolve: done, reject: fail }); worker.postMessage({ type: 'run', id, stage, ...options }); }),
      close: () => worker.terminate(),
    };
    const { pixels, encodePixels, width, height, profile } = picture;
    worker.postMessage({ type: 'init', width, height, pixels, encodePixels, profile }, encodePixels ? [pixels, encodePixels] : [pixels]);
  });
}
