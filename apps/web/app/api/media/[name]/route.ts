import { parseRange } from '../../../../lib/media-range';
import { findStoredMedia, streamStoredMedia } from '../../../../lib/media-upload';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ name: string }> };

/** Streams the file (never the whole of it in memory) and answers `Range`, which Safari needs to play video (T413). A name is never reused, so it is its own ETag. */
async function respond(request: Request, context: Context, withBody: boolean) {
  const { name } = await context.params;
  const media = await findStoredMedia(name);
  if (!media) return new Response('Not found', { status: 404 });
  const etag = `"${name}"`;
  const headers = new Headers({ 'Content-Type': media.type, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'public, max-age=31536000, immutable', 'Accept-Ranges': 'bytes', ETag: etag });
  const known = request.headers.get('if-none-match')?.split(',').map(value => value.trim().replace(/^W\//, ''));
  if (known?.includes(etag) || known?.includes('*')) return new Response(null, { status: 304, headers });
  const ifRange = request.headers.get('if-range');
  const range = withBody && (ifRange === null || ifRange === etag) ? parseRange(request.headers.get('range'), media.size) : null;
  if (range === 'unsatisfiable') { headers.set('Content-Range', `bytes */${media.size}`); headers.delete('Content-Type'); return new Response(null, { status: 416, headers }); }
  const { start, end } = range ?? { start: 0, end: media.size - 1 };
  headers.set('Content-Length', String(end - start + 1));
  if (range) headers.set('Content-Range', `bytes ${start}-${end}/${media.size}`);
  return new Response(withBody ? streamStoredMedia(media.path, start, end) : null, { status: range ? 206 : 200, headers });
}

export const GET = (request: Request, context: Context) => respond(request, context, true);
export const HEAD = (request: Request, context: Context) => respond(request, context, false);
