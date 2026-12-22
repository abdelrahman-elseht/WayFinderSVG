// Owns: turning a scanned address into what the page opens with (T305): the start, the destination, the floor and a notice when the code is old. Every id is looked up in the
// published lists here; an unknown one is dropped and the map still opens (spec 004 section 7, rule 6). Pure, runs on the server page.
// Does not own: the shape of the addresses (route-link.ts) or what the phone shows (components/phone).
// Tests: tests/unit/phone-entry.test.ts
import type { Language, Room } from '@wayfinding/map-engine';
import { resolveLanguage } from '@wayfinding/i18n';
import { destinationBlock } from './destination-block';
import { isPointPlace, pointPlaceId, pointPlaces } from './places';
import type { ReadRouteLink } from './route-link';
import type { PublicVenue } from './venue';

export type PhoneNotice = 'code-retired' | 'route-changed';
export type PhoneEntry = {
  address: 'point' | 'route';
  startId: string | null;
  /** The point whose sticker was scanned. Only then may the page say "You are here" (rule 8). */
  hereId: string | null;
  destinationId: string | null; destinationFloorId: string | null; transitionId: string | null; accessibleOnly: boolean;
  language: Language; floorId: string | null; notice: PhoneNotice | null;
};
type EntryRoom = Pick<Room, 'id' | 'floorId' | 'public' | 'buildingId' | 'place' | 'availability'>;

/** The phone's first choice. Only Arabic and English exist, so the first of the two in the list wins. */
export function phoneLanguage(acceptLanguage: string | null | undefined): Language {
  for (const part of (acceptLanguage ?? '').split(',')) {
    const tag = part.split(';')[0].trim();
    if (/^(ar|en)\b/i.test(tag)) return resolveLanguage(tag);
  }
  return 'en';
}

export function pointEntry(pointId: string | null, venue: PublicVenue, language: Language): PhoneEntry {
  const point = pointId ? venue.points.find(item => item.id === pointId && item.qr) : undefined;
  const startId = point ? pointPlaceId(point.id) : null;
  return { address: 'point', startId, hereId: startId, destinationId: null, destinationFloorId: null, transitionId: null, accessibleOnly: false, language, floorId: point?.floorId ?? null, notice: point ? null : 'code-retired' };
}

export function routeEntry(link: ReadRouteLink, places: { rooms: readonly EntryRoom[]; venue: PublicVenue; buildingId: string }, fallback: Language): PhoneEntry {
  const all = [...places.rooms.filter(room => room.public && room.buildingId === places.buildingId), ...pointPlaces(places.venue.points, places.buildingId, id => id)];
  const start = all.find(place => place.id === link.start) ?? null;
  const wanted = all.find(place => place.id === link.destination) ?? null;
  const destination = wanted && wanted.id !== start?.id && (isPointPlace(wanted) || !destinationBlock(wanted)) ? wanted : null;
  return {
    address: 'route', startId: start?.id ?? null, hereId: null, destinationId: destination?.id ?? null, destinationFloorId: destination?.floorId ?? null,
    // Another start may need another lift, so the choice only stands with both ends.
    transitionId: start && destination && start.floorId !== destination.floorId ? link.via : null,
    accessibleOnly: link.accessibleOnly, language: link.language ?? fallback, floorId: start?.floorId ?? null, notice: start && destination ? null : 'route-changed',
  };
}
