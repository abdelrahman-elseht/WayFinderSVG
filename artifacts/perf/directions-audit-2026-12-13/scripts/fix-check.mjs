// Audit check: does hashing numbers by their full string form remove the sign-flip collision? (copy in E:\ only)
import { readFileSync, writeFileSync } from 'node:fs';
import { loader } from './load.mjs';
const p = 'E:/tmp/waysvg/routing-fixcheck/index.ts';
let s = readFileSync(p, 'utf8');
const before = "    case 'number':\r\n      hashNumber[0] = value;";
if (!s.includes(before)) { console.log('pattern not found'); process.exit(1); }
s = s.replace(before, "    case 'number':\r\n      return hashValue(hash ^ 0x5bd1e995, String(value));\r\n      hashNumber[0] = value;");
writeFileSync(p, s);
const load = await loader();
const { findRoute } = await load(p);
const { syntheticCorner, syntheticNode, syntheticEdge, syntheticGraph } = await load('tests/fixtures/routing.ts');
const cases = {
  'destination test (prior call, then 2 sign flips)': () => { const g = syntheticCorner(); findRoute(g, 'a', 'c'); g.nodes[2].point = [10, -10]; g.edges[1].geometry = [[10, 0], [10, -10]]; return g; },
  'fresh graph, same geometry': () => { const a = syntheticNode('a', [0, 0]), b = syntheticNode('b', [10, 0]), c = syntheticNode('c', [10, -10], { type: 'door', roomId: 'synthetic-room' }); return syntheticGraph([a, b, c], [syntheticEdge(a, b), syntheticEdge(b, c, { pathType: 'door', geometry: [[10, 0], [10, -10]] })]); },
};
for (const [label, make] of Object.entries(cases)) { const r = findRoute(make(), 'a', 'c'); console.log(label.padEnd(52), JSON.stringify(r.points), r.instructions[1].type, r.instructions[1].text.ar); }
process.exit(0);
