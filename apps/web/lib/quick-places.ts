// Owns: the five quick buttons and which places each may lead to (T501, T502): rooms tagged in the venue file (`roomTags`) and points with a type.
// A button with no candidate is not shown. Client safe.
// Does not own: picking the nearest (nearest-place.ts) or how the buttons look (components/quick).
import type { Room } from '@wayfinding/map-engine';
import { destinationBlock } from './destination-block';
import type { PointPlace } from './places';
import type { FacilityType, RoomTag } from './venue';

export type QuickKind = 'toilets' | 'prayer' | 'atm' | 'security' | 'exit';
/** In button order. A kind with two types asks which one first. */
export const QUICK_KINDS: readonly { kind: QuickKind; types: readonly FacilityType[] }[] = [
  { kind: 'toilets', types: ['toilet-men', 'toilet-women'] },
  { kind: 'prayer', types: ['prayer'] },
  { kind: 'atm', types: ['atm'] },
  { kind: 'security', types: ['security', 'info'] },
  { kind: 'exit', types: ['exit'] },
];

export type FacilityPlace = { id: string; floorId: string; doorNodeId: string | null; point?: PointPlace['venuePoint'] };
type TaggableRoom = Pick<Room, 'id' | 'floorId' | 'doorNodeId' | 'place' | 'availability'>;

/** Every place a button could lead to, by type. A room that cannot be a destination is left out (D092). */
export function facilityPlaces(rooms: readonly TaggableRoom[], roomTags: Readonly<Record<string, RoomTag>>, points: readonly PointPlace[]): Map<FacilityType, FacilityPlace[]> {
  const out = new Map<FacilityType, FacilityPlace[]>();
  const add = (type: FacilityType, place: FacilityPlace) => { const list = out.get(type); if (list) list.push(place); else out.set(type, [place]); };
  for (const room of rooms) {
    const type = roomTags[room.id]?.facility;
    if (type && room.doorNodeId && !destinationBlock(room)) add(type, { id: room.id, floorId: room.floorId, doorNodeId: room.doorNodeId });
  }
  for (const place of points) if (place.venuePoint.facility) add(place.venuePoint.facility, { id: place.id, floorId: place.floorId, doorNodeId: null, point: place.venuePoint });
  return out;
}
