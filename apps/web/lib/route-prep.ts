// Owns: the route results and smoothed route parts the kiosk shares between the real route path (WayfindingApp.tsx) and speculative
// preparation, plus the speculative job itself: once a destination room is selected (not yet "Go there"), route it from the current start in
// small steps, smooth its parts and warm the other floor, so pressing "Go there" only finds results in these caches.
// Does not own: routing and smoothing maths (packages/routing), what is shown (WayfindingApp.tsx never reads speculation, only the same caches),
// idle scheduling (idle-queue.ts) or the floor warm-up (components/map-render/floorWarmup.ts).
// Both paths call the same functions with the same graph objects, so a speculative result IS the real result (same object), never a second computation.
import type { FloorBundle, NavigationGraph, Point, RouteResult } from '@wayfinding/map-engine';
import { findRoute } from '@wayfinding/routing';
import { routeProtectedPoints, type VisualRoute } from '../../../packages/routing/src/visual-route';
import { routePlaybackPlan, type RoutePlaybackPart } from '../components/routePlayback';
import { closedAreasOn, journeyOf, type Journey, type JourneyInput, type JourneyWay } from './journey';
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
export const partCacheKey = (part: RoutePlaybackPart, blockedAreas?: Point[][]) => `${part.floorId}|${JSON.stringify(part.points)}${blockedAreas ? `|${JSON.stringify(blockedAreas)}` : ''}`;
export function smoothPartCached(graph: NavigationGraph, part: RoutePlaybackPart, okRoute: RouteResult, blockedAreas?: Point[][]): VisualRoute {
  const key = partCacheKey(part, blockedAreas);
  const hit = smoothed.get(okRoute)?.get(key);
  if (hit && hit.graph === graph) return hit.visual;
  const visual = routeSmootherFor(graph, part.floorId)(part.points, { protectedPoints: okRoute.status === 'ok' ? routeProtectedPoints(graph, okRoute) : NO_POINTS, blockedAreas });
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

/** The route of one way of a journey, from the caches above. */
export const routeOfWay = (journey: Journey, way: JourneyWay, accessibleOnly: boolean): RouteResult =>
  findRouteCached(way.graph, journey.startNode, journey.destinationNode, { accessibleOnly, unsafeGeometry: journey.unsafeGeometry });

export interface SpeculationInput extends JourneyInput { bundles: readonly FloorBundle[]; accessibleOnly: boolean }

/**
 * The speculative work as small units (one per yield): the journey's graphs, then per way (one on a single floor, one per transition option across
 * floors) its route and each smoothed part. Pure: only fills the caches above, on the same graph objects WayfindingApp gets from journeyOf.
 */
export function* speculationSteps(input: SpeculationInput): Generator<void> {
  const journey = journeyOf(input);
  if (!journey?.startNode || !journey.destinationNode) return;
  yield;
  for (const way of journey.ways) {
    const route = routeOfWay(journey, way, input.accessibleOnly);
    yield;
    if (route.status !== 'ok') continue;
    for (const part of routePlaybackPlan(way.graph, route)) {
      const bundle = input.bundles.find(item => item.floorData.floor.id === part.floorId);
      if (bundle) smoothPartCached(bundle.graph, part, route, closedAreasOn(input.closures, part.floorId));
      yield;
    }
  }
}
