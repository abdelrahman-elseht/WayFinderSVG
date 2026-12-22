// Owns: how a page learns that something was published (section 4.3): asking GET /api/venue, deciding what the answer means, and waiting until nobody is using the page. Pure logic plus one fetch, no React.
// Does not own: when to ask and what "in use" means (components/venue/VenueProvider.tsx).
import type { VenueResponse } from './venue';

export const SCREEN_CHECK_MS = 5 * 60_000;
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
/** null when the answer is missing or odd: a failed check changes nothing on screen. */
export async function askVenue(screenId: string | null, get: typeof fetch = fetch): Promise<VenueResponse | null> {
  try {
    const response = await get(screenId ? `/api/venue?screen=${encodeURIComponent(screenId)}` : '/api/venue', { cache: 'no-cache' });
    if (!response.ok) return null;
    const body = await response.json() as VenueResponse;
    return typeof body?.revision === 'string' && typeof body.build === 'string' && body.floors && body.venue?.settings ? body : null;
  } catch { return null; }
}
