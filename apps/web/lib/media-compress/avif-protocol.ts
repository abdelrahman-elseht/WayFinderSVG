// Owns: the message shapes between avif-client.ts (main thread) and avif-worker.ts. Types only.
export type AvifStageName = 'primary' | 'rescue' | 'lastResort';

/** Hands the worker the resized reference picture (RGBA, transferred) every later stage measures against. Answered with `ready` once the encoder is loaded. */
export type AvifInitRequest = { type: 'init'; width: number; height: number; pixels: ArrayBuffer };
/** Runs one stage of the search under `cap` bytes; `speed` is the search speed, `rescueSpeed` the speed of the rescue stage's single re-encode. */
export type AvifRunRequest = { type: 'run'; id: number; stage: AvifStageName; cap: number; speed: number; rescueSpeed: number };
export type AvifWorkerRequest = AvifInitRequest | AvifRunRequest;

export type AvifFound = { bytes: ArrayBuffer; quality: number; ssim: number; speed: number; degraded: boolean };
export type AvifWorkerResponse =
  | { type: 'ready' }
  | { type: 'trial'; id: number; quality: number; bytes: number; ssim: number; speed: number }
  | { type: 'result'; id: number; found: AvifFound | null }
  | { type: 'error'; id: number; message: string };
