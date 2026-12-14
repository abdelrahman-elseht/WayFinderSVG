// Inclusive and self time by function from a .cpuprofile, plus the longest single main-thread run of samples. node profincl.mjs file [N=30] [filterRegex]
import fs from 'node:fs';
const prof = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')); const N = Number(process.argv[3] ?? 30); const filt = process.argv[4] && process.argv[4] !== '-' ? new RegExp(process.argv[4]) : null; const under = process.argv[5] ? new RegExp(process.argv[5]) : null;
const nodes = new Map(prof.nodes.map(n => [n.id, n])); const parent = new Map();
for (const n of prof.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
const key = n => `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').slice(-2).join('/')}:${n.callFrame.lineNumber}`;
const incl = new Map(), self = new Map(); let busy = 0;
prof.samples.forEach((id, i) => {
  const dt = (prof.timeDeltas[i] ?? 0) / 1000; const n = nodes.get(id); const name = n.callFrame.functionName;
  if (name === '(idle)') return; if (under) { let ok = false; for (let c = id; c; c = parent.get(c)) if (under.test(nodes.get(c).callFrame.functionName)) { ok = true; break; } if (!ok) return; } busy += dt;
  self.set(key(n), (self.get(key(n)) ?? 0) + dt);
  const seen = new Set(); for (let c = id; c; c = parent.get(c)) { const k = key(nodes.get(c)); if (seen.has(k)) continue; seen.add(k); incl.set(k, (incl.get(k) ?? 0) + dt); }
});
console.log(`busy ${busy.toFixed(0)} ms`);
const show = (m, t) => { console.log('--', t); [...m].filter(([k]) => !filt || filt.test(k)).sort((a, b) => b[1] - a[1]).slice(0, N).forEach(([k, v]) => console.log(v.toFixed(1).padStart(7), k)); };
show(incl, 'inclusive'); show(self, 'self');
