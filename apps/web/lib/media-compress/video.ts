// Owns: the page side of a video upload: starting the compressor worker (video-worker.ts, video-engine.ts), its progress and estimated time, cancelling,
// and turning its answer into the files to upload. The original is uploaded (reason in `notes`) when nothing here can re-encode it and it is small
// enough for the server; a video that is not is refused with the reason.
import { VIDEO_MAX_BYTES } from './constants';
import { formatBytes, type CompressionOutcome } from './plan';
import type { VideoBoxName, VideoPhase, VideoResult, VideoWorkerMessage } from './video-types';

const safeBaseName = (name: string) => name.replace(/\.[^.]*$/, '').replace(/[\\/\0-\x1f\x7f]/g, '_').slice(0, 120) || 'video';
const label = (type: string) => (type === 'video/mp4' ? 'MP4' : type === 'video/webm' ? 'WebM' : type);
export type VideoProgress = { phase: VideoPhase; percent: number; secondsLeft: number | null };

const inWorker = (file: File, box: VideoBoxName, onProgress: (progress: VideoProgress) => void, signal?: AbortSignal) => new Promise<VideoResult>((resolve, reject) => {
  if (signal?.aborted) { reject(new DOMException('Cancelled', 'AbortError')); return; }
  if (typeof Worker === 'undefined') { resolve({ kind: 'original', notes: ['this browser has no Web Workers'] }); return; }
  let worker: Worker;
  try { worker = new Worker(new URL('./video-worker.ts', import.meta.url)); }
  catch (reason) { resolve({ kind: 'original', notes: [`the video compressor did not start (${reason instanceof Error ? reason.message : String(reason)})`] }); return; }
  const started = performance.now();
  const end = () => { worker.terminate(); signal?.removeEventListener('abort', cancel); };
  const cancel = () => { end(); reject(new DOMException('Cancelled', 'AbortError')); };
  signal?.addEventListener('abort', cancel);
  worker.onmessage = (event: MessageEvent<VideoWorkerMessage>) => {
    const message = event.data;
    if (message.type === 'progress') {
      const elapsed = (performance.now() - started) / 1000;
      onProgress({ phase: message.phase, percent: message.percent, secondsLeft: message.percent >= 5 && elapsed > 3 ? Math.round(elapsed * (100 - message.percent) / message.percent) : null });
      return;
    }
    end();
    if (message.type === 'done') resolve(message.result); else reject(new Error(message.message));
  };
  worker.onerror = event => { end(); resolve({ kind: 'original', notes: [`the video compressor failed (${event.message || 'it did not load'})`] }); };
  worker.postMessage({ file, box });
});

export async function compressVideo(file: File, onProgress: (percent: number) => void = () => {}, options: { box?: VideoBoxName; signal?: AbortSignal; onVideo?: (progress: VideoProgress) => void } = {}): Promise<CompressionOutcome> {
  const started = performance.now();
  const keep = (notes: string[], width?: number, height?: number): CompressionOutcome => {
    if (file.size > VIDEO_MAX_BYTES) throw new Error(`This video is ${formatBytes(file.size)}, over the ${formatBytes(VIDEO_MAX_BYTES)} limit, and it could not be compressed: ${notes.join('; ')}.`);
    return { file, compressed: false, originalBytes: file.size, outputBytes: file.size, format: label(file.type), width, height, notes, durationMs: Math.round(performance.now() - started) };
  };
  let result: VideoResult;
  try { result = await inWorker(file, options.box ?? 'full', progress => { onProgress(progress.percent); options.onVideo?.(progress); }, options.signal); }
  catch (reason) {
    if (reason instanceof DOMException && reason.name === 'AbortError') throw reason;
    return keep([`re-encode failed (${reason instanceof Error ? reason.message : String(reason)})`]);
  }
  if (result.kind === 'original') return keep(result.notes, result.width, result.height);
  const asFile = (video: typeof result.main) => new File([video.buffer], `${safeBaseName(file.name)}${video.type === 'video/mp4' ? '.mp4' : '.webm'}`, { type: video.type });
  const main = asFile(result.main); const modern = result.modern;
  const codecs = [result.main.label, modern?.label].filter(Boolean).join(' + ');
  return {
    file: main, compressed: true, originalBytes: file.size, outputBytes: main.size, format: `${label(main.type)} ${codecs}`, width: result.width, height: result.height,
    notes: result.notes, durationMs: Math.round(performance.now() - started),
    video: { kept: result.kept, reduced: result.reduced, score: result.kept ? null : result.main.score, modern: modern ? { file: asFile(modern), type: `${modern.type}; codecs="${modern.codecs}"`, label: modern.label, score: modern.score } : null },
  };
}
