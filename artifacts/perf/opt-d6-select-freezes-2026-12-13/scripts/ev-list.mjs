import fs from 'node:fs';
const t = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')); const ev = t.traceEvents ?? t; const [a, b, MIN] = [Number(process.argv[3]), Number(process.argv[4]), Number(process.argv[5] ?? 3) * 1000];
const click = ev.find(e => e.name === 'EventDispatch' && e.args?.data?.type === 'click'); const t0 = click.ts;
const names = new Map(); for (const e of ev) if (e.ph === 'M' && e.name === 'thread_name') names.set(e.pid + ':' + e.tid, e.args.name);
for (const e of ev.filter(e => e.ph === 'X' && e.dur >= MIN && e.ts >= t0 + a * 1000 && e.ts <= t0 + b * 1000 && !/Vsync/.test(names.get(e.pid + ':' + e.tid) ?? '')).sort((x, y) => x.ts - y.ts))
  console.log(`+${((e.ts - t0) / 1000).toFixed(0).padStart(4)} ${(e.dur / 1000).toFixed(1).padStart(6)} ${(names.get(e.pid + ':' + e.tid) ?? e.tid).padEnd(22)} ${e.name} ${JSON.stringify(e.args ?? {}).slice(0, 110)}`);
