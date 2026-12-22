// Owns: `roomTags` in the venue file: what a block is used for by the quick buttons (feature 5) whether it may show offers (feature 8), and the logo on its roof (D130). The B03 starting values are in defaults.ts.
// Client safe. Contract: docs/DATA_CONTRACTS.md "Venue file".
import type { RoomTag } from './types';
import { FACILITIES, LIMITS, type Checker } from './check';
export { DEFAULT_ROOM_TAGS } from './defaults';

export function checkRoomTags(value: unknown, check: Checker): Record<string, RoomTag> {
  const out: Record<string, RoomTag> = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) { check.fail('Must be an object'); return out; }
  const entries = Object.entries(value);
  if (entries.length > LIMITS.places) check.fail(`At most ${LIMITS.places} entries`);
  for (const [key, item] of entries) {
    const source = check.record(item, ['facility', 'offers', 'logo', 'roofLogo'], key);
    if (!source) continue;
    const roomId = check.room(key, null, key); const tag: RoomTag = {};
    if (source.facility !== undefined) tag.facility = check.oneOf(source.facility, FACILITIES, 'info', key, 'facility');
    if (source.offers !== undefined) tag.offers = check.bool(source.offers, key, 'offers');
    if (source.logo !== undefined) { const logo = check.media(source.logo, 'image', key, 'logo'); if (logo) tag.logo = logo; }
    if (source.roofLogo !== undefined && !check.bool(source.roofLogo, key, 'roofLogo')) tag.roofLogo = false;
    if (Object.keys(tag).length) out[roomId] = tag;
  }
  return out;
}
