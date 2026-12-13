// Audit probe: does the routing graph fingerprint (routing/src/index.ts graphFingerprint) miss pure sign flips?
import { loader } from './load.mjs';
const load = await loader();
const { findRoute } = await load('E:/tmp/waysvg/routing-copy/index.ts');
const { syntheticCorner } = await load('tests/fixtures/routing.ts');
const show = (label, g) => { const r = findRoute(g, 'a', 'c'); console.log(label.padEnd(46), 'fp', globalThis.__fp.at(-1), 'pts', JSON.stringify(r.points), 'dest', r.instructions[1]?.type); };
// A: fresh graph, fully mutated, no prior call (control)
{ const g = syntheticCorner(); g.nodes[2].point = [10, -10]; g.edges[1].geometry = [[10, 0], [10, -10]]; show('A two sign flips, no prior call', g); }
// B: one sign flip only (node c y), prior call
{ const g = syntheticCorner(); findRoute(g, 'a', 'c'); g.nodes[2].point = [10, -10]; g.edges[1].geometry = [[10, 0], [10, 10]]; show('B one sign flip (node only), prior call', g); }
// C: two sign flips (the test case), prior call
{ const g = syntheticCorner(); findRoute(g, 'a', 'c'); g.nodes[2].point = [10, -10]; g.edges[1].geometry = [[10, 0], [10, -10]]; show('C two sign flips, prior call (test)', g); }
// D: non-sign change (10 -> 11), prior call
{ const g = syntheticCorner(); findRoute(g, 'a', 'c'); g.nodes[2].point = [10, 11]; g.edges[1].geometry = [[10, 0], [10, 11]]; show('D magnitude change 10->11, prior call', g); }
process.exit(0);
