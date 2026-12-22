// Owns: the id formats and fixed lists of the venue file, apart from the validators so the visitor page does not download those. Client safe.
import type { FacilityType, VenueFloorId } from './types';

export const VENUE_FLOORS: readonly VenueFloorId[] = ['GF', '01', '02'];
export const FACILITIES: readonly FacilityType[] = ['atm', 'exit', 'security', 'info', 'toilet-men', 'toilet-women', 'prayer'];
export const SCREEN_ID = /^[a-z0-9][a-z0-9-]{0,39}$/;
/** Point, ad, offer and closure ids: made once in the CMS with newId(). */
export const RECORD_ID = /^[a-z0-9][a-z0-9-]{2,39}$/;
/** 8 characters without look-alikes (no 0, 1, i, l, o), so an id can be read from a sticker. */
export function newId(taken: Iterable<string> = []): string {
  const used = new Set(taken); const letters = 'abcdefghjkmnpqrstuvwxyz23456789';
  for (;;) {
    const id = [...crypto.getRandomValues(new Uint8Array(8))].map(byte => letters[byte % letters.length]).join('');
    if (!used.has(id)) return id;
  }
}
