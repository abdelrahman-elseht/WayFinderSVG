// Owns: POST /api/events, the public endpoint of the anonymous usage counts (T602, D120). Body: { events: [{ type, item, source }] }, at most 20.
// Only published room and point ids, the fixed facility types and '' (session) are counted; anything else is only counted as dropped.
// Does not own: the counts or the limits (lib/analytics-store.ts). Nothing about the caller is read or kept.
import { EVENT_SOURCES, EVENT_TYPES, MAX_BATCH, type UsageEvent } from '../../../lib/analytics';
import { analyticsEnabled, recordEvents } from '../../../lib/analytics-store';
import { CURATION_ROOM_IDS } from '../../../lib/low-reach-room-ids';
import { FACILITIES } from '../../../lib/venue/ids';
import { publishedVenue } from '../../../lib/venue-store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_BYTES = 4000;
const ROOMS = new Set(Object.values(CURATION_ROOM_IDS).flat());
const answer = (status: number) => new Response(null, { status, headers: { 'Cache-Control': 'no-store' } });

function accepted(value: unknown, points: ReadonlySet<string>): UsageEvent | null {
  const { type, item, source } = (value ?? {}) as Record<string, unknown>;
  if (!EVENT_TYPES.includes(type as UsageEvent['type']) || !EVENT_SOURCES.includes(source as UsageEvent['source']) || typeof item !== 'string') return null;
  const place = ROOMS.has(item) || points.has(item);
  const known = type === 'session' ? item === ''
    : type === 'facility' ? (FACILITIES as readonly string[]).includes(item)
    : type === 'qr-scan' ? points.has(item)
    : place;
  return known ? { type, item, source } as UsageEvent : null;
}

export async function POST(request: Request) {
  if (!analyticsEnabled()) return answer(204);
  // A form on another site cannot send this type without asking first, so it cannot post counts through a visitor.
  if (!request.headers.get('content-type')?.startsWith('application/json')) return answer(415);
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BYTES) return answer(413);
  let events: unknown;
  try {
    const text = await request.text();
    if (text.length > MAX_BYTES) return answer(413);
    events = (JSON.parse(text) as { events?: unknown }).events;
  } catch { return answer(400); }
  if (!Array.isArray(events)) return answer(400);
  const points = new Set((await publishedVenue()).venue.points.map(point => point.id));
  const good = events.slice(0, MAX_BATCH).map(event => accepted(event, points)).filter((event): event is UsageEvent => !!event);
  recordEvents(good, events.length - good.length);
  return answer(204);
}
