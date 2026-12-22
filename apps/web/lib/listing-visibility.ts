// Owns: which rooms a visitor can pick from a LIST (D061): the Browse list, search results and category options, the Navigate start and destination
// selects, the keyboard search and the Low reach room list and stepper. One predicate, one explicit rule table.
// Does not own: the map. Every room stays a block with its roof name and stays tappable (a tap opens its card); `public` in the data files is
// unchanged, routing and the graph are untouched. A hidden room can still be a start or destination chosen by a block tap; the selects keep showing it
// (`withSelectedRoom`).
// Tests: tests/unit/listing-visibility.test.ts
import type { Room } from '@wayfinding/map-engine';

type ListedRoom = Pick<Room, 'place'> & { name: { en: string } };

/** One reason a room is not offered in a list. `test` is run on the English name (case-insensitive, whole words). */
export interface HideRule { id: string; description: string; pattern: RegExp }

/**
 * The hide rules. To hide another kind of room, add a row here (and a case in tests/unit/listing-visibility.test.ts).
 * All patterns are matched on `name.en` with word boundaries, so "Store" does not match "Restore" and "IT Room" does not match "Fitness Room".
 * Deliberately NOT here (they stay listed): Main Entrance (the default start), HVAC Cabinet, Control Room, AV Control Room,
 * Services, Service, Service Room, toilets, offices, labs, public places, changing rooms.
 */
export const HIDE_RULES: readonly HideRule[] = [
  { id: 'corridor', description: 'Corridors, including the service corridor', pattern: /\bcorridors?\b/i },
  { id: 'stairs', description: 'Stairs ("Stair", "Stairs", "STAIR 03")', pattern: /\bstairs?\b/i },
  { id: 'lobby', description: 'Lobbies, including elevator lobbies (not the Main Entrance)', pattern: /\blobby\b/i },
  { id: 'storage', description: 'Storage and store rooms', pattern: /\b(?:storage|store)\b/i },
  { id: 'it-room', description: 'IT rooms', pattern: /\bIT\s+room\b/i },
  { id: 'archives', description: 'Archives', pattern: /\barchives?\b/i },
  { id: 'pantry', description: 'Pantry', pattern: /\bpantry\b/i },
  { id: 'valve-room', description: 'Valve rooms', pattern: /\bvalve\s+room\b/i },
  { id: 'garbage-chute', description: 'Garbage chutes', pattern: /\bgarbage\s+chute\b/i },
  { id: 'copy-room', description: 'Copy rooms', pattern: /\bcopy\s+room\b/i },
  { id: 'kitchen', description: 'Kitchens and kitchenettes', pattern: /\bkitchen(?:ette)?\b/i },
  { id: 'electrical-room', description: 'Electrical rooms ("Electrical Room", "Elect Room")', pattern: /\belect(?:rical)?\s+room\b/i },
];

/** The id of the first rule that hides this room, or null when it is listed. Used by the tests and by the report of what is hidden. */
export function hiddenByRule(room: ListedRoom): string | null {
  return HIDE_RULES.find(rule => rule.pattern.test(room.name.en))?.id ?? null;
}

/** True when a visitor may pick this room from a list. The map is not affected: it draws every public room. */
export function isListedDestination(room: ListedRoom): boolean {
  // Staff decide for a block with a shop: the rules read drawing names and would hide any shop called "... Store" or "... Kitchen" (D091).
  if (room.place) return room.place.status !== 'vacant';
  return hiddenByRule(room) === null;
}

/** The rooms to offer in a list. */
export function listedRooms<T extends ListedRoom>(rooms: readonly T[]): T[] {
  return rooms.filter(isListedDestination);
}

/**
 * The options of a select: the listed rooms plus the room the select currently holds, wherever it sits in `all`, so a start or destination chosen by
 * tapping a hidden block still shows its name instead of an empty select.
 */
export function withSelectedRoom<T extends ListedRoom & { id: string }>(all: readonly T[], selectedId: string | null): T[] {
  return all.filter(room => isListedDestination(room) || room.id === selectedId);
}
