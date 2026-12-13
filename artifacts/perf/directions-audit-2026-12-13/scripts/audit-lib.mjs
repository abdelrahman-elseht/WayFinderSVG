// Ownership: audit-only shared helpers. Mirrors the pair enumeration in tests/unit/route-parity.harness.test.ts
// (endpoints = room doorNodeIds + kiosk nodeIds; single-floor pairs and cross-floor pairs via multiFloorNavigation).
// Boundary: reads repo modules; writes nothing outside the evidence folder.
import { readFileSync } from 'node:fs';
import { loader } from './load.mjs';

export const REPO = 'F:/projects/WaySvgOpt';
const J = (p) => JSON.parse(readFileSync(`${REPO}/${p}`, 'utf8'));
export const IDS = ['GF', '01', '02'];

export async function setup() {
  const load = await loader();
  const me = await load('packages/map-engine/src/index.ts');
  const routing = await load('packages/routing/src/index.ts');
  const mfn = await load('apps/web/lib/multi-floor-navigation.ts');
  const playback = await load('apps/web/components/routePlayback.ts');
  const registry = me.createMapRegistry([
    { floorData: J('data/buildings/B03/GF.json'), graph: J('data/buildings/B03/GF.graph.json'), contents: J('content/B03/GF.json'), allowUnsafeGeometry: true },
    { floorData: J('data/buildings/B03/01.json'), graph: J('data/buildings/B03/01.graph.json'), contents: J('content/B03/01.json'), allowUnsafeGeometry: true },
    { floorData: J('data/buildings/B03/02.json'), graph: J('data/buildings/B03/02.graph.json'), contents: J('content/B03/02.json') },
  ]);
  const bundles = IDS.map(id => registry.getFloor('B03', id));
  return { findRoute: routing.findRoute, mfn, playback, bundles };
}

export function endpoints(bundle) {
  const ids = new Set();
  for (const room of bundle.floorData.rooms) if (room.doorNodeId) ids.add(room.doorNodeId);
  for (const kiosk of bundle.floorData.kiosks) if (kiosk.nodeId) ids.add(kiosk.nodeId);
  return [...ids].sort();
}

/** Same case generation as buildCases() in the parity harness, with an optional cross-floor stride. */
export function buildCases(env, { accessibleOnly = [false], crossStride = 1 } = {}) {
  const { mfn, bundles } = env;
  const cases = [];
  for (const acc of accessibleOnly) {
    for (const bundle of bundles) {
      const id = bundle.floorData.floor.id;
      const nodes = endpoints(bundle);
      for (const start of nodes) for (const end of nodes) cases.push({
        kind: 'single', floors: [id], start, end, accessibleOnly: acc, unsafeGeometry: id !== '02',
        graph: bundle.graph, key: `single|${id}|${start}|${end}|${acc}`,
      });
    }
    for (const a of bundles) for (const b of bundles) {
      const sf = a.floorData.floor.id, df = b.floorData.floor.id;
      if (sf === df) continue;
      const liftPair = mfn.reviewedLiftPair(sf, df);
      const routeBundles = liftPair ? bundles.filter(x => [sf, df].includes(x.floorData.floor.id)) : bundles;
      const routeGraph = mfn.multiFloorNavigation(routeBundles);
      const nodeMap = new Map(routeGraph.nodes.map(n => [n.id, n]));
      const transitions = new Set();
      for (const edge of routeGraph.edges) {
        if (!edge.id.startsWith('vertical-') || (edge.pathType !== 'elevator' && edge.pathType !== 'escalator')) continue;
        const from = nodeMap.get(edge.from), to = nodeMap.get(edge.to);
        if (!from || !to || from.floorId === to.floorId || ![from.floorId, to.floorId].includes(sf) || ![from.floorId, to.floorId].includes(df)) continue;
        const tid = edge.id.slice('vertical-'.length);
        if (liftPair && tid !== liftPair) continue;
        transitions.add(tid);
      }
      for (const tid of [...transitions].sort()) {
        const tg = mfn.routeGraphForTransition(routeGraph, tid);
        const sNodes = endpoints(a).filter((_, i) => i % crossStride === 0);
        const eNodes = endpoints(b).filter((_, i) => i % crossStride === 0);
        for (const acc of accessibleOnly) for (const start of sNodes) for (const end of eNodes) cases.push({
          kind: 'cross', floors: [sf, df], transition: tid, start, end, accessibleOnly: acc,
          unsafeGeometry: sf !== '02' && df !== '02', graph: tg, routeGraph,
          key: `cross|${sf}>${df}|${tid}|${start}|${end}|${acc}`,
        });
      }
    }
  }
  return cases;
}

// ---- Geometry (independent of packages/routing) ----
// Frame: SVG/map coordinates, y grows DOWN on screen. heading = atan2(dy, dx) in degrees.
// Signed turn delta = wrap(heading_out - heading_in) into (-180, 180].
// delta > 0 => clockwise on screen => RIGHT for a visitor walking in the drawn direction.
export const wrap = (d) => { let x = ((d + 180) % 360 + 360) % 360 - 180; return x === -180 ? 180 : x; };
export const heading = (v) => Math.atan2(v[1], v[0]) * 180 / Math.PI;
export const turnDelta = (vin, vout) => wrap(heading(vout) - heading(vin));
export const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
export const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);

/** Threshold classes the app states: straight below 15 degrees, slight 15 to 45, full turn at 45 and above. */
export function classify(delta) {
  const m = Math.abs(delta);
  if (m < 15) return 'straight';
  const side = delta > 0 ? 'right' : 'left';
  return m < 45 ? `slight-${side}` : side;
}

/**
 * Walk a route (nodeIds/edgeIds on `graph`) and return floor runs. Each run is a list of
 * vectors with the junction node id (or null for an in-edge bend) and the floor.
 * Vertical edges (floor change) end a run, matching how a visitor changes floors.
 */
export function routeRuns(graph, route) {
  const edges = new Map(graph.edges.map(e => [e.id, e]));
  const nodes = new Map(graph.nodes.map(n => [n.id, n]));
  const runs = []; let run = null;
  for (let i = 0; i < route.edgeIds.length; i++) {
    const edge = edges.get(route.edgeIds[i]);
    const fromId = route.nodeIds[i], toId = route.nodeIds[i + 1];
    const from = nodes.get(fromId), to = nodes.get(toId);
    const vertical = from.floorId !== to.floorId;
    if (vertical) { run = null; runs.push({ vertical: true, floorFrom: from.floorId, floorTo: to.floorId, pathType: edge.pathType, fromId }); continue; }
    const pts = edge.from === fromId ? edge.geometry : [...edge.geometry].reverse();
    if (!run) { run = { floor: from.floorId, vectors: [], nodeIds: [], points: [pts[0]] }; runs.push(run); }
    for (let k = 1; k < pts.length; k++) {
      const v = [pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]];
      if (Math.hypot(v[0], v[1]) <= 1e-7) continue;
      run.vectors.push({ v, edge: i, nodeAtStart: k === 1 ? fromId : null, point: pts[k - 1] });
      run.points.push(pts[k]);
    }
  }
  return runs.filter(r => !r.vertical);
}

/** Turns (|delta| >= 15) in travel order, with the junction node when the vertex is an edge boundary. */
export function computedTurns(runs) {
  const out = [];
  for (const run of runs) {
    for (let k = 1; k < run.vectors.length; k++) {
      const a = run.vectors[k - 1], b = run.vectors[k];
      const delta = turnDelta(a.v, b.v);
      if (Math.abs(delta) < 15) continue;
      const boundary = a.edge !== b.edge; // junction between two edges
      out.push({ floor: run.floor, delta, cls: classify(delta), vertex: b.point, incoming: a.v, outgoing: b.v, boundary, edgeIndex: b.edge, step: k });
    }
  }
  return out;
}
