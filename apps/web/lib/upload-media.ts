// Owns: one CMS upload from a chosen file to its stored address: compress in the browser, send, report progress in words. Client only.
// Does not own: the compression (media-compress/, loaded on the first upload), the server's checks (media-upload.ts) or where the address is kept.
import { compressingLine, uploadedLine } from './media-compress/plan';
import type { MediaKind } from './media-compress/constants';

export async function uploadMedia(file: File, kind: MediaKind, onStatus: (line: string) => void): Promise<string> {
  onStatus(compressingLine(0));
  const { compressForUpload } = await import('./media-compress');
  const outcome = await compressForUpload(file, kind, percent => onStatus(compressingLine(percent)));
  onStatus('Uploading / جارٍ الرفع…');
  const form = new FormData(); form.set('file', outcome.file);
  const response = await fetch('/api/admin/content/upload', { method: 'POST', headers: { 'X-CMS-Editor': '1' }, body: form });
  const result = await response.json() as { url?: string; error?: string };
  if (!response.ok || !result.url) throw new Error(result.error || `Upload failed (${response.status})`);
  onStatus(uploadedLine(outcome));
  return result.url;
}
