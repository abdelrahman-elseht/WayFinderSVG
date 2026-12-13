import { loader } from './load.mjs';
import { readFileSync } from 'node:fs';
const load = await loader();
const { findRoute } = await load('packages/routing/src/index.ts');
const { syntheticCorner } = await load('tests/fixtures/routing.ts');
const g = syntheticCorner();
findRoute(g, 'a', 'c');
g.nodes[2].point = [10, -10];
g.edges[1].geometry = [[10, 0], [10, -10]];
// Same graph, different cacheKey: does a new key (e.g. unsafeGeometry) recompute with the new geometry?
console.log('same key', findRoute(g, 'a', 'c').points);
console.log('new key (unsafeGeometry)', findRoute(g, 'a', 'c', { unsafeGeometry: true }).points);
console.log('new key (accessibleOnly)', findRoute(g, 'a', 'c', { accessibleOnly: true }).points);
process.exit(0);
