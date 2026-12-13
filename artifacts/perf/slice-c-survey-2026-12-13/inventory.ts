// Key-path inventory of the public bundle the route serves per floor.
// Paths are relative to the response bundle ({ revision, bundle }) with array indices normalised to [].
// rawBytes = inclusive JSON bytes of every occurrence (nested paths overlap their parents).
// marginalGzipSaved = gzip(body) - gzip(body with every occurrence of this path removed).
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { buildAll } from './bundles.ts';

export function stripPaths(value: any, paths: Set<string>, prefix = ''): any {
  if (Array.isArray(value)) return value.map(v => stripPaths(v, paths, prefix + '[]'));
  if (value && typeof value === 'object') {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(value)) {
      const p = prefix ? `${prefix}.${k}` : k;
      if (v === undefined || paths.has(p)) continue;
      out[k] = stripPaths(v, paths, p);
    }
    return out;
  }
  return value;
}

const bytes = (s: string) => Buffer.byteLength(s);
type Acc = { count: number; rawBytes: number; types: Set<string> };

function walk(value: any, prefix: string, acc: Map<string, Acc>) {
  if (Array.isArray(value)) { for (const v of value) walk(v, prefix + '[]', acc); return; }
  if (!value || typeof value !== 'object') return;
  for (const [k, v] of Object.entries(value)) {
    if (v === undefined) continue;
    const p = prefix ? `${prefix}.${k}` : k;
    const a = acc.get(p) ?? { count: 0, rawBytes: 0, types: new Set<string>() };
    a.count++;
    a.rawBytes += bytes(JSON.stringify(k)) + 1 + bytes(JSON.stringify(v));
    a.types.add(Array.isArray(v) ? (v.length && typeof v[0] === 'object' && v[0] !== null && !Array.isArray(v[0]) ? 'object[]' : 'array') : v === null ? 'null' : typeof v);
    acc.set(p, a);
    walk(v, p, acc);
  }
}

const built = await buildAll();
const result: Record<string, any> = {};
for (const b of built) {
  const body = b.body;
  const total = bytes(body);
  const gz = gzipSync(body).length;
  const acc = new Map<string, Acc>();
  walk(b.bundle, '', acc);
  const paths = [...acc.entries()].map(([path, a]) => {
    const stripped = JSON.stringify({ revision: b.revision, bundle: stripPaths(b.bundle, new Set([path])) });
    const marginalGzipSaved = gz - gzipSync(stripped).length;
    return { path, count: a.count, rawBytes: a.rawBytes, sharePct: +(100 * a.rawBytes / total).toFixed(2), marginalGzipSaved, types: [...a.types].join('|') };
  }).sort((x, y) => y.rawBytes - x.rawBytes);
  result[b.floorId] = { servedSource: b.servedSource, bodyRawBytes: total, bodyGzipBytes: gz, pathCount: paths.length, paths };
  console.log(b.floorId, 'paths', paths.length, 'raw', total, 'gzip', gz);
}
writeFileSync(new URL("./fields.json", import.meta.url), JSON.stringify(result, null, 2));
