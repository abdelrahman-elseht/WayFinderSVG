// Owns: the message shapes between avif-client.ts (main thread) and avif-worker.ts. Types only.
export type AvifEncodeRequest = {
  type: 'encode';
  id: number;
  width: number;
  height: number;
  /** RGBA pixels, transferred to the worker. */
  pixels: ArrayBuffer;
  budget: number;
  minQuality: number;
  maxQuality: number;
};
export type AvifWorkerRequest = AvifEncodeRequest;
export type AvifWorkerResponse =
  | { type: 'progress'; id: number; done: number; total: number; quality: number; size: number }
  | { type: 'done'; id: number; bytes: ArrayBuffer; quality: number; withinBudget: boolean; encodes: number }
  | { type: 'error'; id: number; message: string };
