// Owns: the one answer to "may a visitor be sent to this room?" (T405, D092): not to a shop that has not opened, an empty block, or a room marked unavailable.
// Every way to choose a destination asks it: the destination list, the room card (also in Low reach), the keyboard search, and links into the app.
// Does not own: whether a route exists, or closures (feature 7). A blocked room can still be a START: a visitor may be standing at its door.
import type { Language, Room } from '@wayfinding/map-engine';
import { t } from '@wayfinding/i18n';

export type DestinationBlock = 'coming-soon' | 'vacant' | 'unavailable';
type Choosable = Partial<Pick<Room, 'place' | 'availability'>>;

export function destinationBlock(room: Choosable | null | undefined): DestinationBlock | null {
  if (!room) return null;
  if (room.place) return room.place.status === 'open' ? null : room.place.status;
  return room.availability?.status === 'unavailable' ? 'unavailable' : null;
}
/** Short words for a badge, a button or a list row: "Coming soon". Empty when the room can be chosen. */
export function blockLabel(room: Choosable | null | undefined, language: Language): string {
  const block = destinationBlock(room);
  return !block ? '' : t(language, block === 'coming-soon' ? 'comingSoon' : 'notAvailableNow');
}
/** The full sentence staff recorded with an unavailable room, when there is one. */
export const blockReason = (room: Choosable | null | undefined, language: Language): string =>
  destinationBlock(room) === 'unavailable' ? room?.availability?.reason[language] ?? '' : '';
