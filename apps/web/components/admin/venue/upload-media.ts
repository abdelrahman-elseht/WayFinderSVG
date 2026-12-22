'use client';
// Owns: one upload from a venue tab: compress in the browser, send, and report progress in words. Returns the stored address and the file that was sent.
// Does not own: compression (lib/media-compress) or storage (app/api/admin/content/upload).
import type { MediaKind } from '../../../lib/media-compress/constants';

export async function uploadMedia(file: File, kind: MediaKind, onStatus: (text: string) => void): Promise<{ url: string; type: string; file: File }> {
  const { compressForUpload, compressingLine, uploadedLine } = await import('../../../lib/media-compress');
  onStatus(compressingLine(0));
  const outcome = await compressForUpload(file, kind, percent => onStatus(compressingLine(percent)));
  onStatus('Uploading… / جارٍ الرفع…');
  const form = new FormData(); form.set('file', outcome.file);
  const response = await fetch('/api/admin/content/upload', { method: 'POST', headers: { 'X-CMS-Editor': '1' }, body: form });
  const result = await response.json() as { url?: string; type?: string; error?: string };
  if (!response.ok || !result.url) throw new Error(result.error || `Upload failed (${response.status})`);
  onStatus(uploadedLine(outcome));
  return { url: result.url, type: result.type ?? outcome.file.type, file: outcome.file };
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
