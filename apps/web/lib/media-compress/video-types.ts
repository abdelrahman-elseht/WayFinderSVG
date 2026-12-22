// Owns: what passes between the video compressor's page side (video.ts) and its worker (video-worker.ts, video-engine.ts).
export type VideoBoxName = 'full' | 'sign';
export type EncodedVideo = { buffer: ArrayBuffer; type: 'video/mp4' | 'video/webm'; /** e.g. av01.0.08M.08 */ codecs: string; label: string; score: { mean: number; p5: number } | null };
export type VideoResult =
  /** The file is stored as it is (nothing here can re-encode it). */
  | { kind: 'original'; notes: string[]; width?: number; height?: number }
  | { kind: 'encoded'; main: EncodedVideo; modern: EncodedVideo | null; width: number; height: number; notes: string[]; /** Why the quality is under the target, in words for the editor. */ reduced: string | null; kept: boolean };
export type VideoPhase = 'analysing' | 'encoding';
export type VideoWorkerMessage = { type: 'progress'; phase: VideoPhase; percent: number } | { type: 'done'; result: VideoResult } | { type: 'error'; message: string };
