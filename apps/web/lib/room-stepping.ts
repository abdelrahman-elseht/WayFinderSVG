// Owns: the pure order logic of Low reach room stepping (D036): which room comes next or before in the directory's current list, with wrap-around.
// Does not own: the list itself (WayfindingApp's search + category result), the highlight on the map or the buttons (components/low-reach/).
// Tests: tests/unit/low-reach-stepping.test.ts

/**
 * The room id one step away from `current` in `ids` (the directory's current order: search, category and the rest already applied).
 * Wraps at both ends. With no current room, or one not in the list (a filter just removed it), forward starts at the first room and back at the last.
 * Returns null only for an empty list.
 */
export function stepRoomId(ids: readonly string[], current: string | null, direction: 1 | -1): string | null {
  if (!ids.length) return null;
  const index = current === null ? -1 : ids.indexOf(current);
  if (index < 0) return direction === 1 ? ids[0] : ids[ids.length - 1];
  return ids[(index + direction + ids.length) % ids.length];
}

/** 1-based position of `current` in `ids` and the list length, for "3 of 24" text; position 0 when it is not in the list. */
export function stepPosition(ids: readonly string[], current: string | null): { position: number; total: number } {
  const index = current === null ? -1 : ids.indexOf(current);
  return { position: index + 1, total: ids.length };
}
