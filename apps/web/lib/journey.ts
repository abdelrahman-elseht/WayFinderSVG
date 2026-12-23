// Owns: the graphs one journey is routed on (D094): the start's floor alone, or the two floors joined, once per way of changing floor ("lift",
// "escalator"), with the ends' points attached and the closures in force applied. Everything that routes asks here (the page, its preparation in
// idle time, the route worker, "nearest", similar places, the CMS), so none can send a visitor through a closure or disagree with another.
// Every step is memoised per graph object: the same journey asked again gets the same graph objects, and other closures or points get other objects, so
// a route kept for a graph (route-prep.ts) can never be read under closures it was not computed for.
// Does not own: each step (multi-floor-navigation.ts, point-graph.ts, packages/routing/src/apply-closures.ts) or running the search (route-prep.ts).
import type { NavigationGraph, Point } from '@wayfinding/map-engine';
import { applyClosures, type RoutingClosure } from '../../../packages/routing/src/apply-closures';
import { multiFloorNavigation, routeGraphForTransition, verticalLinks, type JoinableFloor, type VerticalType } from './multi-floor-navigation';
import { routeEnds, type RouteEnds } from './point-graph';

export interface JourneyInput extends RouteEnds {
  bundles: readonly JoinableFloor[];
  /** A joined graph made elsewhere (tests); otherwise the two floors are joined here. */
  suppliedRouteGraph?: NavigationGraph;
  startFloorId: string; destinationFloorId: string;
  closures?: readonly RoutingClosure[];
  /** The wheelchair rule: between floors the lift is the only way, even when it is closed or not mapped (the route then fails and says so). */
  liftOnly?: boolean;
}
/** `transitionId` is the visitor's choice between floors; null on one floor, or when nothing joins the two. */
export interface JourneyWay { transitionId: VerticalType | null; graph: NavigationGraph }
export interface Journey { startNode: string | null; destinationNode: string | null; unsafeGeometry: boolean; ways: JourneyWay[] }

/** Floors a route may use, in the given order, which fixes the joined graph's edge order: the page and the worker must agree. */
export const journeyFloors = <T extends JoinableFloor>(bundles: readonly T[], startFloorId: string, destinationFloorId: string): T[] =>
  bundles.filter(({ floorData: { floor } }) => floor.id === startFloorId || floor.id === destinationFloorId);

/** Admin-edited GF and 01 paths may cross wall evidence; floor 02 routes use the strict check. */
export const unsafeGeometryFor = (startFloorId: string, destinationFloorId: string) => startFloorId !== '02' && destinationFloorId !== '02';

/** Null while a floor it needs is not loaded. */
export function journeyOf(input: JourneyInput): Journey | null {
  const { bundles, suppliedRouteGraph, startFloorId, destinationFloorId, closures } = input;
  const sameFloor = startFloorId === destinationFloorId;
  const floors = journeyFloors(bundles, startFloorId, destinationFloorId);
  const base = sameFloor ? floors[0]?.graph : suppliedRouteGraph ?? (floors.length > 1 ? multiFloorNavigation(floors) : undefined);
  if (!base) return null;
  const { graph, startNode, destinationNode } = routeEnds(base, input);
  const open = applyClosures(graph, closures);
  const linked: VerticalType[] = sameFloor ? [] : [...new Set(verticalLinks(open, startFloorId, destinationFloorId).map(edge => edge.pathType))];
  // Never the escalator instead: a closed or missing lift stays a lift way without a link.
  const types: VerticalType[] = input.liftOnly && !sameFloor && verticalLinks(base, startFloorId, destinationFloorId).length ? ['elevator'] : linked;
  return {
    startNode, destinationNode, unsafeGeometry: unsafeGeometryFor(startFloorId, destinationFloorId),
    // Two floors that no lift or escalator joins still give one way, without a link, so the visitor is told there is no route.
    ways: !types.length ? [{ transitionId: null, graph: open }] : types.map(type => ({ transitionId: type, graph: routeGraphForTransition(open, startFloorId, destinationFloorId, type) })),
  };
}

/** Closed areas of one floor, which the smoothed line must keep out of too. Undefined when there are none. */
export function closedAreasOn(closures: readonly RoutingClosure[] | undefined, floorId: string): Point[][] | undefined {
  const areas = closures?.flatMap(item => item.kind === 'corridor' && item.floorId === floorId ? [item.area] : []);
  return areas?.length ? areas : undefined;
}
