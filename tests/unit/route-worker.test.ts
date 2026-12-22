// Covers apps/web/lib/route-worker (D032): the worker core run in-process on structured-cloned copies of the real GF/01/02 graphs (as the
// worker holds them) returns exactly what the main-thread path computes, for 200 same-floor and 200 cross-floor pairs, survives a
// structured-clone round trip of every message, honours cancel, and primes the main-thread caches so the real path reads the worker's objects.
import { describe, expect, it } from 'vitest';
import { createMapRegistry, type FloorBundle, type NavigationGraph, type Point } from '@wayfinding/map-engine';
import { lineTouchesArea } from '../../packages/routing/src/apply-closures';
import { findRoute, graphFingerprint } from '@wayfinding/routing';
import { createRouteSmoother, routeProtectedPoints } from '../../packages/routing/src/visual-route';
import { routePlaybackPlan } from '../../apps/web/components/routePlayback';
import { closedAreasOn, journeyFloors, journeyOf } from '../../apps/web/lib/journey';
import { findRouteCached, hasSmoothedPart, partCacheKey, primeRoute, primeSmoothedPart, smoothPartCached } from '../../apps/web/lib/route-prep';
import { createRouteWorkerCore, type RouteJob, type SpeculatedRoute, type WorkerResponse } from '../../apps/web/lib/route-worker/route-worker-core';
import floor from '../../data/buildings/B03/GF.json';
import graph from '../../data/buildings/B03/GF.graph.json';
import content from '../../content/B03/GF.json';
import firstFloor from '../../data/buildings/B03/01.json';
import firstGraph from '../../data/buildings/B03/01.graph.json';
import firstContent from '../../content/B03/01.json';
import secondFloor from '../../data/buildings/B03/02.json';
import secondGraph from '../../data/buildings/B03/02.graph.json';
import secondContent from '../../content/B03/02.json';

const IDS = ['GF', '01', '02'] as const;
const registry = createMapRegistry([
  { floorData: floor, graph, contents: content, allowUnsafeGeometry: true },
  { floorData: firstFloor, graph: firstGraph, contents: firstContent, allowUnsafeGeometry: true },
  { floorData: secondFloor, graph: secondGraph, contents: secondContent },
] as never);
const bundles: FloorBundle[] = IDS.map(id => registry.getFloor('B03', id)!);
const bundleOf = (id: string) => bundles.find(bundle => bundle.floorData.floor.id === id)!;
const endpoints = (bundle: FloorBundle) => [...new Set([...bundle.floorData.rooms.map(room => room.doorNodeId), ...bundle.floorData.kiosks.map(kiosk => kiosk.nodeId)].filter((id): id is string => !!id))].sort();

// The worker's copy: structured clones, served by URL like /api/navigation/<floor>.
const copies = new Map(IDS.map(id => [`/api/navigation/${id}`, structuredClone(bundleOf(id).graph)]));
function newCore() {
  const out: WorkerResponse[] = [];
  const waiting: ((message: WorkerResponse) => void)[] = [];
  const core = createRouteWorkerCore(message => {
    const copy = structuredClone(message); // what postMessage delivers
    out.push(copy); waiting.splice(0).forEach(resolve => resolve(copy));
  }, async url => copies.get(url)!);
  const next = (match: (message: WorkerResponse) => boolean) => new Promise<WorkerResponse>(resolve => {
    const found = out.find(match);
    if (found) { resolve(found); return; }
    const listener = (message: WorkerResponse) => { if (match(message)) resolve(message); else waiting.push(listener); };
    waiting.push(listener);
  });
  return { core, out, next };
}

const smoothers = new Map<string, ReturnType<typeof createRouteSmoother>>();
const smootherOf = (id: string) => { if (!smoothers.has(id)) smoothers.set(id, createRouteSmoother(bundleOf(id).graph, { preservePolyline: id === '02' })); return smoothers.get(id)!; };

/** The main-thread computation of the same job, from the page's own graph objects. */
function expectedFor(job: RouteJob): { transitionId: SpeculatedRoute['transitionId']; graph: NavigationGraph; route: ReturnType<typeof findRoute> }[] {
  const { unsafeGeometry, ways } = journeyOf({ ...job, bundles })!;
  return ways.map(({ transitionId, graph: g }) => ({ transitionId, graph: g, route: findRoute(g, job.startNode, job.destinationNode, { accessibleOnly: job.accessibleOnly, unsafeGeometry }) }));
}

function compare(job: RouteJob, results: SpeculatedRoute[]): string[] {
  const problems: string[] = [];
  const expected = expectedFor(job);
  if (results.length !== expected.length) problems.push(`${job.id}: ${results.length} routes, expected ${expected.length}`);
  for (const want of expected) {
    const got = results.find(result => result.transitionId === want.transitionId);
    if (!got) { problems.push(`${job.id}: missing ${want.transitionId}`); continue; }
    if (JSON.stringify(got.route) !== JSON.stringify(want.route)) { problems.push(`${job.id}/${want.transitionId}: route differs`); continue; }
    const plan = want.route.status === 'ok' ? routePlaybackPlan(want.graph, want.route) : [];
    if (got.parts.length !== plan.length) { problems.push(`${job.id}/${want.transitionId}: ${got.parts.length} parts, expected ${plan.length}`); continue; }
    plan.forEach((part, index) => {
      const g = bundleOf(part.floorId).graph;
      const visual = smootherOf(part.floorId)(part.points, { protectedPoints: routeProtectedPoints(g, want.route), blockedAreas: closedAreasOn(job.closures, part.floorId) });
      if (got.parts[index].key !== partCacheKey(part, closedAreasOn(job.closures, part.floorId)) || JSON.stringify(got.parts[index].visual) !== JSON.stringify(visual)) problems.push(`${job.id}/${want.transitionId}: part ${index} differs`);
    });
  }
  return problems;
}

const floorsOf = (start: string, destination: string) => journeyFloors(bundles, start, destination).map(({ floorData: { floor: { id, level } } }) => ({ id, level }));
// Deterministic sample: every k-th (start, destination) pair, mixed accessible flag.
function sampleJobs(): { same: RouteJob[]; cross: RouteJob[] } {
  const same: RouteJob[] = []; const cross: RouteJob[] = [];
  let id = 0;
  const pick = <T,>(list: T[], at: number) => list[(at * 7919) % list.length];
  for (let index = 0; same.length < 200; index++) {
    const floorId = IDS[index % 3]; const nodes = endpoints(bundleOf(floorId));
    const startNode = pick(nodes, index + 1); const destinationNode = pick(nodes, index * 3 + 5);
    if (startNode === destinationNode) continue;
    same.push({ id: ++id, floors: floorsOf(floorId, floorId), startFloorId: floorId, destinationFloorId: floorId, startNode, destinationNode, accessibleOnly: index % 4 === 0 });
  }
  const pairs = IDS.flatMap(a => IDS.filter(b => b !== a).map(b => [a, b] as const));
  for (let index = 0; cross.length < 200; index++) {
    const [start, destination] = pairs[index % pairs.length];
    const startNode = pick(endpoints(bundleOf(start)), index + 2); const destinationNode = pick(endpoints(bundleOf(destination)), index * 5 + 1);
    cross.push({ id: ++id, floors: floorsOf(start, destination), startFloorId: start, destinationFloorId: destination, startNode, destinationNode, accessibleOnly: index % 5 === 0 });
  }
  return { same, cross };
}

describe('route worker core', () => {
  it('loads a floor graph by URL and reports a fingerprint equal to the page graph', async () => {
    const { core, next } = newCore();
    for (const id of IDS) core.handle({ type: 'load', floorId: id, url: `/api/navigation/${id}` });
    for (const id of IDS) {
      const loaded = await next(message => message.type === 'loaded' && message.floorId === id);
      expect(loaded.type === 'loaded' && loaded.fingerprint).toBe(graphFingerprint(bundleOf(id).graph));
    }
  });

  it('reports a failed load', async () => {
    const out: WorkerResponse[] = [];
    const core = createRouteWorkerCore(message => out.push(message), async () => { throw new Error('offline'); });
    core.handle({ type: 'load', floorId: 'GF', url: '/api/navigation/GF' });
    await new Promise(resolve => setTimeout(resolve, 5));
    expect(out).toEqual([{ type: 'load-failed', floorId: 'GF', url: '/api/navigation/GF' }]);
  });

  it('equals the main-thread path for 200 same-floor and 200 cross-floor pairs', async () => {
    const { core, out, next } = newCore();
    for (const id of IDS) { core.handle({ type: 'load', floorId: id, url: `/api/navigation/${id}` }); await next(message => message.type === 'loaded' && message.floorId === id); }
    const { same, cross } = sampleJobs();
    const problems: string[] = []; let okRoutes = 0; let parts = 0;
    for (const job of [...same, ...cross]) {
      out.length = 0;
      core.handle({ type: 'job', job });
      await next(message => message.type === 'job-done' && message.id === job.id);
      const results = out.flatMap(message => message.type === 'route' && message.id === job.id ? [message.result] : []);
      problems.push(...compare(job, results));
      for (const result of results) { if (result.route.status === 'ok') okRoutes++; parts += result.parts.length; }
    }
    expect(same).toHaveLength(200); expect(cross).toHaveLength(200);
    expect(okRoutes).toBeGreaterThan(200); expect(parts).toBeGreaterThan(200);
    expect(problems).toEqual([]);
  }, 600_000);

  it('equals the main-thread path with a lift, an escalator and an area closed, and none of its lines enters the area', async () => {
    const { core, out, next } = newCore();
    for (const id of IDS) { core.handle({ type: 'load', floorId: id, url: `/api/navigation/${id}` }); await next(message => message.type === 'loaded' && message.floorId === id); }
    const area: Point[] = [[1900, 700], [2000, 700], [2000, 760], [1900, 760]];
    const closures = [{ id: 'a', kind: 'lift' as const, transitionId: 'B03-transition-lift-5' }, { id: 'b', kind: 'escalator' as const, transitionId: 'B03-transition-escalator-east' }, { id: 'c', kind: 'corridor' as const, floorId: '01', area }];
    const { same, cross } = sampleJobs();
    const problems: string[] = []; let changed = 0;
    for (const job of [...same.filter((_, i) => i % 5 === 0), ...cross.filter((_, i) => i % 4 === 0)].map(item => ({ ...item, closures }))) {
      out.length = 0;
      core.handle({ type: 'job', job });
      await next(message => message.type === 'job-done' && message.id === job.id);
      const results = out.flatMap(message => message.type === 'route' && message.id === job.id ? [message.result] : []);
      problems.push(...compare(job, results));
      const open = expectedFor({ ...job, closures: undefined });
      for (const result of results) {
        if (JSON.stringify(result.route.edgeIds) !== JSON.stringify(open.find(item => item.transitionId === result.transitionId)?.route.edgeIds)) changed++;
        for (const part of result.parts) if (part.floorId === '01' && lineTouchesArea(part.visual.points, area)) problems.push(`${job.id}: line enters the closed area`);
      }
    }
    expect(problems).toEqual([]);
    expect(changed).toBeGreaterThan(5);
  }, 300_000);

  it('a newer job or a cancel stops the running one between units', async () => {
    const { core, out, next } = newCore();
    for (const id of IDS) { core.handle({ type: 'load', floorId: id, url: `/api/navigation/${id}` }); await next(message => message.type === 'loaded' && message.floorId === id); }
    const { cross } = sampleJobs();
    const [first, second] = cross.filter(job => job.startFloorId === 'GF' && job.destinationFloorId === '01');
    out.length = 0;
    core.handle({ type: 'job', job: first });
    core.handle({ type: 'job', job: second });
    await next(message => message.type === 'job-done' && message.id === second.id);
    expect(out.some(message => 'id' in message && message.id === first.id && message.type === 'job-done')).toBe(false);
    out.length = 0;
    core.handle({ type: 'job', job: first });
    core.handle({ type: 'cancel' });
    await new Promise(resolve => setTimeout(resolve, 200));
    expect(out).toEqual([]);
  }, 60_000);
});

describe('priming the main-thread caches with worker results', () => {
  it('the real path reads the worker route and smoothed parts, equal to computing them here', async () => {
    const { core, out, next } = newCore();
    for (const id of IDS) { core.handle({ type: 'load', floorId: id, url: `/api/navigation/${id}` }); await next(message => message.type === 'loaded' && message.floorId === id); }
    const ground = bundleOf('GF').graph;
    const nodes = endpoints(bundleOf('GF'));
    const job: RouteJob = { id: 9001, floors: floorsOf('GF', 'GF'), startFloorId: 'GF', destinationFloorId: 'GF', startNode: nodes[0], destinationNode: nodes[nodes.length - 1], accessibleOnly: false };
    out.length = 0;
    core.handle({ type: 'job', job });
    await next(message => message.type === 'job-done');
    const result = out.flatMap(message => message.type === 'route' ? [message.result] : [])[0];
    const options = { accessibleOnly: false, unsafeGeometry: true };
    const route = primeRoute(ground, job.startNode, job.destinationNode, options, result.route);
    for (const part of result.parts) primeSmoothedPart(ground, route, part.key, part.visual);
    expect(findRouteCached(ground, job.startNode, job.destinationNode, options)).toBe(route);
    expect(route).toEqual(findRoute(ground, job.startNode, job.destinationNode, options));
    expect(primeRoute(ground, job.startNode, job.destinationNode, options, structuredClone(result.route))).toBe(route); // an existing entry wins
    for (const part of routePlaybackPlan(ground, route)) {
      expect(hasSmoothedPart(part, route, ground)).toBe(true);
      expect(smoothPartCached(ground, part, route)).toEqual(smootherOf(part.floorId)(part.points, { protectedPoints: routeProtectedPoints(ground, route) }));
    }
  });
});
