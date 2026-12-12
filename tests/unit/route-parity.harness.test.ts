// Ownership: opt-in route parity + CPU benchmark harness for the routing optimisation slice.
// Runs only when ROUTE_PARITY_OUT / ROUTE_BENCH_OUT are set; it never runs in the normal suite.
// Boundary: reads canonical data/ + content/ bundles exactly as apps/web/app/page.tsx registers them.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createMapRegistry, type FloorBundle, type NavigationGraph, type RouteResult } from '@wayfinding/map-engine';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { multiFloorNavigation, reviewedLiftPair, routeGraphForTransition } from '../../apps/web/lib/multi-floor-navigation';
import { routePlaybackPlan } from '../../apps/web/components/routePlayback';
import floor from '../../data/buildings/B03/GF.json';
import graph from '../../data/buildings/B03/GF.graph.json';
import content from '../../content/B03/GF.json';
import firstFloor from '../../data/buildings/B03/01.json';
import firstGraph from '../../data/buildings/B03/01.graph.json';
import firstContent from '../../content/B03/01.json';
import secondFloor from '../../data/buildings/B03/02.json';
import secondGraph from '../../data/buildings/B03/02.graph.json';
import secondContent from '../../content/B03/02.json';

// ROUTE_ROUTING_DIR points at a folder holding index.ts + visual-route.ts (e.g. the reconstructed "before" copy);
// unset = the live packages/routing/src.
const routingDir = process.env.ROUTE_ROUTING_DIR ? resolve(process.env.ROUTE_ROUTING_DIR) : resolve('packages/routing/src');
const load = (name: string) => import(/* @vite-ignore */ pathToFileURL(resolve(routingDir, name)).href);
const { findRoute } = await load('index.ts') as typeof import('../../packages/routing/src/index');
const { createRouteSmoother, routeProtectedPoints } = await load('visual-route.ts') as typeof import('../../packages/routing/src/visual-route');

// Cross-floor endpoint stride (1 = every pair). Same value must be used for capture and compare.
const STRIDE = Number(process.env.ROUTE_CROSS_STRIDE ?? 1);
const IDS = ['GF', '01', '02'] as const;
const registry = createMapRegistry([
  { floorData: floor, graph, contents: content, allowUnsafeGeometry: true },
  { floorData: firstFloor, graph: firstGraph, contents: firstContent, allowUnsafeGeometry: true },
  { floorData: secondFloor, graph: secondGraph, contents: secondContent },
] as never);
const bundles: FloorBundle[] = IDS.map(id => registry.getFloor('B03', id)!);

const stable = (value: unknown): string => JSON.stringify(value, (_k, v) =>
  v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v);
const hash = (value: unknown) => createHash('sha256').update(stable(value)).digest('hex').slice(0, 20);

function endpoints(bundle: FloorBundle): string[] {
  const ids = new Set<string>();
  for (const room of bundle.floorData.rooms) if (room.doorNodeId) ids.add(room.doorNodeId);
  for (const kiosk of bundle.floorData.kiosks) if (kiosk.nodeId) ids.add(kiosk.nodeId);
  return [...ids].sort();
}

interface Case { key: string; graph: NavigationGraph; start: string; end: string; accessibleOnly: boolean; unsafeGeometry: boolean; routeGraph: NavigationGraph; floors: string[] }

/** Mirrors the route selection in WayfindingApp.tsx (transition choices + per-transition graphs). */
function buildCases(): Case[] {
  const cases: Case[] = [];
  for (const accessibleOnly of [false, true]) {
    for (const bundle of bundles) {
      const id = bundle.floorData.floor.id;
      const nodes = endpoints(bundle);
      for (const start of nodes) for (const end of nodes) cases.push({
        key: `single|${id}|${start}|${end}|${accessibleOnly}`, graph: bundle.graph, routeGraph: bundle.graph,
        start, end, accessibleOnly, unsafeGeometry: id !== '02', floors: [id],
      });
    }
    for (const a of bundles) for (const b of bundles) {
      const sf = a.floorData.floor.id, df = b.floorData.floor.id;
      if (sf === df) continue;
      const liftPair = reviewedLiftPair(sf, df);
      const routeBundles = liftPair ? bundles.filter(x => [sf, df].includes(x.floorData.floor.id)) : bundles;
      const routeGraph = multiFloorNavigation(routeBundles);
      const nodes = new Map(routeGraph.nodes.map(n => [n.id, n]));
      const transitions = new Set<string>();
      for (const edge of routeGraph.edges) {
        if (!edge.id.startsWith('vertical-') || (edge.pathType !== 'elevator' && edge.pathType !== 'escalator')) continue;
        const from = nodes.get(edge.from), to = nodes.get(edge.to);
        if (!from || !to || from.floorId === to.floorId || ![from.floorId, to.floorId].includes(sf) || ![from.floorId, to.floorId].includes(df)) continue;
        const tid = edge.id.slice('vertical-'.length);
        if (liftPair && tid !== liftPair) continue;
        transitions.add(tid);
      }
      for (const tid of [...transitions].sort()) {
        const tg = routeGraphForTransition(routeGraph, tid);
        for (const start of endpoints(a).filter((_, i) => i % STRIDE === 0)) for (const end of endpoints(b).filter((_, i) => i % STRIDE === 0)) cases.push({
          key: `cross|${sf}>${df}|${tid}|${start}|${end}|${accessibleOnly}`, graph: tg, routeGraph,
          start, end, accessibleOnly, unsafeGeometry: sf !== '02' && df !== '02', floors: [sf, df],
        });
      }
    }
  }
  return cases;
}

const smoothers = new Map<string, ReturnType<typeof createRouteSmoother>>();
const smootherFor = (b: FloorBundle) => {
  const id = b.floorData.floor.id;
  if (!smoothers.has(id)) smoothers.set(id, createRouteSmoother(b.graph, { preservePolyline: id === '02' }));
  return smoothers.get(id)!;
};

function visualHash(c: Case, route: RouteResult) {
  if (route.status !== 'ok') return null;
  return routePlaybackPlan(c.graph, route).filter(p => p.kind === 'floor').map(part => {
    const b = bundles.find(x => x.floorData.floor.id === part.floorId)!;
    return smootherFor(b)(part.points, { protectedPoints: routeProtectedPoints(b.graph, route) });
  });
}

const percentile = (values: number[], p: number) => { const s = [...values].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };

describe.skipIf(!process.env.ROUTE_PARITY_OUT)('route parity capture', () => {
  it('writes route results for every pair', () => {
    const cases = buildCases();
    const out: Record<string, { status: string; distance: number; hash: string; visual: string | null }> = {};
    const groups: Record<string, number[]> = {};
    for (const c of cases) {
      const t0 = performance.now();
      const route = findRoute(c.graph, c.start, c.end, { accessibleOnly: c.accessibleOnly, unsafeGeometry: c.unsafeGeometry });
      (groups[c.key.startsWith('single') ? `single-${c.floors[0]}` : 'cross'] ??= []).push(performance.now() - t0);
      const visual = visualHash(c, route);
      out[c.key] = { status: route.status, distance: route.distance, hash: hash(route), visual: visual && hash(visual) };
    }
    const stats = Object.fromEntries(Object.entries(groups).map(([k, v]) => [k, { pairs: v.length, medianMs: percentile(v, .5), p95Ms: percentile(v, .95), totalMs: v.reduce((a, b) => a + b, 0) }]));
    writeFileSync(process.env.ROUTE_PARITY_OUT!, JSON.stringify({ pairs: cases.length, findRouteStats: stats, results: out }));
    expect(cases.length).toBeGreaterThan(0);
  }, 3_600_000);
});

describe.skipIf(!process.env.ROUTE_PARITY_BASELINE)('route parity compare', () => {
  it('matches baseline exactly', () => {
    const { results: before } = JSON.parse(readFileSync(process.env.ROUTE_PARITY_BASELINE!, 'utf8'));
    const cases = buildCases();
    let mismatches = 0; const samples: string[] = [];
    for (const c of cases) {
      const route = findRoute(c.graph, c.start, c.end, { accessibleOnly: c.accessibleOnly, unsafeGeometry: c.unsafeGeometry });
      const visual = visualHash(c, route);
      const now = { status: route.status, distance: route.distance, hash: hash(route), visual: visual && hash(visual) };
      if (stable(now) !== stable(before[c.key])) { mismatches++; if (samples.length < 10) samples.push(c.key); }
    }
    writeFileSync(process.env.ROUTE_PARITY_REPORT!, JSON.stringify({ pairs: cases.length, baselinePairs: Object.keys(before).length, mismatches, samples }, null, 2));
    expect(Object.keys(before).length).toBe(cases.length);
    expect(mismatches).toBe(0);
  }, 3_600_000);
});

describe.skipIf(!process.env.ROUTE_BENCH_OUT)('route benchmark', () => {
  it('times findRoute and smoother creation', () => {
    const cases = buildCases();
    const smoother: Record<string, { medianMs: number; p95Ms: number; runs: number }> = {};
    for (const b of bundles) {
      const times: number[] = [];
      for (let i = 0; i < 15; i++) { const t0 = performance.now(); createRouteSmoother(b.graph, { preservePolyline: b.floorData.floor.id === '02' }); times.push(performance.now() - t0); }
      smoother[b.floorData.floor.id] = { medianMs: percentile(times, .5), p95Ms: percentile(times, .95), runs: times.length };
    }
    // Cold single call on fresh graph objects (first route after load).
    const cold: Record<string, number> = {};
    for (const b of bundles) {
      const nodes = endpoints(b);
      const g = { ...b.graph };
      const t0 = performance.now(); findRoute(g, nodes[0], nodes[nodes.length - 1], { unsafeGeometry: b.floorData.floor.id !== '02' });
      cold[b.floorData.floor.id] = performance.now() - t0;
    }
    const t0 = performance.now();
    const merged = multiFloorNavigation(bundles); const mergeMs = performance.now() - t0;
    const t1 = performance.now();
    const ids = merged.edges.filter(e => e.id.startsWith('vertical-')).map(e => e.id.slice(9));
    for (const id of ids) { routeGraphForTransition(merged, id); routeGraphForTransition(merged, id); }
    const transitionMs = performance.now() - t1;
    writeFileSync(process.env.ROUTE_BENCH_OUT!, JSON.stringify({ pairs: cases.length, smootherCreation: smoother, coldFirstRouteMs: cold,
      multiFloorNavigationMs: mergeMs, routeGraphForTransition2xAllMs: transitionMs, node: process.version }, null, 2));
  }, 3_600_000);
});
