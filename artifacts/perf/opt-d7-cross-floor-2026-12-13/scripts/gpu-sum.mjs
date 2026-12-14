// Long events on non-renderer threads (GPU process) after the click. node gpu-sum.mjs trace.json [MINms]
import fs from 'node:fs';
const t = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')); const ev = t.traceEvents ?? t; const MIN = Number(process.argv[3] ?? 15) * 1000;
const click = ev.find(e => e.name === 'EventDispatch' && e.args?.data?.type === 'click'); const t0 = click?.ts ?? ev.find(e => e.ts > 0)?.ts;
const names = new Map(); for (const e of ev) if (e.ph === 'M' && e.name === 'thread_name') names.set(e.pid + ':' + e.tid, e.args.name);
const procs = new Map(); for (const e of ev) if (e.ph === 'M' && e.name === 'process_name') procs.set(e.pid, e.args.name);
const out = ev.filter(e => e.ph === 'X' && e.dur >= MIN && !(click && e.pid === click.pid && e.tid === click.tid) && e.ts >= t0 - 1e5).sort((a, b) => a.ts - b.ts);
for (const e of out.slice(0, 60)) console.log(`+${((e.ts - t0) / 1000).toFixed(0).padStart(5)} ${(e.dur / 1000).toFixed(0).padStart(4)}ms ${procs.get(e.pid) ?? e.pid}/${names.get(e.pid + ':' + e.tid) ?? e.tid} ${e.name}`);
