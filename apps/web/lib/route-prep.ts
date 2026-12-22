// Owns: the route results and smoothed route parts the kiosk shares between the real route path (WayfindingApp.tsx) and speculative
// preparation, plus the speculative job itself: once a destination room is selected (not yet "Go here"), route it from the current start in
// small steps, smooth its parts and warm the other floor, so pressing "Go here" only finds results in these caches.
// Does not own: routing and smoothing maths (packages/routing), what is shown (WayfindingApp.tsx never reads speculation, only the same caches),
// idle scheduling (idle-queue.ts) or the floor warm-up (components/map-render/floorWarmup.ts).
// Both paths call the same functions with the same graph objects, so a speculative result IS the real result (same object), never a second computation.
import type { FloorBundle, NavigationGraph, RouteResult } from '@wayfinding/map-engine';
import { findRoute } from '@wayfinding/routing';
import { routeProtectedPoints, type VisualRoute } from '../../../packages/routing/src/visual-route';
import { routePlaybackPlan, type RoutePlaybackPart } from '../components/routePlayback';
import { multiFloorNavigation, reviewedLiftPair, routeGraphForTransition } from './multi-floor-navigation';
import { routeEnds, type RouteEnds } from './point-graph';
import { routeSmootherFor } from './route-smoother-cache';

export interface RouteOptions { accessibleOnly: boolean; unsafeGeometry: boolean }

// Route results per graph object (graphs are immutable per loaded bundle).
const routeResults = new WeakMap<NavigationGraph, Map<string, RouteResult>>();
export function findRouteCached(graph: NavigationGraph, start: string | null, end: string | null, options: RouteOptions): RouteResult {
  let byKey = routeResults.get(graph);
  if (!byKey) { byKey = new Map(); routeResults.set(graph, byKey); }
  const key = `${start}|${end}|${options.accessibleOnly}|${options.unsafeGeometry}`;
  let result = byKey.get(key);
  if (!result) { result = findRoute(graph, start, end, options); byKey.set(key, result); }
  return result;
}
export const hasCachedRoute = (graph: NavigationGraph, start: string | null, end: string | null, options: RouteOptions) =>
  routeResults.get(graph)?.has(`${start}|${end}|${options.accessibleOnly}|${options.unsafeGeometry}`) ?? false;

// Smoothed parts per route result: the transition dialog, the chosen route and speculation share one object (see findRouteCached).
const smoothed = new WeakMap<RouteResult, Map<string, { graph: NavigationGraph; visual: VisualRoute }>>();
const NO_POINTS: [number, number][] = [];
/** The smoothed-part cache key; the route worker computes it too, so a part smoothed there is found here. */
export const partCacheKey = (part: RoutePlaybackPart) => `${part.floorId}|${JSON.stringify(part.points)}`;
export function smoothPartCached(graph: NavigationGraph, part: RoutePlaybackPart, okRoute: RouteResult): VisualRoute {
  const key = partCacheKey(part);
  const hit = smoothed.get(okRoute)?.get(key);
  if (hit && hit.graph === graph) return hit.visual;
  const visual = routeSmootherFor(graph, part.floorId)(part.points, { protectedPoints: okRoute.status === 'ok' ? routeProtectedPoints(graph, okRoute) : NO_POINTS });
  let byKey = smoothed.get(okRoute);
  if (!byKey) { byKey = new Map(); smoothed.set(okRoute, byKey); }
  byKey.set(key, { graph, visual });
  return visual;
}
export const hasSmoothedPart = (part: RoutePlaybackPart, okRoute: RouteResult, graph: NavigationGraph) => smoothed.get(okRoute)?.get(partCacheKey(part))?.graph === graph;

/**
 * Route-worker results enter the caches above (the worker's graphs are verified equal to these graph objects, route-worker-client.ts).
 * A result the main thread already holds wins, so smoothed parts stay keyed on the one RouteResult object everybody reads.
 */
export function primeRoute(graph: NavigationGraph, start: string | null, end: string | null, options: RouteOptions, result: RouteResult): RouteResult {
  let byKey = routeResults.get(graph);
  if (!byKey) { byKey = new Map(); routeResults.set(graph, byKey); }
  const key = `${start}|${end}|${options.accessibleOnly}|${options.unsafeGeometry}`;
  const existing = byKey.get(key);
  if (existing) return existing;
  byKey.set(key, result);
  return result;
}
export function primeSmoothedPart(graph: NavigationGraph, okRoute: RouteResult, key: string, visual: VisualRoute): void {
  let byKey = smoothed.get(okRoute);
  if (!byKey) { byKey = new Map(); smoothed.set(okRoute, byKey); }
  if (!byKey.has(key)) byKey.set(key, { graph, visual });
}

export interface TransitionOption { transitionId: string; type: 'elevator' | 'escalator'; name: string }
/** The elevator/escalator links a route between two floors may use (the transition dialog's options, before availability is known). */
export function verticalTransitionOptions(routeGraph: NavigationGraph, startFloorId: string, destinationFloorId: string, liftPair: string | undefined): TransitionOption[] {
  const nodes = new Map(routeGraph.nodes.map(node => [node.id, node]));
  const options = new Map<string, TransitionOption>();
  for (const edge of routeGraph.edges) {
    if (!edge.id.startsWith('vertical-') || (edge.pathType !== 'elevator' && edge.pathType !== 'escalator')) continue;
    const from = nodes.get(edge.from);
    const to = nodes.get(edge.to);
    if (!from || !to || from.floorId === to.floorId
      || ![from.floorId, to.floorId].includes(startFloorId)
      || ![from.floorId, to.floorId].includes(destinationFloorId)) continue;
    const transitionId = edge.id.slice('vertical-'.length);
    if (liftPair && transitionId !== liftPair) continue;
    if (!transitionId || options.has(transitionId)) continue;
    const landing = to.floorId === '02' ? to : from;
    options.set(transitionId, { transitionId, type: edge.pathType, name: landing.transitionName ?? to.transitionName ?? '' });
  }
  return [...options.values()];
}

export interface SpeculationInput extends RouteEnds {
  bundles: readonly FloorBundle[]; suppliedRouteGraph?: NavigationGraph;
  startFloorId: string; destinationFloorId: string; accessibleOnly: boolean;
}

/**
 * The speculative work as small units (one per yield): the same-floor route, or the merged graph, then per transition option its route
 * and each smoothed part. Pure: only fills the caches above. Cross-floor pieces use the same graph objects WayfindingApp derives.
 */
export function* speculationSteps(input: SpeculationInput): Generator<void> {
  const { bundles, startFloorId, destinationFloorId, accessibleOnly } = input;
  const options: RouteOptions = { accessibleOnly, unsafeGeometry: startFloorId !== '02' && destinationFloorId !== '02' };
  const crossFloor = startFloorId !== destinationFloorId;
  const smoothParts = function* (graph: NavigationGraph, route: RouteResult) {
    if (route.status !== 'ok') return;
    for (const part of routePlaybackPlan(graph, route)) {
      const bundle = bundles.find(item => item.floorData.floor.id === part.floorId);
      if (bundle) smoothPartCached(bundle.graph, part, route);
      yield;
    }
  };
  if (!crossFloor) {
    const floorGraph = bundles.find(bundle => bundle.floorData.floor.id === startFloorId)?.graph;
    if (!floorGraph) return;
    const { graph, startNode, destinationNode } = routeEnds(floorGraph, input);
    if (!startNode || !destinationNode) return;
    const route = findRouteCached(graph, startNode, destinationNode, options);
    yield;
    yield* smoothParts(graph, route);
    return;
  }
  const liftPair = reviewedLiftPair(startFloorId, destinationFloorId);
  const routeBundles = liftPair ? bundles.filter(bundle => [startFloorId, destinationFloorId].includes(bundle.floorData.floor.id)) : [...bundles];
  const joinedFloors = input.suppliedRouteGraph ?? (routeBundles.length > 1 ? multiFloorNavigation(routeBundles as FloorBundle[]) : undefined);
  if (!joinedFloors) return;
  const { graph: routeGraph, startNode, destinationNode } = routeEnds(joinedFloors, input);
  if (!startNode || !destinationNode) return;
  yield;
  const ids = routeGraph.edges.filter(edge => edge.id.startsWith('vertical-')).map(edge => edge.id.slice('vertical-'.length));
  for (const id of new Set(ids)) routeGraphForTransition(routeGraph, id);
  yield;
  for (const option of verticalTransitionOptions(routeGraph, startFloorId, destinationFloorId, liftPair)) {
    const graph = routeGraphForTransition(routeGraph, option.transitionId);
    const route = findRouteCached(graph, startNode, destinationNode, options);
    yield;
    yield* smoothParts(graph, route);
  }
}

/** The floors a speculative route reads, in bundle order (the order fixes the merged graph, so main thread and worker must agree). */
export function speculationFloorIds(loadedFloorIds: readonly string[], startFloorId: string, destinationFloorId: string): string[] {
  if (startFloorId === destinationFloorId) return [startFloorId];
  return reviewedLiftPair(startFloorId, destinationFloorId)
    ? loadedFloorIds.filter(id => id === startFloorId || id === destinationFloorId)
    : [...loadedFloorIds];
}
