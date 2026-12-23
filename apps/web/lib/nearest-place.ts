// Owns: which of several places a quick button can offer, by the length of the route the app would draw from the start (through any lift or escalator the app would offer):
// `shown` is on the floor on the screen, else the floor nearest to it (a tie by the shortest way); `visitor` is on the start's floor, else the shortest way of all.
// Does not own: which places are candidates (quick-places.ts), the route search (route-prep.ts) or the lift/escalator question (WayfindingApp.tsx).
// Tests: tests/unit/nearest-place.test.ts
import type { FloorBundle, NavigationGraph, Room } from '@wayfinding/map-engine';
import { findRouteCached, verticalTransitionOptions } from './route-prep';
import { multiFloorNavigation, reviewedLiftPair, routeGraphForTransition } from './multi-floor-navigation';

export type NearPlace = Pick<Room, 'id' | 'floorId' | 'doorNodeId'>;

export function nearestPlaces<T extends NearPlace>({ bundles, suppliedRouteGraph, startFloorId, shownFloorId, startNode, places, accessibleOnly }: {
  /** The start's floor, the shown floor and every candidate's floor. */ bundles: readonly FloorBundle[]; suppliedRouteGraph?: NavigationGraph;
  startFloorId: string; /** The floor on the screen. */ shownFloorId: string; startNode: string | null; places: readonly T[]; accessibleOnly: boolean;
}): { shown: T; visitor: T } | null {
  if (!startNode) return null;
  const bundle = (id: string) => bundles.find(item => item.floorData.floor.id === id);
  const distance = (place: T): number => {
    if (!place.doorNodeId) return Infinity;
    const unsafeGeometry = startFloorId !== '02' && place.floorId !== '02';
    const length = (graph: NavigationGraph) => {
      const route = findRouteCached(graph, startNode, place.doorNodeId, { accessibleOnly, unsafeGeometry });
      return route.status === 'ok' ? route.distance : Infinity;
    };
    const start = bundle(startFloorId);
    if (place.floorId === startFloorId) return start ? length(start.graph) : Infinity;
    const pair = reviewedLiftPair(startFloorId, place.floorId);
    const end = bundle(place.floorId);
    const graph = suppliedRouteGraph ?? (start && end ? multiFloorNavigation(pair ? bundles.filter(item => item === start || item === end) : [...bundles]) : undefined);
    if (!graph) return Infinity;
    return Math.min(Infinity, ...verticalTransitionOptions(graph, startFloorId, place.floorId, pair).map(option => length(routeGraphForTransition(graph, option.transitionId))));
  };
  const level = (id: string) => bundle(id)?.floorData.floor.level ?? Infinity;
  const floorsAway = (place: T) => place.floorId === shownFloorId ? 0 : Math.abs(level(place.floorId) - level(shownFloorId));
  const reachable = places.map(place => ({ place, length: distance(place) })).filter(item => item.length < Infinity);
  if (!reachable.length) return null;
  const elsewhere = (place: T) => place.floorId === startFloorId ? 0 : 1;
  const shown = [...reachable].sort((a, b) => floorsAway(a.place) - floorsAway(b.place) || a.length - b.length)[0].place;
  const visitor = [...reachable].sort((a, b) => elsewhere(a.place) - elsewhere(b.place) || a.length - b.length)[0].place;
  return { shown, visitor };
}
