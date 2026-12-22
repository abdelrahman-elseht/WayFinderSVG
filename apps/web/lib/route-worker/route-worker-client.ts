// Owns: the page side of the route worker (D032): starting the worker, getting each floor graph into it once, checking that its copy equals
// the page's graph (same fingerprint), posting speculative jobs and priming ../route-prep.ts caches with what comes back.
// Does not own: the computation (route-worker-core.ts), the caches' shape (../route-prep.ts) or when speculation runs (WayfindingApp.tsx).
// Browser only. Every failure (no Worker, load error, graph mismatch, worker crash) ends in `onUnavailable`, and the caller then runs the
// same work on the main thread, so the worker can only make things faster, never different.
import type { FloorBundle, NavigationGraph } from '@wayfinding/map-engine';
import { graphFingerprint } from '@wayfinding/routing';
import { multiFloorNavigation, routeGraphForTransition } from '../multi-floor-navigation';
import { routeEnds, type RouteEnds } from '../point-graph';
import { primeRoute, primeSmoothedPart, speculationFloorIds, type RouteOptions } from '../route-prep';
import { unsafeGeometryFor, type RouteJob, type SpeculatedRoute, type WorkerRequest, type WorkerResponse } from './route-worker-core';

type Waiter = (response: Extract<WorkerResponse, { type: 'loaded' | 'load-failed' }>) => void;
const stats = { graphsLoaded: 0, jobsDone: 0, jobsFailed: 0, mismatches: 0 };
if (typeof window !== 'undefined') (window as unknown as { __routeWorkerStats?: typeof stats }).__routeWorkerStats = stats;

let worker: Worker | null | undefined; // undefined: not started, null: unavailable
const waiters = new Map<string, Waiter[]>();
const jobs = new Map<number, { onRoute(result: SpeculatedRoute): void; onDone(): void; onFail(): void }>();
const verified = new WeakMap<NavigationGraph, Promise<boolean>>();
let nextJobId = 0;

function fail() {
  worker?.terminate();
  worker = null;
  for (const list of waiters.values()) list.forEach(waiter => waiter({ type: 'load-failed', floorId: '', url: '' }));
  waiters.clear();
  for (const job of jobs.values()) job.onFail();
  jobs.clear();
}

function ensureWorker(): Worker | null {
  if (worker !== undefined) return worker;
  if (typeof Worker === 'undefined') { worker = null; return null; }
  try {
    const created = new Worker(new URL('./route-worker.ts', import.meta.url));
    created.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const message = event.data;
      if (message.type === 'loaded' || message.type === 'load-failed') {
        const key = `${message.floorId}|${message.url}`;
        const list = waiters.get(key);
        waiters.delete(key);
        list?.forEach(waiter => waiter(message));
      } else {
        const job = jobs.get(message.id);
        if (message.type === 'route') job?.onRoute(message.result);
        else {
          jobs.delete(message.id);
          if (message.type === 'job-done') { stats.jobsDone++; job?.onDone(); }
          else { stats.jobsFailed++; job?.onFail(); }
        }
      }
    };
    created.onerror = fail;
    worker = created;
  } catch { worker = null; }
  return worker;
}
const send = (message: WorkerRequest) => worker?.postMessage(message);

/**
 * Gets this floor's graph into the worker (once per graph object) and resolves true when the worker's copy has the same fingerprint as `graph`.
 * The worker fetches `url` itself.
 */
export function warmRouteWorkerGraph(floorId: string, url: string, graph: NavigationGraph): Promise<boolean> {
  const known = verified.get(graph);
  if (known) return known;
  const created = ensureWorker();
  const result = !created ? Promise.resolve(false) : new Promise<boolean>(resolve => {
    const key = `${floorId}|${url}`;
    waiters.set(key, [...(waiters.get(key) ?? []), response => {
      if (response.type !== 'loaded') { resolve(false); return; }
      // About 1-3 ms per floor, so it runs right here: queued behind idle warm-ups it could delay the first job past the visitor's tap.
      const same = graphFingerprint(graph) === response.fingerprint;
      if (same) stats.graphsLoaded++; else stats.mismatches++;
      resolve(same);
    }]);
    send({ type: 'load', floorId, url });
  });
  verified.set(graph, result);
  return result;
}

// The worker's start-up (fetch and parse of three floors, smoother builds) uses another core while the page is still settling; a visitor's first taps
// (a floor change right after load) measured about 55 ms slower with it, so the background warm-up starts later. A selected room does not wait for it.
const BACKGROUND_WARM_DELAY_MS = 1500;
let backgroundWarmFrom = 0;
/** Warms a floor graph in the worker some time after the page became ready. */
export function warmRouteWorkerGraphInBackground(floorId: string, url: string, graph: NavigationGraph): void {
  if (typeof window === 'undefined') return;
  backgroundWarmFrom ||= performance.now();
  window.setTimeout(() => { void warmRouteWorkerGraph(floorId, url, graph); }, Math.max(0, backgroundWarmFrom + BACKGROUND_WARM_DELAY_MS - performance.now()));
}

export interface WorkerSpeculation extends RouteEnds {
  bundles: readonly FloorBundle[];
  startFloorId: string; destinationFloorId: string; accessibleOnly: boolean;
  floorUrl(floorId: string): string;
}

/**
 * Routes, smooths and warms one selected room in the worker and primes the main-thread caches with the results.
 * Returns a cancel function, or null when no worker exists (run the work on this thread). If the worker fails later, `onUnavailable` runs once.
 */
export function speculateInWorker(input: WorkerSpeculation, onUnavailable: () => void): (() => void) | null {
  if (!ensureWorker()) return null;
  const { bundles, startFloorId, destinationFloorId, startNode, destinationNode, startPoint, destinationPoint, accessibleOnly } = input;
  const floorIds = speculationFloorIds(bundles.map(bundle => bundle.floorData.floor.id), startFloorId, destinationFloorId);
  const routeBundles = floorIds.flatMap(id => bundles.filter(bundle => bundle.floorData.floor.id === id));
  if (routeBundles.length !== floorIds.length || (startFloorId !== destinationFloorId && routeBundles.length < 2)) return null;
  let cancelled = false;
  let id = 0;
  const unavailable = () => { if (!cancelled) { cancelled = true; onUnavailable(); } };
  const options: RouteOptions = { accessibleOnly, unsafeGeometry: unsafeGeometryFor(startFloorId, destinationFloorId) };
  const graphOf = (floorId: string) => routeBundles.find(bundle => bundle.floorData.floor.id === floorId)!.graph;
  let ends: ReturnType<typeof routeEnds> | undefined;
  const prime = (result: SpeculatedRoute) => {
    if (cancelled) return;
    ends ??= routeEnds(result.transitionId === null ? graphOf(startFloorId) : multiFloorNavigation(routeBundles as FloorBundle[]), input);
    const routeGraph = result.transitionId === null ? ends.graph : routeGraphForTransition(ends.graph, result.transitionId);
    const route = primeRoute(routeGraph, ends.startNode, ends.destinationNode, options, result.route);
    if (route.status !== 'ok') return;
    for (const part of result.parts) primeSmoothedPart(graphOf(part.floorId), route, part.key, part.visual);
  };
  void Promise.all(routeBundles.map(bundle => warmRouteWorkerGraph(bundle.floorData.floor.id, input.floorUrl(bundle.floorData.floor.id), bundle.graph))).then(loaded => {
    if (cancelled) return;
    if (!loaded.every(Boolean) || !worker) { unavailable(); return; }
    id = ++nextJobId;
    const job: RouteJob = { id, floorIds, startFloorId, destinationFloorId, startNode, destinationNode, startPoint, destinationPoint, accessibleOnly };
    jobs.set(id, { onRoute: prime, onDone: () => {}, onFail: unavailable });
    send({ type: 'job', job });
  });
  return () => {
    if (cancelled) return;
    cancelled = true;
    if (id && jobs.delete(id)) send({ type: 'cancel' });
  };
}
