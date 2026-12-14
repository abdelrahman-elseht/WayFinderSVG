// List paint / raster / layer events in a window after a mark. node paint-ev.mjs trace.json <mark> <fromMs> <toMs>
import fs from 'node:fs';
const t = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')); const ev = t.traceEvents ?? t;
const m = ev.find(e => e.name === process.argv[3]).ts; const a = Number(process.argv[4]), b = Number(process.argv[5]);
const want = /^(Paint|PrePaint|Layerize|UpdateLayer|RasterTask|Commit|CompositeLayers|Decode Image|ImageDecodeTask|Layout|UpdateLayoutTree|HitTest|ImageResize|Resize)/;
const names = new Map(); for (const e of ev) if (e.ph === 'M' && e.name === 'thread_name') names.set(e.pid + ':' + e.tid, e.args.name);
for (const e of ev.filter(e => e.ph === 'X' && want.test(e.name) && e.ts >= m + a * 1000 && e.ts <= m + b * 1000 && (e.dur ?? 0) >= 500).sort((x, y) => x.ts - y.ts))
  console.log(`+${((e.ts - m) / 1000).toFixed(0).padStart(5)} ${(e.dur / 1000).toFixed(1).padStart(6)} ${(names.get(e.pid + ':' + e.tid) ?? e.tid).slice(0, 18).padEnd(18)} ${e.name} ${JSON.stringify(e.args?.data ?? e.args ?? {}).slice(0, 220)}`);
