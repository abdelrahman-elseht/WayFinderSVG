// Owns: how a page learns that something was published (section 4.3): asking GET /api/venue, deciding what the answer means, and waiting until nobody is using the page. Pure logic plus one fetch, no React.
// Closures are the exception: they do not wait (withClosures).
// Does not own: when to ask and what "in use" means (components/venue/VenueProvider.tsx).
import type { VenueResponse } from './venue';

export const SCREEN_CHECK_MS = 5 * 60_000;
/** A page in use hears of a closure within this time (T807). The answer is an empty 304 while nothing changed. */
export const IN_USE_CHECK_MS = 60_000;
/** Two reasons to ask at the same moment (a touch that also starts a route) make one request. */
export const MIN_GAP_MS = 2_000;
/** How long a page must be left alone before a waiting update is applied. */
export const QUIET_BEFORE_UPDATE_MS = 20_000;
export const RETRY_WHILE_USED_MS = 10_000;

/** `reload`: new code. `refresh`: floors, room content or kiosk settings, which the server page provides. `venue`: only the venue file, already in the answer. */
export type UpdateKind = 'none' | 'venue' | 'refresh' | 'reload';
export function updateKind(current: VenueResponse, next: VenueResponse): UpdateKind {
  if (next.build !== current.build) return 'reload';
  if (next.kioskSettings !== current.kioskSettings || Object.keys(next.floors).some(id => next.floors[id as keyof typeof next.floors] !== current.floors[id as keyof typeof current.floors])) return 'refresh';
  return next.revision === current.revision ? 'none' : 'venue';
}
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/**
 * The page's venue with the closures of a newer answer and nothing else of it: they apply at once, also while the page is in use (section 11), and every
 * other change keeps waiting. The same object when the closures are the same, so nothing is worked out again.
 */
export function withClosures(current: VenueResponse, next: VenueResponse): VenueResponse {
  if (same(current.venue.closures, next.venue.closures)) return current;
  const { closures } = next.venue;
  const onlyClosures = same({ ...current.venue, closures: [] }, { ...next.venue, closures: [] });
  // With nothing else in it the newer answer is now fully applied, so its revision is taken too; otherwise that stays a waiting update.
  return { ...current, ...(onlyClosures && { revision: next.revision }), venue: { ...current.venue, closures } };
}
/** null when the answer is missing or odd: a failed check changes nothing on screen. `onTime` gets the server's clock from the `Date` header, which a 304 carries too; in the body it would defeat the ETag. */
export async function askVenue(screenId: string | null, get: typeof fetch = fetch, onTime?: (serverTime: number) => void): Promise<VenueResponse | null> {
  try {
    const response = await get(screenId ? `/api/venue?screen=${encodeURIComponent(screenId)}` : '/api/venue', { cache: 'no-cache' });
    if (!response.ok) return null;
    const body = await response.json() as VenueResponse;
    if (!(typeof body?.revision === 'string' && typeof body.build === 'string' && body.floors && body.venue?.settings)) return null;
    const time = Date.parse(response.headers.get('date') ?? '');
    if (Number.isFinite(time)) onTime?.(time);
    return body;
  } catch { return null; }
}
