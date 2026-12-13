// Attributes minified bytes of each client chunk to source modules/packages using the chunk's source map.
// Usage: node attribute.mjs <distDir> <out.json>
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib';
import { decode } from '@jridgewell/sourcemap-codec';
const [dist, out] = process.argv.slice(2);
const dir = path.join(dist, 'static/chunks'); const res = [];
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.js'))) {
  const js = fs.readFileSync(path.join(dir, f), 'utf8'); const mm0 = js.match(/sourceMappingURL=(\S+)/); const mp = path.join(dir, mm0 ? mm0[1] : f + '.map');
  const entry = { chunk: f, raw: Buffer.byteLength(js), gzip: zlib.gzipSync(js).length };
  if (fs.existsSync(mp)) {
    const map = JSON.parse(fs.readFileSync(mp, 'utf8')); const secs = map.sections ?? [{ offset: { line: 0, column: 0 }, map }];
    const bySrc = {}; const lines = js.split('\n');
    for (const sec of secs) {
      const m = sec.map; const dec = decode(m.mappings);
      dec.forEach((segs, li) => { const line = lines[li + sec.offset.line] ?? ''; segs.forEach((s, i) => {
        if (s.length < 4) return; const end = i + 1 < segs.length ? segs[i + 1][0] : line.length; const b = Buffer.byteLength(line.slice(s[0], end));
        const src = m.sources[s[1]]; bySrc[src] = (bySrc[src] ?? 0) + b; }); });
    }
    const pk = {}; for (const [s, b] of Object.entries(bySrc)) { const mm = s.match(/node_modules\/((?:@[^/]+\/)?[^/]+)/g); const k = mm ? mm[mm.length - 1].replace('node_modules/', '') : s.replace(/^.*?(apps\/web|packages)\//, '$1/'); pk[k] = (pk[k] ?? 0) + b; }
    entry.packages = Object.fromEntries(Object.entries(pk).sort((a, b) => b[1] - a[1]).slice(0, 25));
    entry.topModules = Object.entries(bySrc).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([s, b]) => [s.replace(/^.*?node_modules\//, 'nm/'), b]);
  }
  res.push(entry);
}
res.sort((a, b) => b.raw - a.raw); fs.writeFileSync(out, JSON.stringify(res, null, 1));
console.log(res.slice(0, 5).map(r => `${r.chunk} raw=${r.raw} gzip=${r.gzip}`).join('\n'));
