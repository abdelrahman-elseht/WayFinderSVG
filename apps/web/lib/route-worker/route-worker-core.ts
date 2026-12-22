// Owns: the route computation the kiosk runs off the main thread: message protocol, the per-floor graph store, and the speculative job
// (route, transition choices, smoothed parts) as a generator of small units. Pure: no DOM, no Worker globals, so the same module runs
// inside the Web Worker (route-worker.ts), in vitest, and as the reference for the parity test.
// Does not own: creating the Worker or priming the main-thread caches (route-worker-client.ts), routing/smoothing maths (packages/routing),
// the cache that main-thread code reads (../route-prep.ts).
// The job mirrors speculationSteps in ../route-prep.ts step for step, with the same graph construction and cache keys, so a worker result is
// the result the main thread would have computed.
import type { NavigationGraph, RouteResult } from '@wayfinding/map-engine';
import { findRoute, graphFingerprint } from '@wayfinding/routing';
import { routeProtectedPoints, type VisualRoute } from '../../../../packages/routing/src/visual-route';
import { routePlaybackPlan } from '../../components/routePlayback';
import type { RoutingClosure } from '../../../../packages/routing/src/apply-closures';
import { closedAreasOn, journeyOf } from '../journey';
import type { VerticalType } from '../multi-floor-navigation';
import type { RouteEnds } from '../point-graph';
import { partCacheKey } from '../route-prep';
import { routeSmootherFor } from '../route-smoother-cache';

/** Points travel with their stored links and closures as published; the worker applies both itself, on its raw floor graphs, with the page's function. */
export interface RouteJob extends RouteEnds {
  id: number;
  /** Floors the route may use, in the main thread's bundle order (fixes merged-graph edge order), with the level that orders escalator directions. */
  floors: { id: string; level: number }[];
  closures?: readonly RoutingClosure[];
  startFloorId: string; destinationFloorId: string;
  accessibleOnly: boolean;
}
export interface SpeculatedPart { floorId: string; key: string; visual: VisualRoute }
/** One routed way of the journey: `transitionId` is null for a same-floor route. */
export interface SpeculatedRoute { transitionId: VerticalType | null; route: RouteResult; parts: SpeculatedPart[] }

export type WorkerRequest =
  | { type: 'load'; floorId: string; url: string }
  | { type: 'job'; job: RouteJob }
  | { type: 'cancel' };
export type WorkerResponse =
  | { type: 'loaded'; floorId: string; url: string; fingerprint: string }
  | { type: 'load-failed'; floorId: string; url: string }
  | { type: 'route'; id: number; result: SpeculatedRoute }
  | { type: 'job-done'; id: number }
  | { type: 'job-failed'; id: number };

/**
 * The speculative work as small units (one per yield). `emit` receives each finished route with its smoothed parts.
 * Unit order and graph choices match speculationSteps.
 */
export function* speculate(graphs: ReadonlyMap<string, NavigationGraph>, job: RouteJob, emit: (result: SpeculatedRoute) => void): Generator<void> {
  const bundles = job.floors.flatMap(floor => graphs.has(floor.id) ? [{ floorData: { floor }, graph: graphs.get(floor.id)! }] : []);
  const journey = journeyOf({ ...job, bundles });
  if (!journey) return;
  yield;
  for (const { transitionId, graph } of journey.ways) {
    const route = findRoute(graph, journey.startNode, journey.destinationNode, { accessibleOnly: job.accessibleOnly, unsafeGeometry: journey.unsafeGeometry });
    yield;
    const parts: SpeculatedPart[] = [];
    for (const part of route.status === 'ok' ? routePlaybackPlan(graph, route) : []) {
      const floorGraph = graphs.get(part.floorId);
      if (floorGraph) {
        const blockedAreas = closedAreasOn(job.closures, part.floorId);
        const visual = routeSmootherFor(floorGraph, part.floorId)(part.points, { protectedPoints: routeProtectedPoints(floorGraph, route), blockedAreas });
        parts.push({ floorId: part.floorId, key: partCacheKey(part, blockedAreas), visual });
      }
      yield;
    }
    emit({ transitionId, route, parts });
  }
}

const yieldToEvents = () => new Promise<void>(resolve => setTimeout(resolve, 0));

/** Message handling for one worker: graph store plus the single active job (a newer job or `cancel` replaces it between units). */
export function createRouteWorkerCore(post: (message: WorkerResponse) => void, fetchGraph: (url: string) => Promise<NavigationGraph>) {
  const graphs = new Map<string, NavigationGraph>();
  const urls = new Map<string, string>();
  const fingerprints = new Map<string, string>();
  let active = 0;

  async function load(floorId: string, url: string) {
    if (urls.get(floorId) !== url) {
      try {
        graphs.set(floorId, await fetchGraph(url));
        urls.set(floorId, url);
        fingerprints.set(floorId, graphFingerprint(graphs.get(floorId)!));
      } catch { post({ type: 'load-failed', floorId, url }); return; }
    }
    post({ type: 'loaded', floorId, url, fingerprint: fingerprints.get(floorId)! });
    // Build the floor's smoother right away (the costly part of the first smoothing), after the reply.
    await yieldToEvents();
    const graph = graphs.get(floorId);
    if (graph && urls.get(floorId) === url) routeSmootherFor(graph, floorId);
  }

  async function run(job: RouteJob) {
    active = job.id;
    try {
      const units = speculate(graphs, job, result => { if (active === job.id) post({ type: 'route', id: job.id, result }); });
      for (;;) {
        if (active !== job.id) return;
        if (units.next().done) break;
        await yieldToEvents(); // lets a newer job or cancel message in
      }
      if (active === job.id) post({ type: 'job-done', id: job.id });
    } catch { if (active === job.id) post({ type: 'job-failed', id: job.id }); }
  }

  return {
    handle(message: WorkerRequest) {
      if (message.type === 'load') void load(message.floorId, message.url);
      else if (message.type === 'job') void run(message.job);
      else active = 0;
    },
    graphs,
  };
}
