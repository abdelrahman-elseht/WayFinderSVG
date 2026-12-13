// Audit probe: GF routing failures. Reachable endpoint counts per start, and isolated endpoint nodes.
import { setup, endpoints } from './audit-lib.mjs';
const env = await setup();
for (const floor of ['GF', '01']) {
  const b = env.bundles.find(x => x.floorData.floor.id === floor);
  const eps = endpoints(b);
  const deg = new Map(eps.map(id => [id, 0]));
  for (const e of b.graph.edges) { if (deg.has(e.from)) deg.set(e.from, deg.get(e.from) + 1); if (deg.has(e.to)) deg.set(e.to, deg.get(e.to) + 1); }
  const isolated = eps.filter(id => deg.get(id) === 0);
  const reach = eps.map(s => eps.filter(e => e !== s && env.findRoute(b.graph, s, e, { accessibleOnly: false, unsafeGeometry: floor !== '02' }).status === 'ok').length);
  const hist = {}; for (const r of reach) hist[r] = (hist[r] ?? 0) + 1;
  const kiosk = b.floorData.kiosks.map(k => k.nodeId);
  const kioskReach = kiosk.map(k => eps.filter(e => e !== k && env.findRoute(b.graph, k, e, { accessibleOnly: false, unsafeGeometry: floor !== '02' }).status === 'ok').length);
  console.log(JSON.stringify({ floor, endpoints: eps.length, isolatedEndpoints: isolated.length, isolatedSample: isolated.slice(0, 8), nodesEdgeDegree0: b.graph.nodes.filter(n => !b.graph.edges.some(e => e.from === n.id || e.to === n.id)).length,
    reachableCountHistogram: hist, kiosk, kioskReachable: kioskReach, edgeStatus: b.graph.edges.reduce((a, e) => { const k = `${e.status}/${e.restriction}`; a[k] = (a[k] ?? 0) + 1; return a; }, {}) }));
}
process.exit(0);
