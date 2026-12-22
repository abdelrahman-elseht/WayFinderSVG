// Owns: up to three places offered in place of one that a closure cut off (T804, S12): of the same facility type when it has one, else of the same
// category; open, reachable now from the same start; the start's floor first, then the shortest walk. Reachable is asked on the journey's own graphs.
// Does not own: which places visitors may see at all (the caller passes candidates) or how the offer looks (components/closures).
// Tests: tests/integration/closures.test.ts
import { walkDistances } from '@wayfinding/routing';
import { journeyOf } from './journey';
import { walkTo, type NearestCandidate, type NearestInput } from './nearest-place';

export const MAX_SIMILAR = 3;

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
