// Owns: the quick buttons' answer to "which place of this kind is nearest?" (T501, feature 5, D093). A place on the start's floor wins; otherwise the
// reachable place on another floor with the shortest walk (P5: lifts and escalators cost 0, so plain distance would send people upstairs).
// Every candidate is routed on the very graph, with the very options, that "Go there" uses (WayfindingApp.tsx, route-prep.ts), so the answer and the
// route that is then drawn agree, and the results are already cached.
// The quick buttons also need the place of the shown floor (D168): nearestPlaces gives both answers.
// Does not own: which places are candidates or blocked (quick-places.ts) or showing the route.
import type { NavigationGraph } from '@wayfinding/map-engine';
import type { RoutingClosure } from '../../../packages/routing/src/apply-closures';
import { journeyOf } from './journey';
import type { JoinableFloor } from './multi-floor-navigation';
import type { RouteEnds } from './point-graph';
import { routeOfWay } from './route-prep';

export interface NearestCandidate { id: string; floorId: string; doorNodeId: string | null; point?: RouteEnds['destinationPoint'] }
export interface NearestInput {
  candidates: readonly NearestCandidate[]; bundles: readonly JoinableFloor[]; suppliedRouteGraph?: NavigationGraph;
  startFloorId: string; startNode: string | null; startPoint?: RouteEnds['startPoint']; accessibleOnly: boolean;
  /** Closures in force: a place behind one is not reachable, and a detour counts at its real length. */
  closures?: readonly RoutingClosure[];
}

/** The walk to one candidate, or null when no route reaches it. Across floors: the shortest of the lifts and escalators the visitor could choose. */
export function walkTo(input: Omit<NearestInput, 'candidates'>, candidate: NearestCandidate): number | null {
  const journey = journeyOf({ ...input, destinationFloorId: candidate.floorId, destinationNode: candidate.doorNodeId, destinationPoint: candidate.point });
  if (!journey?.startNode || !journey.destinationNode) return null;
  const walks = journey.ways.flatMap(way => { const route = routeOfWay(journey, way, input.accessibleOnly); return route.status === 'ok' ? [route.distance] : []; });
  return walks.length ? Math.min(...walks) : null;
}

/** The id of the nearest reachable candidate, or null when no route reaches any. */
export function nearestPlace(input: NearestInput): string | null {
  const shortest = (candidates: readonly NearestCandidate[]) => {
    let best: { id: string; length: number } | null = null;
    for (const candidate of candidates) {
      const length = walkTo(input, candidate);
      if (length !== null && (!best || length < best.length)) best = { id: candidate.id, length };
    }
    return best?.id ?? null;
  };
  return shortest(input.candidates.filter(item => item.floorId === input.startFloorId))
    ?? shortest(input.candidates.filter(item => item.floorId !== input.startFloorId));
}

/**
 * `visitor` is nearestPlace's answer (from the start). `shown` is on the floor on the screen, else on the floor fewest levels away from it,
 * a tie by the shortest walk. Null when no route reaches any candidate.
 */
export function nearestPlaces(input: NearestInput & { shownFloorId: string }): { shown: NearestCandidate; visitor: NearestCandidate } | null {
  const level = (id: string) => input.bundles.find(bundle => bundle.floorData.floor.id === id)?.floorData.floor.level ?? Infinity;
  const floorsAway = (place: NearestCandidate) => place.floorId === input.shownFloorId ? 0 : Math.abs(level(place.floorId) - level(input.shownFloorId));
  const reachable = input.candidates.flatMap(place => { const length = walkTo(input, place); return length === null ? [] : [{ place, length }]; });
  if (!reachable.length) return null;
  const elsewhere = (place: NearestCandidate) => place.floorId === input.startFloorId ? 0 : 1;
  return {
    shown: [...reachable].sort((a, b) => floorsAway(a.place) - floorsAway(b.place) || a.length - b.length)[0].place,
    visitor: [...reachable].sort((a, b) => elsewhere(a.place) - elsewhere(b.place) || a.length - b.length)[0].place,
  };
}
