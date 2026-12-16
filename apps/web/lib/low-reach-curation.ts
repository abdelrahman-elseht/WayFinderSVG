// Owns: which rooms the Low reach Previous/Next stepper walks (D037): the per-floor curation shape, defaults, validation against known rooms,
// and the pure resolver used by the kiosk and by the CMS preview line. Client safe (no node imports); the store only persists it.
// Does not own: the stepping order (room-stepping.ts), the directory/search (the Rooms section is never curated) or any physical/accessibility
// claim: this is kiosk curation only. Rules: docs/DATA_CONTRACTS.md "Kiosk settings".
export const CURATION_FLOORS = ['GF', '01', '02'] as const;
export const CURATION_CATEGORIES = ['laboratory', 'restroom', 'office', 'circulation', 'service', 'other'] as const;
export type CurationFloor = (typeof CURATION_FLOORS)[number];
export type CurationCategory = (typeof CURATION_CATEGORIES)[number];
export type RoomOverride = 'include' | 'exclude';
export type FloorCuration = { categories: Record<CurationCategory, boolean>; overrides: Record<string, RoomOverride> };
export type SteppingCuration = Record<CurationFloor, FloorCuration>;
export type CurationRoom = { id: string; category: string };
// D057: changing rooms were restrooms and public places were 'other' before they got their own types; they keep that switch,
// so stored settings (exactly six categories) stay valid and stepping does not change.
const CURATION_BUCKET: Record<string, CurationCategory> = { changing: 'restroom', public: 'other' };
const bucket = (category: string) => CURATION_BUCKET[category] ?? category;

const DEFAULT_CATEGORIES: Record<CurationCategory, boolean> = { laboratory: true, restroom: true, office: true, circulation: false, service: false, other: false };

export function defaultFloorCuration(): FloorCuration { return { categories: { ...DEFAULT_CATEGORIES }, overrides: {} }; }
export function defaultSteppingCuration(): SteppingCuration {
  return { GF: defaultFloorCuration(), '01': defaultFloorCuration(), '02': defaultFloorCuration() };
}

const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);

/** Strict: exactly the three floors, exactly the six categories (booleans), override room ids that exist on that floor with 'include' or 'exclude'. */
export function validateSteppingCuration(value: unknown, roomIdsByFloor: Record<string, readonly string[]>): SteppingCuration {
  if (!isRecord(value)) throw new Error('lowReachStepping must be an object');
  const extraFloors = Object.keys(value).filter(key => !(CURATION_FLOORS as readonly string[]).includes(key));
  if (extraFloors.length) throw new Error(`lowReachStepping: unknown floor ${extraFloors.join(', ')}`);
  const result = {} as SteppingCuration;
  for (const floor of CURATION_FLOORS) {
    const entry = value[floor];
    if (!isRecord(entry)) throw new Error(`lowReachStepping: floor ${floor} is missing`);
    const extra = Object.keys(entry).filter(key => key !== 'categories' && key !== 'overrides');
    if (extra.length) throw new Error(`lowReachStepping.${floor}: unknown key ${extra.join(', ')}`);
    if (!isRecord(entry.categories)) throw new Error(`lowReachStepping.${floor}.categories must be an object`);
    const unknownCategories = Object.keys(entry.categories).filter(key => !(CURATION_CATEGORIES as readonly string[]).includes(key));
    if (unknownCategories.length) throw new Error(`lowReachStepping.${floor}: unknown category ${unknownCategories.join(', ')}`);
    const categories = {} as Record<CurationCategory, boolean>;
    for (const category of CURATION_CATEGORIES) {
      const flag = entry.categories[category];
      if (typeof flag !== 'boolean') throw new Error(`lowReachStepping.${floor}.categories.${category} must be a boolean`);
      categories[category] = flag;
    }
    if (!isRecord(entry.overrides)) throw new Error(`lowReachStepping.${floor}.overrides must be an object`);
    const known = new Set(roomIdsByFloor[floor] ?? []);
    const overrides: Record<string, RoomOverride> = {};
    for (const [id, mode] of Object.entries(entry.overrides)) {
      if (!known.has(id)) throw new Error(`lowReachStepping.${floor}: room ${id} does not exist on this floor`);
      if (mode !== 'include' && mode !== 'exclude') throw new Error(`lowReachStepping.${floor}: override for ${id} must be include or exclude`);
      overrides[id] = mode;
    }
    result[floor] = { categories, overrides };
  }
  return result;
}

/** Override first, then the category switch. A category the curation does not know (or a floor with no curation) follows no rule: it is stepped. */
export function isSteppable(room: CurationRoom, curation: FloorCuration | undefined): boolean {
  if (!curation) return true;
  const override = curation.overrides[room.id];
  if (override) return override === 'include';
  return curation.categories[bucket(room.category) as CurationCategory] ?? true;
}
export function filterSteppable<T extends CurationRoom>(rooms: readonly T[], curation: FloorCuration | undefined): T[] {
  return rooms.filter(room => isSteppable(room, curation));
}
/** Per-category room counts of a floor, for the CMS switches. */
export function categoryCounts(rooms: readonly CurationRoom[]): Record<CurationCategory, number> {
  const counts = Object.fromEntries(CURATION_CATEGORIES.map(category => [category, 0])) as Record<CurationCategory, number>;
  for (const room of rooms) { const key = bucket(room.category); if (key in counts) counts[key as CurationCategory] += 1; }
  return counts;
}
export function curationForFloor(curation: SteppingCuration | undefined, floorId: string): FloorCuration | undefined {
  return curation ? (curation as Record<string, FloorCuration | undefined>)[floorId] : undefined;
}
