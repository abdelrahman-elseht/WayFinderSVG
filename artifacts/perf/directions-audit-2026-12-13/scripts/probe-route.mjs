// Audit probe: print one route's nodes, edges (type, status, geometry) and instructions.
import { setup } from './audit-lib.mjs';
const [, , start, end, floor = 'GF', acc = 'false'] = process.argv;
const env = await setup();
const b = env.bundles.find(x => x.floorData.floor.id === floor);
const route = env.findRoute(b.graph, start, end, { accessibleOnly: acc === 'true', unsafeGeometry: floor !== '02' });
console.log('status', route.status, 'distance', route.distance, 'nodes', route.nodeIds.length);
const nodes = new Map(b.graph.nodes.map(n => [n.id, n])); const edges = new Map(b.graph.edges.map(e => [e.id, e]));
route.nodeIds.forEach((id, i) => { const n = nodes.get(id); console.log(' node', i, id, n?.type, JSON.stringify(n?.point), n?.roomId ?? ''); });
route.edgeIds.forEach((id, i) => { const e = edges.get(id); console.log(' edge', i, id, e.pathType, e.status, e.restriction, 'from', e.from, 'to', e.to, 'geom', JSON.stringify(e.geometry.map(p => p.map(v => Math.round(v * 10) / 10)))); });
route.instructions.forEach((x, i) => console.log(' instr', i, x.type, x.nodeId, JSON.stringify(x.distance), x.text.en));
process.exit(0);
