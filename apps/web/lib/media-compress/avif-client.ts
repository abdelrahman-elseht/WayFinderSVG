// Owns: starting the AVIF worker, one encode job at a time, and tearing it down afterwards (the WASM heap is freed with the worker).
// Rejects when Worker/WASM is unavailable or the encoder fails, so image.ts can fall back to WebP.
import type { AvifWorkerResponse } from './avif-protocol';

export type AvifJob = { width: number; height: number; pixels: ArrayBuffer; budget: number; minQuality: number; maxQuality: number; onProgress?: (fraction: number) => void };
export type AvifResult = { bytes: Uint8Array; quality: number; withinBudget: boolean; encodes: number };

export function encodeAvifInWorker(job: AvifJob): Promise<AvifResult> {
  return new Promise((resolve, reject) => {
    if (typeof Worker === 'undefined') { reject(new Error('Web Workers are not available.')); return; }
    let worker: Worker;
    try { worker = new Worker(new URL('./avif-worker.ts', import.meta.url)); }
    catch (reason) { reject(reason instanceof Error ? reason : new Error(String(reason))); return; }
    const finish = (settle: () => void) => { worker.terminate(); settle(); };
    worker.onmessage = (event: MessageEvent<AvifWorkerResponse>) => {
      const message = event.data;
      if (message.type === 'progress') job.onProgress?.(Math.min(1, message.done / message.total));
      else if (message.type === 'done') finish(() => resolve({ bytes: new Uint8Array(message.bytes), quality: message.quality, withinBudget: message.withinBudget, encodes: message.encodes }));
      else finish(() => reject(new Error(message.message)));
    };
    worker.onerror = event => finish(() => reject(new Error(event.message || 'AVIF worker failed to load.')));
    const { pixels, width, height, budget, minQuality, maxQuality } = job;
    worker.postMessage({ type: 'encode', id: 1, width, height, pixels, budget, minQuality, maxQuality }, [pixels]);
  });
}
