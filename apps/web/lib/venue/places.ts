// Owns: rules of `places` (shops) in the venue file (feature 4). Client safe. Contract: docs/DATA_CONTRACTS.md "Venue file".
// Does not own: applying a place to lists, map and speech.
import type { RoomCategory } from '@wayfinding/map-engine';
import type { PlaceStatus, VenuePlace } from './types';
import { LIMITS, type Checker } from './check';

export const PLACE_STATUSES: readonly PlaceStatus[] = ['open', 'coming-soon', 'vacant'];
export const PLACE_CATEGORIES: readonly RoomCategory[] = ['classroom', 'office', 'laboratory', 'service', 'restroom', 'changing', 'public', 'circulation', 'other'];
const KEYS = ['roomId', 'floorId', 'name', 'category', 'logo', 'description', 'photo', 'status'];

export function checkPlaces(value: unknown, check: Checker): VenuePlace[] {
  const seen = new Set<string>(); const out: VenuePlace[] = [];
  for (const item of check.list(value, LIMITS.places)) {
    const source = check.record(item, KEYS);
    if (!source) continue;
    const id = typeof source.roomId === 'string' ? source.roomId : undefined;
    const floorId = check.floor(source.floorId, id);
    const roomId = check.room(source.roomId, floorId, id);
    if (seen.has(roomId)) check.fail('This block already has a shop', roomId, 'roomId');
    seen.add(roomId);
    const status = check.oneOf(source.status, PLACE_STATUSES, 'open', roomId, 'status');
    out.push({
      roomId, floorId, status,
      // One language is enough (a brand often has only one); a vacant block has no name.
      name: check.localized(source.name, LIMITS.name, status === 'vacant' ? 'none' : 'any', roomId, 'name'),
      category: check.oneOf(source.category, PLACE_CATEGORIES, 'other', roomId, 'category'),
      logo: check.media(source.logo, 'image', roomId, 'logo'),
      description: check.localized(source.description, LIMITS.text, 'none', roomId, 'description'),
      photo: check.media(source.photo, 'image', roomId, 'photo'),
    });
  }
  return out;
}
