// Owns: the shared gate for CMS writes: signed in, same origin, sent by the CMS, JSON, and not too large. Server only.
import { adminAuthorized, adminDenied } from './admin-auth';

export const adminJson = (value: unknown, status = 200) => Response.json(value, { status, headers: { 'Cache-Control': 'no-store' } });

export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  const hosts = [request.headers.get('host'), request.headers.get('x-forwarded-host')].flatMap(value => value?.split(',').map(part => part.trim()) || []).filter(Boolean);
  try { const parsed = new URL(origin || ''); return parsed.origin === origin && hosts.includes(parsed.host); } catch { return false; }
}

/** The parsed body, or the answer to send back. */
export async function readCmsJson(request: Request, maxBytes: number): Promise<{ body: Record<string, unknown> } | { response: Response }> {
  if (!adminAuthorized(request.headers)) return { response: adminDenied() };
  if (!sameOrigin(request) || request.headers.get('x-cms-editor') !== '1') return { response: adminJson({ error: 'Same-origin CMS requests only' }, 403) };
  if (!request.headers.get('content-type')?.startsWith('application/json')) return { response: adminJson({ error: 'JSON required' }, 415) };
  const tooLarge = () => ({ response: adminJson({ error: `More than ${Math.round(maxBytes / 1000)} KB` }, 413) });
  if (Number(request.headers.get('content-length') ?? 0) > maxBytes) return tooLarge();
  const reader = request.body?.getReader();
  if (!reader) return { response: adminJson({ error: 'Body required' }, 400) };
  const chunks: Uint8Array[] = []; let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > maxBytes) { await reader.cancel(); return tooLarge(); }
    chunks.push(value);
  }
  try {
    const body: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (body && typeof body === 'object' && !Array.isArray(body)) return { body: body as Record<string, unknown> };
  } catch { /* answered below */ }
  return { response: adminJson({ error: 'The request is not valid JSON' }, 400) };
}
