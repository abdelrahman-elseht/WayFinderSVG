// Owns: rules of `offers` in the venue file (feature 8). Client safe. Contract: docs/DATA_CONTRACTS.md "Venue file".
// Does not own: which offers show now, or the per-shop switch (`roomTags[roomId].offers`, room-tags.ts).
import type { VenueOffer } from './types';
import { LIMITS, RECORD_ID, type Checker } from './check';

const KEYS = ['id', 'roomId', 'title', 'details', 'image', 'firstDay', 'lastDay'];

export function checkOffers(value: unknown, check: Checker): VenueOffer[] {
  const seen = new Set<string>(); const out: VenueOffer[] = [];
  for (const item of check.list(value, LIMITS.offers)) {
    const source = check.record(item, KEYS);
    if (!source) continue;
    const id = check.id(source.id, RECORD_ID, seen);
    const firstDay = check.day(source.firstDay, id, 'firstDay'); const lastDay = check.day(source.lastDay, id, 'lastDay');
    if (firstDay && lastDay && lastDay < firstDay) check.fail('The last day is before the first day', id, 'lastDay');
    out.push({
      id, roomId: check.room(source.roomId, null, id), title: check.localized(source.title, LIMITS.name, 'any', id, 'title'),
      details: check.localized(source.details, LIMITS.text, 'none', id, 'details'), image: check.media(source.image, 'image', id, 'image'), firstDay, lastDay,
    });
  }
  return out;
}
