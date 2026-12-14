// Per-phase GPU-raster summary of an S8 trace: sum and list of DoEndRaster (GPU process) over 5 ms, main-thread GetGLError waits over 10 ms, longest main task.
// node gpu-phase.mjs trace.json
import fs from 'node:fs';
const ev = (t => t.traceEvents ?? t)(JSON.parse(fs.readFileSync(process.argv[2], 'utf8')));
const marks = {}; for (const e of ev) if (e.name?.startsWith('d7-') && e.ph !== 'M') marks[e.name] = e.ts;
const order = Object.entries(marks).sort((a, b) => a[1] - b[1]);
const phase = ts => { let p = 'pre'; for (const [n, v] of order) if (ts >= v) p = n.slice(3); return p; };
const click = ev.find(e => e.name === 'EventDispatch' && e.args?.data?.type === 'click'); const x = ev.filter(e => e.ph === 'X' && e.dur !== undefined);
const t0 = marks['d7-select'];
const out = {};
const bump = (p, k, v) => { out[p] ??= {}; out[p][k] ??= []; out[p][k].push(v); };
for (const e of x) {
  if (e.ts < t0 - 1e4) continue;
  const p = phase(e.ts);
  if (e.name === 'RasterDecoderImpl::DoEndRasterCHROMIUM' && e.dur >= 5000) bump(p, 'gpuRaster', Math.round(e.dur / 1000));
  if (e.name === 'GLES2::GetGLError' && e.dur >= 10000 && e.pid === click.pid && e.tid === click.tid) bump(p, 'glWait', Math.round(e.dur / 1000));
  if (e.name === 'RunTask' && e.pid === click.pid && e.tid === click.tid && e.dur >= 20000) bump(p, 'task', Math.round(e.dur / 1000));
  if (e.name === 'Decode Image' && e.dur >= 3000) bump(p, 'decode', Math.round(e.dur / 1000));
}
for (const [p, o] of Object.entries(out)) console.log(p.padEnd(7), 'gpuRaster', JSON.stringify(o.gpuRaster ?? []), 'sum', (o.gpuRaster ?? []).reduce((a, b) => a + b, 0), '| glWait', JSON.stringify(o.glWait ?? []), '| main tasks>20', JSON.stringify(o.task ?? []), '| decode', JSON.stringify(o.decode ?? []));
