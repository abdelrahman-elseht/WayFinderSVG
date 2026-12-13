import { loader } from './load.mjs';
const load = await loader();
const { findRoute } = await load('packages/routing/src/index.ts');
const { syntheticCorner, syntheticNode, syntheticEdge, syntheticGraph } = await load('tests/fixtures/routing.ts');
// Fresh graph with the mutated geometry, no mutation history
const a = syntheticNode('a', [0, 0]), b = syntheticNode('b', [10, 0]), c = syntheticNode('c', [10, -10], { type: 'door', roomId: 'synthetic-room' });
const fresh = syntheticGraph([a, b, c], [syntheticEdge(a, b), syntheticEdge(b, c, { pathType: 'door', geometry: [[10, 0], [10, -10]] })]);
const rf = findRoute(fresh, 'a', 'c');
console.log('fresh', rf.points, rf.instructions.map(i => i.type + ' ' + i.text.ar));
// Mutated graph, check the edge and node state
const g = syntheticCorner();
findRoute(g, 'a', 'c');
g.nodes[2].point = [10, -10];
g.edges[1].geometry = [[10, 0], [10, -10]];
console.log('mut edge', JSON.stringify(g.edges[1].geometry), 'node c', g.nodes[2].point, 'edge.to', g.edges[1].to);
const rm = findRoute(g, 'a', 'c');
console.log('mut after prior call', rm.points);
process.exit(0);
