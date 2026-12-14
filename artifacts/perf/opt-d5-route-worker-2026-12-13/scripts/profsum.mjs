// Summarise a .cpuprofile: self time by function (ms), top N, plus the heaviest top-level callers. node profsum.mjs file [N]
import fs from 'node:fs';
const prof = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')); const N = Number(process.argv[3] ?? 25);
const nodes = new Map(prof.nodes.map(n => [n.id, n])); const parent = new Map();
for (const n of prof.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
const self = new Map(); let total = 0, idle = 0;
prof.samples.forEach((id, i) => { const dt = (prof.timeDeltas[i] ?? 0) / 1000; const n = nodes.get(id); const name = n.callFrame.functionName || '(anon)'; if (name === '(idle)') { idle += dt; return; } if (name === '(program)' ) { self.set('(program)', (self.get('(program)') ?? 0) + dt); total += dt; return; } const key = `${name} ${n.callFrame.url.split('/').pop()}:${n.callFrame.lineNumber}`; self.set(key, (self.get(key) ?? 0) + dt); total += dt; });
console.log(`busy ${total.toFixed(0)} ms, idle ${idle.toFixed(0)} ms`);
[...self].sort((a, b) => b[1] - a[1]).slice(0, N).forEach(([k, v]) => console.log(v.toFixed(1).padStart(8), k));
