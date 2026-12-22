// Owns: the quick buttons' answer to "which place of this kind is nearest?" (T501, feature 5, D093). A place on the start's floor wins; otherwise the
// reachable place on another floor with the shortest walk (P5: lifts and escalators cost 0, so plain distance would send people upstairs).
// Every candidate is routed on the very graph, with the very options, that "Go here" uses (WayfindingApp.tsx, route-prep.ts), so the answer and the
// route that is then drawn agree, and the results are already cached.
// Does not own: which places are candidates or blocked (quick-places.ts) or showing the route.
import type { FloorBundle, NavigationGraph } from '@wayfinding/map-engine';
import { multiFloorNavigation, reviewedLiftPair, routeGraphForTransition } from './multi-floor-navigation';
import { routeEnds, type RouteEnds } from './point-graph';
import { findRouteCached, verticalTransitionOptions } from './route-prep';

export interface NearestCandidate { id: string; floorId: string; doorNodeId: string | null; point?: RouteEnds['destinationPoint'] }
export interface NearestInput {
  candidates: readonly NearestCandidate[]; bundles: readonly FloorBundle[]; suppliedRouteGraph?: NavigationGraph;
  startFloorId: string; startNode: string | null; startPoint?: RouteEnds['startPoint']; accessibleOnly: boolean;
}

/** The walk to one candidate, or null when no route reaches it. Across floors: the shortest of the lifts and escalators the visitor could choose. */
export function walkTo(input: NearestInput, candidate: NearestCandidate): number | null {
  const { bundles, startFloorId, startNode, startPoint, accessibleOnly } = input;
  const ends: RouteEnds = { startNode, startPoint, destinationNode: candidate.doorNodeId, destinationPoint: candidate.point };
  const options = { accessibleOnly, unsafeGeometry: startFloorId !== '02' && candidate.floorId !== '02' };
  const walk = (graph: NavigationGraph, from: string | null, to: string | null) => {
    const route = findRouteCached(graph, from, to, options);
    return route.status === 'ok' ? route.distance : null;
  };
  if (candidate.floorId === startFloorId) {
    const floor = bundles.find(bundle => bundle.floorData.floor.id === startFloorId)?.graph;
    if (!floor) return null;
    const { graph, startNode: from, destinationNode: to } = routeEnds(floor, ends);
    return from && to ? walk(graph, from, to) : null;
  }
  const liftPair = reviewedLiftPair(startFloorId, candidate.floorId);
  const routeBundles = liftPair ? bundles.filter(bundle => [startFloorId, candidate.floorId].includes(bundle.floorData.floor.id)) : bundles;
  const joined = input.suppliedRouteGraph ?? (routeBundles.length > 1 ? multiFloorNavigation(routeBundles as FloorBundle[]) : undefined);
  if (!joined) return null;
  const { graph, startNode: from, destinationNode: to } = routeEnds(joined, ends);
  if (!from || !to) return null;
  const walks = verticalTransitionOptions(graph, startFloorId, candidate.floorId, liftPair)
    .map(option => walk(routeGraphForTransition(graph, option.transitionId), from, to)).filter(length => length !== null);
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
