// Analyse an S8 trace: main-thread tasks over MIN ms per phase with heaviest children, plus GPU / raster-thread events over GMIN ms.
// node trace-an.mjs trace.json [MIN=20] [GMIN=8]
import fs from 'node:fs';
const t = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')); const ev = t.traceEvents ?? t; const MIN = Number(process.argv[3] ?? 20) * 1000; const GMIN = Number(process.argv[4] ?? 8) * 1000;
const marks = {}; for (const e of ev) if (e.name?.startsWith('d7-') && (e.ph === 'R' || e.ph === 'I' || e.ph === 'X')) marks[e.name] = e.ts;
const names = new Map(); for (const e of ev) if (e.ph === 'M' && e.name === 'thread_name') names.set(e.pid + ':' + e.tid, e.args.name);
const procs = new Map(); for (const e of ev) if (e.ph === 'M' && e.name === 'process_name') procs.set(e.pid, e.args.name);
const mainEv = ev.find(e => e.name === 'EventDispatch' && e.args?.data?.type === 'click'); const pid = mainEv.pid, tid = mainEv.tid;
const x = ev.filter(e => e.ph === 'X' && e.dur !== undefined);
const t0 = marks['d7-select'];
const phase = ts => { let p = 'pre'; for (const [n, v] of Object.entries(marks).sort((a, b) => a[1] - b[1])) if (ts >= v) p = n; return p; };
console.log('marks', Object.fromEntries(Object.entries(marks).map(([k, v]) => [k, Math.round((v - t0) / 1000)])));
const tasks = x.filter(e => e.name === 'RunTask' && e.pid === pid && e.tid === tid && e.ts >= t0 - 5e4 && e.dur >= MIN).sort((a, b) => a.ts - b.ts);
for (const task of tasks) {
  const kids = x.filter(e => e.pid === pid && e.tid === tid && e !== task && e.ts >= task.ts && e.ts + e.dur <= task.ts + task.dur);
  const by = new Map(); for (const k of kids) { const key = k.name + (k.args?.data?.functionName ? ':' + k.args.data.functionName : ''); by.set(key, (by.get(key) ?? 0) + k.dur); }
  console.log(`\n== ${phase(task.ts)} +${((task.ts - t0) / 1000).toFixed(0)} dur ${(task.dur / 1000).toFixed(0)} ms`);
  [...by].sort((a, b) => b[1] - a[1]).slice(0, 10).forEach(([k, v]) => console.log('  ', (v / 1000).toFixed(0).padStart(5), k));
}
console.log('\n-- other threads (GPU, raster, compositor) over', GMIN / 1000, 'ms');
for (const e of x.filter(e => !(e.pid === pid && e.tid === tid) && e.dur >= GMIN && e.ts >= t0 - 5e4 && !/Vsync|ThreadPool(Foreground|Background)Worker|Trace/i.test(names.get(e.pid + ':' + e.tid) ?? '') && e.name !== 'RunTask').sort((a, b) => a.ts - b.ts).slice(0, 80))
  console.log(`${phase(e.ts)} +${((e.ts - t0) / 1000).toFixed(0).padStart(5)} ${(e.dur / 1000).toFixed(0).padStart(4)}ms ${(procs.get(e.pid) ?? e.pid).toString().slice(0, 12)}/${names.get(e.pid + ':' + e.tid) ?? e.tid} ${e.name}`);
