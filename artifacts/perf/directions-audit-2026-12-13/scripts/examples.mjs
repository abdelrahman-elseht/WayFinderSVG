// Ownership: audit-only. Selects five example routes by fixed rules and writes ../examples.json.
import { writeFileSync } from 'node:fs';
import { setup, buildCases, routeRuns, computedTurns } from './audit-lib.mjs';
const env = await setup();
const cases = buildCases(env, { accessibleOnly: [false], crossStride: 1 });
const ok = [];
for (const c of cases) {
  if (c.kind === 'cross' && !(c.floors[0] === 'GF' && c.floors[1] === '01')) continue;
  if (c.kind === 'single' && !['GF', '01', '02'].includes(c.floors[0])) continue;
  const route = env.findRoute(c.graph, c.start, c.end, { accessibleOnly: false, unsafeGeometry: c.unsafeGeometry });
  if (route.status === 'ok') ok.push({ c, route });
}
const med = (arr) => { const s = [...arr].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
const pick = (filterFn, pickFn) => { const list = ok.filter(filterFn); return list.length ? pickFn(list) : null; };
const byCount = (list, target) => list.find(x => x.route.instructions.length === target) ?? list[0];
const gf = ok.filter(x => x.c.kind === 'single' && x.c.floors[0] === 'GF');
const f1 = ok.filter(x => x.c.kind === 'single' && x.c.floors[0] === '01');
const f2 = ok.filter(x => x.c.kind === 'single' && x.c.floors[0] === '02');
const cross = ok.filter(x => x.c.kind === 'cross' && x.c.floors.join('>') === 'GF>01');
const medGF = med(gf.map(x => x.route.instructions.length));
const medF2 = med(f2.map(x => x.route.instructions.length));
const medX = med(cross.map(x => x.route.instructions.length));
const maxGF = gf.reduce((a, b) => (b.route.instructions.length > a.route.instructions.length ? b : a));
const reversalF1 = f1.find(x => { const runs = routeRuns(x.c.graph, x.route); return computedTurns(runs).some(t => Math.abs(t.delta) > 170); });
const chosen = {
  'GF-median-instructions': byCount(gf, medGF), 'GF-max-instructions': maxGF, '01-reversal-spur': reversalF1,
  '02-median-instructions': byCount(f2, medF2), 'cross-GF-01-median-instructions': byCount(cross, medX),
};
const out = {};
for (const [label, x] of Object.entries(chosen)) {
  if (!x) { out[label] = null; continue; }
  const nodes = new Map(x.c.graph.nodes.map(n => [n.id, n]));
  out[label] = { key: x.c.key, kind: x.c.kind, floors: x.c.floors, start: x.c.start, end: x.c.end, nInstr: x.route.instructions.length,
    routeDistanceMapUnits: Number(x.route.distance.toFixed(2)), distanceUnit: x.route.distanceUnit,
    instructions: x.route.instructions.map(i => ({ type: i.type, nodeId: i.nodeId, legMapUnits: i.distance === null ? null : Number(i.distance.toFixed(2)), en: i.text.en, ar: i.text.ar })) };
}
out._rules = { medianGF: medGF, medianF2: medF2, medianCrossGF01: medX, gfCases: gf.length, f2Cases: f2.length, crossCases: cross.length,
  selection: 'median = lower median of instruction counts over all routed cases of that group; ties resolved by first in enumeration order' };
writeFileSync(new URL('../examples.json', import.meta.url), JSON.stringify(out, null, 1));
console.log(JSON.stringify(out._rules), Object.keys(out).filter(k => !k.startsWith('_')).map(k => `${k}:${out[k]?.nInstr}`).join(' '));
process.exit(0);
