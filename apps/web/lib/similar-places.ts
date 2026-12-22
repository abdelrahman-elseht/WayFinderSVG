// Owns: up to three places offered in place of one that a closure cut off (T804, S12): which are similar (D067), and of those the ones reachable now
// from the same start; the start's floor first, then the shortest walk. Reachable is asked on the journey's own graphs.
// Does not own: which places lists show (listing-visibility.ts, the caller passes them) or how the offer looks (components/closures).
// Tests: tests/unit/similar-places.test.ts, tests/integration/closures.test.ts
import type { Room, RoomCategory } from '@wayfinding/map-engine';
import { walkDistances } from '@wayfinding/routing';
import { destinationBlock } from './destination-block';
import { journeyOf } from './journey';
import { walkTo, type NearestCandidate, type NearestInput } from './nearest-place';
import { isPointPlace, type PointPlace } from './places';
import type { FacilityType } from './venue';

export const MAX_SIMILAR = 3;

type Place = Pick<Room, 'id' | 'floorId' | 'doorNodeId' | 'category' | 'place' | 'availability'>;
/** Categories that say nothing about likeness: "other" is a mix, and toilets and changing rooms are for men or for women, which only their type tells. */
const NOT_A_KIND: ReadonlySet<RoomCategory> = new Set(['other', 'restroom', 'changing']);
/** On the drawings these are staff rooms, private offices and corridors. A shop that staff put in such a category is for visitors. */
const STAFF_ROOMS: ReadonlySet<RoomCategory> = new Set(['service', 'office', 'circulation']);
/** A point's category is only a stand-in (places.ts), so a point is similar by its type or not at all. */
const hasKind = (place: Place | PointPlace) => !isPointPlace(place) && !NOT_A_KIND.has(place.category) && (!!place.place || !STAFF_ROOMS.has(place.category));

/**
 * The places like `place`, wherever they are: those of its own type (a men's toilet for a men's toilet) when it has one, else of its category.
 * Often none, and then nothing is offered: a poor match sends a visitor on a walk for nothing.
 */
export function similarCandidates(place: Place | PointPlace, type: FacilityType | undefined, facilities: ReadonlyMap<FacilityType, readonly NearestCandidate[]>, listed: readonly (Place | PointPlace)[]): NearestCandidate[] {
  const alike = type ? facilities.get(type) ?? []
    : !hasKind(place) ? []
    : listed.filter(item => item.category === place.category && hasKind(item) && !destinationBlock(item)).map(({ id, floorId, doorNodeId }) => ({ id, floorId, doorNodeId }));
  return alike.filter(item => item.id !== place.id);
}

/** One step per floor, so it can run in idle slices; returns the ids, nearest first. */
export function* similarPlaces(input: NearestInput): Generator<void, string[]> {
  const { candidates, startFloorId, accessibleOnly } = input;
  const floors = [startFloorId, ...new Set(candidates.map(item => item.floorId).filter(id => id !== startFloorId))];
  const found: { id: string; walk: number }[] = [];
  const nearestOf = (places: { id: string; walk: number }[]) => places.sort((a, b) => a.walk - b.walk).slice(0, MAX_SIMILAR);
  const elsewhere: typeof found = [];
  for (const floorId of floors) {
    const here = candidates.filter(item => item.floorId === floorId);
    // Rooms of one floor share a graph, so one search answers for all of them. A point joins the graph by itself and is asked on its own.
    const journey = here.some(item => !item.point) ? journeyOf({ ...input, destinationFloorId: floorId, destinationNode: null }) : null;
    const walks = journey?.ways.map(way => walkDistances(way.graph, journey.startNode, { accessibleOnly, unsafeGeometry: journey.unsafeGeometry })) ?? [];
    const walk = (item: NearestCandidate) => item.point ? walkTo(input, item) ?? Infinity : Math.min(...walks.map(map => map.get(item.doorNodeId ?? '') ?? Infinity), Infinity);
    (floorId === startFloorId ? found : elsewhere).push(...here.map(item => ({ id: item.id, walk: walk(item) })).filter(item => item.walk < Infinity));
    yield;
    if (floorId === startFloorId && found.length >= MAX_SIMILAR) break;
  }
  return [...nearestOf(found), ...nearestOf(elsewhere)].slice(0, MAX_SIMILAR).map(item => item.id);
}
