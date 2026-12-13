// Audit probe: routes that pass THROUGH a room door/entrance node (not as start or end), and the instruction count they add.
import { writeFileSync } from 'node:fs';
import { setup, buildCases } from './audit-lib.mjs';
const env = await setup();
const cases = buildCases(env, { accessibleOnly: [false], crossStride: 1 });
const res = { routesOk: 0, routesThroughDoor: 0, byKind: {}, interiorDoorNodes: {}, examples: [] };
for (const c of cases) {
  const route = env.findRoute(c.graph, c.start, c.end, { accessibleOnly: false, unsafeGeometry: c.unsafeGeometry });
  if (route.status !== 'ok') continue;
  res.routesOk++;
  const nodes = new Map(c.graph.nodes.map(n => [n.id, n]));
  const interior = route.nodeIds.slice(1, -1).filter(id => ['door', 'entrance'].includes(nodes.get(id)?.type));
  if (!interior.length) continue;
  res.routesThroughDoor++;
  res.byKind[c.kind] = (res.byKind[c.kind] ?? 0) + 1;
  for (const id of interior) res.interiorDoorNodes[id] = (res.interiorDoorNodes[id] ?? 0) + 1;
  if (res.examples.length < 5) res.examples.push({ key: c.key, interior, nInstr: route.instructions.length });
}
res.distinctInteriorDoorNodes = Object.keys(res.interiorDoorNodes).length;
res.topInteriorDoorNodes = Object.entries(res.interiorDoorNodes).sort((a, b) => b[1] - a[1]).slice(0, 10);
delete res.interiorDoorNodes;
writeFileSync(new URL('../interior-doors.json', import.meta.url), JSON.stringify(res, null, 1));
console.log(JSON.stringify({ routesOk: res.routesOk, routesThroughDoor: res.routesThroughDoor, byKind: res.byKind, distinct: res.distinctInteriorDoorNodes, top: res.topInteriorDoorNodes.slice(0, 5) }));
process.exit(0);
