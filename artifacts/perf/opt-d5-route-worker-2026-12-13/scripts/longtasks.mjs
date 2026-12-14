// Break a .cpuprofile into busy intervals over MIN ms and show the inclusive time of the heaviest functions in each. node longtasks.mjs file [MIN] [TOP]
import fs from 'node:fs';
const prof = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')); const MIN = Number(process.argv[3] ?? 50); const TOP = Number(process.argv[4] ?? 14);
const nodes = new Map(prof.nodes.map(n => [n.id, n])); const parent = new Map();
for (const n of prof.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
const label = n => `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').pop()}:${n.callFrame.lineNumber}`;
let t = 0; const ivs = []; let cur = null;
prof.samples.forEach((id, i) => {
  const dt = (prof.timeDeltas[i] ?? 0) / 1000; t += dt; const n = nodes.get(id); const idle = n.callFrame.functionName === '(idle)';
  if (idle) { if (cur) { ivs.push(cur); cur = null; } return; }
  cur ??= { start: t - dt, end: t, samples: [] }; cur.end = t; cur.samples.push([id, dt]);
});
if (cur) ivs.push(cur);
for (const iv of ivs.filter(iv => iv.end - iv.start >= MIN)) {
  const incl = new Map();
  for (const [id, dt] of iv.samples) { const seen = new Set(); for (let at = id; at !== undefined; at = parent.get(at)) { const k = label(nodes.get(at)); if (seen.has(k)) continue; seen.add(k); incl.set(k, (incl.get(k) ?? 0) + dt); } }
  console.log(`\n== busy ${(iv.end - iv.start).toFixed(0)} ms at +${iv.start.toFixed(0)} ms`);
  [...incl].sort((a, b) => b[1] - a[1]).filter(([k]) => !k.startsWith('(root)') && !k.startsWith('(anon) :')).slice(0, TOP).forEach(([k, v]) => console.log(v.toFixed(0).padStart(6), k));
}
