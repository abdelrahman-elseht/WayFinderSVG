import fs from 'node:fs';
import ts from 'typescript';
const E = 'artifacts/perf/door-notches-2026-12-13';
const src = fs.readFileSync('apps/web/components/blockFootprint.ts', 'utf8');
const js = ts.transpileModule(src, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText;
const m = await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`);
const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
function selfIntersections(ring) {
  const n = ring.length; let bad = 0;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    if (j === i + 1 || (i === 0 && j === n - 1)) continue;
    const a = ring[i], b = ring[(i + 1) % n], c = ring[j], d = ring[(j + 1) % n];
    const d1 = cross(c, d, a), d2 = cross(c, d, b), d3 = cross(a, b, c), d4 = cross(a, b, d);
    if (d1 * d2 < -1e-9 && d3 * d4 < -1e-9) bad++;
  }
  return bad;
}
const area = ring => Math.abs(ring.reduce((s, p, i) => { const q = ring[(i + 1) % ring.length]; return s + (p[0] * q[1] - q[0] * p[1]) / 2; }, 0));
const counts = {}, simplicity = { depth: m.DOOR_NOTCH_DEPTH, floors: {}, totalNotched: 0, totalSelfIntersecting: 0 };
for (const f of ['GF', '01', '02']) {
  const floor = JSON.parse(fs.readFileSync(`data/buildings/B03/${f}.json`, 'utf8'));
  const raised = floor.rooms.filter(r => m.roomFootprint(r) && m.roomBlockHeight(r) === m.BLOCK_HEIGHT);
  const withOpening = raised.filter(r => r.doorOpening);
  const rows = [];
  for (const r of withOpening) {
    const base = m.roomFootprint(r), out = m.roomBlockFootprint(r);
    const w = Math.hypot(r.doorOpening.segment[1][0] - r.doorOpening.segment[0][0], r.doorOpening.segment[1][1] - r.doorOpening.segment[0][1]);
    rows.push({ code: r.code, notched: out !== base, addedVertices: out.length - base.length, openingWidth: +w.toFixed(2), areaRemoved: +(area(base) - area(out)).toFixed(2), expectedMax: +(w * m.DOOR_NOTCH_DEPTH).toFixed(2), selfIntersections: selfIntersections(out), baseSelfIntersections: selfIntersections(base) });
  }
  const notched = rows.filter(r => r.notched);
  counts[f] = { raisedBlocks: raised.length, doorOpeningFields: withOpening.length, notchedBlocks: notched.length, notchRejectedAtRuntime: rows.filter(r => !r.notched).map(r => r.code), raisedWithoutNotch: raised.filter(r => !r.doorOpening).map(r => r.code) };
  simplicity.floors[f] = { notched: notched.length, selfIntersectingNotched: notched.filter(r => r.selfIntersections).length, selfIntersectingBefore: rows.filter(r => r.baseSelfIntersections).length, addedVerticesHistogram: Object.fromEntries([...new Set(notched.map(r => r.addedVertices))].map(v => [v, notched.filter(r => r.addedVertices === v).length])), areaRemovedBelowWidthTimesDepth: notched.filter(r => r.areaRemoved < r.expectedMax - 0.05).map(r => ({ code: r.code, areaRemoved: r.areaRemoved, expectedMax: r.expectedMax })), rows };
  simplicity.totalNotched += notched.length; simplicity.totalSelfIntersecting += notched.filter(r => r.selfIntersections).length;
}
fs.writeFileSync(`${E}/notch-counts.json`, JSON.stringify(counts, null, 2) + '\n');
fs.writeFileSync(`${E}/simplicity-check.json`, JSON.stringify(simplicity, null, 2) + '\n');
console.log(JSON.stringify(counts), simplicity.totalNotched, simplicity.totalSelfIntersecting, JSON.stringify(Object.fromEntries(Object.entries(simplicity.floors).map(([k, v]) => [k, [v.selfIntersectingNotched, v.selfIntersectingBefore, v.addedVerticesHistogram, v.areaRemovedBelowWidthTimesDepth]]))));
