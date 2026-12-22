'use client';
// Owns: one upload from a venue tab: compress in the browser, send, and report progress in words. Returns the stored address and the file that was sent.
// Does not own: compression (lib/media-compress) or storage (app/api/admin/content/upload).
import { compressingLine, uploadedLine, videoLine } from '../../../lib/media-compress/plan';
import type { VideoSource } from '@wayfinding/map-engine';
import type { MediaKind } from '../../../lib/media-compress/constants';

/** For videos: cancelling (throws an AbortError), and the sign-language size box. */
export type UploadOptions = { signal?: AbortSignal; box?: 'full' | 'sign' };
export async function uploadMedia(file: File, kind: MediaKind, onStatus: (text: string) => void, options: UploadOptions = {}): Promise<{ url: string; type: string; file: File; sources?: VideoSource[] }> {
  // The encoders load here, on the first upload, not with the CMS page.
  const { compressForUpload } = await import('../../../lib/media-compress');
  onStatus(compressingLine(0));
  let phase = false;
  const outcome = await compressForUpload(file, kind, percent => { if (!phase) onStatus(compressingLine(percent)); },
    { ...options, onVideo: progress => { phase = true; onStatus(videoLine(progress.phase, progress.percent, progress.secondsLeft)); } });
  onStatus('Uploading… / جارٍ الرفع…');
  const send = async (one: File) => {
    const form = new FormData(); form.set('file', one);
    const response = await fetch('/api/admin/content/upload', { method: 'POST', headers: { 'X-CMS-Editor': '1' }, body: form, signal: options.signal });
    const result = await response.json() as { url?: string; type?: string; error?: string };
    if (!response.ok || !result.url) throw new Error(result.error || `Upload failed (${response.status})`);
    return { url: result.url, type: result.type ?? one.type };
  };
  const stored = await send(outcome.file);
  // The second file is a saving, not a need: when it cannot be stored the video still works, and the editor is told.
  const modern = outcome.video?.modern; let sources: VideoSource[] | undefined; let missed = '';
  if (modern) {
    try { sources = [{ type: modern.type, url: (await send(modern.file)).url }]; }
    catch (reason) { if (options.signal?.aborted) throw reason; missed = ` — the ${modern.label} copy was not stored (${reason instanceof Error ? reason.message : String(reason)})`; }
  }
  onStatus(`${uploadedLine(outcome)}${missed}`);
  return { ...stored, file: outcome.file, ...(sources ? { sources } : {}) };
}

/** Length of a video in seconds, or null when the browser cannot tell. */
export function videoSeconds(file: Blob, timeoutMs = 10_000): Promise<number | null> {
  return new Promise(resolve => {
    const video = document.createElement('video'); const src = URL.createObjectURL(file);
    const done = (value: number | null) => { clearTimeout(timer); video.onloadedmetadata = video.onerror = null; video.removeAttribute('src'); URL.revokeObjectURL(src); resolve(value); };
    const timer = setTimeout(() => done(null), timeoutMs);
    video.preload = 'metadata'; video.muted = true;
    video.onloadedmetadata = () => done(Number.isFinite(video.duration) && video.duration > 0 ? video.duration : null);
    video.onerror = () => done(null);
    video.src = src;
  });
}
