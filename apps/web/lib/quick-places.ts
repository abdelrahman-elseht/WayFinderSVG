// Owns: which real rooms of the building are the men's and women's toilets and the men's and women's prayer rooms, as an explicit list of room ids.
// The floor data has no field for this (both toilets are category "restroom", both prayer rooms are named "Prayer Room"), so nothing is guessed from a name at run time.
// Who each prayer room is for is the user's statement (D-academy-3): G-33 men, F-39 women. The rooms keep their names on the map.
// Does not own: whether a room is listed or hidden (listing-visibility.ts, CMS), how near it is (nearest-place.ts) or the buttons (components/quick/).
// Tests: tests/unit/quick-places.test.ts checks every id against data/buildings and fails for a restroom or prayer room that is in no list.

export type QuickKind = 'toilet-men' | 'toilet-women' | 'prayer-men' | 'prayer-women';
export const QUICK_KINDS: readonly QuickKind[] = ['toilet-men', 'toilet-women', 'prayer-men', 'prayer-women'];

export const QUICK_ROOM_IDS: Record<QuickKind, readonly string[]> = {
  'toilet-men': ['B03-GF-G-13', 'B03-GF-G-42', 'B03-01-F-24', 'B03-01-F-44', 'B03-02-S-07'],
  'toilet-women': ['B03-GF-G-12', 'B03-GF-G-41', 'B03-01-F-23', 'B03-01-F-48', 'B03-02-S-06'],
  'prayer-men': ['B03-GF-G-33'],
  'prayer-women': ['B03-01-F-39'],
};

/** The rooms of one kind among those given (the listed rooms, so a hidden one is never offered). */
export function quickRooms<T extends { id: string }>(rooms: readonly T[], kind: QuickKind): T[] {
  const wanted = new Set(QUICK_ROOM_IDS[kind]);
  return rooms.filter(room => wanted.has(room.id));
}
