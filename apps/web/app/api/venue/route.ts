// Owns: GET /api/venue, the small public answer every page and screen polls (section 4.3 of specs/004-mall-kiosk-features). 304 with no body when nothing changed.
// `?screen=<id>` also records that this screen is alive. Body: lib/venue-response.ts.
import { venueEtag, venueResponse } from '../../../lib/venue-response';
import { markScreenSeen } from '../../../lib/screen-presence';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  markScreenSeen(new URL(request.url).searchParams.get('screen'));
  try {
    const body = await venueResponse(); const etag = venueEtag(body);
    const headers = { 'Cache-Control': 'no-cache', ETag: etag };
    // A proxy that compresses may turn the tag into a weak one (W/"...").
    const known = request.headers.get('if-none-match')?.split(',').map(tag => tag.trim().replace(/^W\//, '')) ?? [];
    if (known.includes(etag)) return new Response(null, { status: 304, headers });
    return Response.json(body, { headers });
  } catch (error) {
    console.error(`GET /api/venue failed: ${error}`);
    return Response.json({ error: 'Venue data is unavailable' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
