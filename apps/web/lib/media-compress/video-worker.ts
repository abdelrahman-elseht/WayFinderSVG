// Owns: running the video compressor off the page's thread, so the CMS stays usable and cancelling is stopping the worker.
import { compressVideoFile } from './video-engine';
import type { VideoBoxName, VideoWorkerMessage } from './video-types';

const scope = self as unknown as { onmessage: ((event: MessageEvent<{ file: File; box: VideoBoxName }>) => void) | null; postMessage(message: VideoWorkerMessage, transfer?: Transferable[]): void };
scope.onmessage = async event => {
  try {
    let last = -1;
    const result = await compressVideoFile(event.data.file, event.data.box, (phase, percent) => { const now = Math.floor(percent); if (now !== last) { last = now; scope.postMessage({ type: 'progress', phase, percent: now }); } });
    scope.postMessage({ type: 'done', result }, result.kind === 'encoded' ? [result.main.buffer, ...(result.modern ? [result.modern.buffer] : [])] : []);
  } catch (reason) { scope.postMessage({ type: 'error', message: reason instanceof Error ? reason.message : String(reason) }); }
};
