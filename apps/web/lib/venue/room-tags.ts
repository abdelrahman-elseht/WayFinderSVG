// Owns: `roomTags` in the venue file: what a block is used for by the quick buttons (feature 5) and whether it may show offers (feature 8), with the B03 starting values.
// Client safe. Contract: docs/DATA_CONTRACTS.md "Venue file".
import type { RoomTag } from './types';
import { FACILITIES, LIMITS, type Checker } from './check';

/** From the room names in data/buildings/B03. "exit" is a way out for visitors, not an evacuation route (P6). */
export const DEFAULT_ROOM_TAGS: Readonly<Record<string, RoomTag>> = {
  'B03-GF-G-01': { facility: 'exit' }, 'B03-GF-G-22': { facility: 'security' }, 'B03-GF-G-27': { facility: 'info' },
  'B03-GF-G-33': { facility: 'prayer' }, 'B03-01-F-39': { facility: 'prayer' },
  'B03-GF-G-12': { facility: 'toilet-women' }, 'B03-GF-G-41': { facility: 'toilet-women' }, 'B03-01-F-23': { facility: 'toilet-women' }, 'B03-01-F-48': { facility: 'toilet-women' }, 'B03-02-S-06': { facility: 'toilet-women' },
  'B03-GF-G-13': { facility: 'toilet-men' }, 'B03-GF-G-42': { facility: 'toilet-men' }, 'B03-01-F-24': { facility: 'toilet-men' }, 'B03-01-F-44': { facility: 'toilet-men' }, 'B03-02-S-07': { facility: 'toilet-men' },
};

export function checkRoomTags(value: unknown, check: Checker): Record<string, RoomTag> {
  const out: Record<string, RoomTag> = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) { check.fail('Must be an object'); return out; }
  const entries = Object.entries(value);
  if (entries.length > LIMITS.places) check.fail(`At most ${LIMITS.places} entries`);
  for (const [key, item] of entries) {
    const source = check.record(item, ['facility', 'offers'], key);
    if (!source) continue;
    const roomId = check.room(key, null, key); const tag: RoomTag = {};
    if (source.facility !== undefined) tag.facility = check.oneOf(source.facility, FACILITIES, 'info', key, 'facility');
    if (source.offers !== undefined) tag.offers = check.bool(source.offers, key, 'offers');
    if (tag.facility || tag.offers !== undefined) out[roomId] = tag;
  }
  return out;
}
