// Measures bytes and JSON.parse time for the candidate strip sets, per floor.
// Strip sets are key paths relative to the response bundle (see inventory.ts). Only public output is stripped;
// the route validates the full source before publicNavigationBundle runs, so validation is unaffected.
import { writeFileSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { buildAll, type Built } from './bundles.ts';
import { stripPaths } from './inventory.ts';
import { publicFloorDirectories, publicMapBundle } from '../../../apps/web/lib/public-navigation-bundle.ts';

const D = new URL('.', import.meta.url).pathname.replace(/^\//, '');
const R = 'F:/projects/WaySvgOpt';
const b = (s: string) => Buffer.byteLength(s);

// Set A: fields the browser never reads (provenance/evidence and admin review metadata).
const setA = [
  'floorData.rooms[].provenance',
  'floorData.rooms[].displayFootprint.provenance',
  'floorData.mapFeatures[].provenance',
  'floorData.rooms[].geometryRef',
  'floorData.rooms[].displayFootprint.geometryStatus',
  'graph.nodes[].adminReview',
  'contents[].placeholder',
];
// Set B: fields the browser never reads, but that may back planned features (decision needed).
const setB = [
  'floorData.mapFeatures[].kind',
  'floorData.mapFeatures[].name',
  'floorData.mapFeatures[].accessibility',
  'floorData.mapFeatures[].connectedFloorIds',
  'floorData.mapFeatures[].buildingId',
  'floorData.mapFeatures[].floorId',
  'floorData.rooms[].availability',
];
// Set C: tiny metadata, unread by the browser (under 150 bytes per floor).
const setC = [
  'floorData.schemaVersion',
  'floorData.floor.level',
  'floorData.floor.metersPerUnit',
  'floorData.floor.calibrationStatus',
  'floorData.building.floorIds',
  'floorData.building.name',
  'contents[].presentation.colorGroupId',
];
const sets: Record<string, string[]> = { A: setA, 'A+B': [...setA, ...setB], 'A+B+C': [...setA, ...setB, ...setC] };

function median(values: number[]) { const v = [...values].sort((x, y) => x - y); return v[Math.floor(v.length / 2)]; }
function parseMedian(text: string) {
  for (let i = 0; i < 2; i++) JSON.parse(text);
  const times: number[] = [];
  for (let i = 0; i < 10; i++) { (globalThis as any).gc?.(); const t0 = performance.now(); JSON.parse(text); times.push(performance.now() - t0); }
  return +median(times).toFixed(2);
}
const sha = (v: unknown) => createHash('sha256').update(JSON.stringify(v)).digest('hex');

const built: Built[] = await buildAll();
const { directories, publicFloorBundles } = (() => {
  const r = publicFloorDirectories(built.map(x => x.validated));
  return { directories: r.directories, publicFloorBundles: r.publicFloorBundles };
})();
const floorOptions = publicFloorBundles.map((x: any) => x.floorData.floor);

const out: any = { generatedBy: 'savings.ts', floors: {} };
const rows: string[] = [];
for (const item of built) {
  const { floorId } = item;
  const bodyRaw = b(item.body), bodyGz = gzipSync(item.body).length;
  const info: any = { served: { raw: bodyRaw, gzip: bodyGz, parseMs: parseMedian(item.body) }, sets: {} };
  for (const [name, paths] of Object.entries(sets)) {
    const set = new Set(paths);
    const stripped = { revision: '', bundle: stripPaths(item.bundle, set) };
    stripped.revision = sha(stripped.bundle);
    const text = JSON.stringify(stripped);
    info.sets[name] = { raw: b(text), gzip: gzipSync(text).length, parseMs: parseMedian(text), savedRaw: bodyRaw - b(text), savedGzip: bodyGz - gzipSync(text).length, paths };
  }
  // Initial page payload: publicMapBundle (full floorData and contents, graph trimmed) plus all directories.
  const page = JSON.stringify({ floorBundle: publicMapBundle(item.validated), floorDirectories: directories, floorOptions });
  const pageSets: any = {};
  const pageGz = gzipSync(page).length;
  for (const [name, paths] of Object.entries(sets)) {
    const set = new Set(paths);
    const t = JSON.stringify({ floorBundle: stripPaths(publicMapBundle(item.validated), set), floorDirectories: stripPaths(directories, set), floorOptions });
    pageSets[name] = { raw: b(t), gzip: gzipSync(t).length, parseMs: parseMedian(t), savedRaw: b(page) - b(t), savedGzip: pageGz - gzipSync(t).length };
  }
  info.page = { raw: b(page), gzip: pageGz, parseMs: parseMedian(page), sets: pageSets };
  // Data file as the task names it (raw file text, indented; includes adminAuthoring and no floorData).
  const dataText = readFileSync(`${R}/data/buildings/B03/${floorId}.graph.json`, 'utf8');
  info.dataFile = { path: `data/buildings/B03/${floorId}.graph.json`, bytes: b(dataText), gzip: gzipSync(dataText).length, parseMs: parseMedian(dataText) };
  // Served-source variant of the same data file: what the route actually serves for this floor.
  info.dataVariantBody = { raw: b(item.dataVariantBody), gzip: gzipSync(item.dataVariantBody).length, parseMs: parseMedian(item.dataVariantBody) };
  out.floors[floorId] = info;
  console.log('done', floorId);
}
writeFileSync(new URL('./savings.json', import.meta.url), JSON.stringify(out, null, 2));

// savings.md
const f = (n: number) => n.toLocaleString('en-US');
const L: string[] = [];
L.push('# Slice C savings survey: per-floor bytes and parse time', '', 'Generated by `savings.ts` from the real lib functions. Sizes are the public API body (`{ revision, bundle }`, compact JSON, not gzip-transfer-tuned headers). "Strippable" means the browser never reads it (see `readers.md`); set A is the safe set, B needs a product decision, C is tiny metadata.', '');
for (const floorId of ['GF', '01', '02']) {
  const x = out.floors[floorId];
  L.push(`## Floor ${floorId}`, '', `Served source: ${built.find(b => b.floorId === floorId)!.servedSource}`, '');
  L.push('| Payload | Raw bytes | Gzip bytes | JSON.parse median ms (10 runs) |', '|---|---:|---:|---:|');
  L.push(`| API body now | ${f(x.served.raw)} | ${f(x.served.gzip)} | ${x.served.parseMs} |`);
  for (const name of ['A', 'A+B', 'A+B+C']) {
    const s = x.sets[name];
    L.push(`| API body without ${name} | ${f(s.raw)} (-${f(s.savedRaw)}, ${(100 * s.savedRaw / x.served.raw).toFixed(1)}%) | ${f(s.gzip)} (-${f(s.savedGzip)}, ${(100 * s.savedGzip / x.served.gzip).toFixed(1)}%) | ${s.parseMs} |`);
  }
  L.push(`| Initial page payload now (publicMapBundle + directories, JSON approximation) | ${f(x.page.raw)} | ${f(x.page.gzip)} | ${x.page.parseMs} |`);
  for (const name of ['A', 'A+B+C']) {
    const s = x.page.sets[name];
    L.push(`| Initial page payload without ${name} | ${f(s.raw)} (-${f(s.savedRaw)}) | ${f(s.gzip)} (-${f(s.savedGzip)}) | ${s.parseMs} |`);
  }
  L.push(`| Data file \`${x.dataFile.path}\` (raw file, not what is served) | ${f(x.dataFile.bytes)} | ${f(x.dataFile.gzip)} | ${x.dataFile.parseMs} |`);
  L.push(`| Data-file variant served body (same lib path, data graph forced, no snapshot) | ${f(x.dataVariantBody.raw)} | ${f(x.dataVariantBody.gzip)} | ${x.dataVariantBody.parseMs} |`, '');
}
L.push('Gzip is zlib default level, the same call as the route. Parse times are Node 22 in-process medians, a proxy only (browser main-thread timing differs).', '');
writeFileSync(new URL('./savings.md', import.meta.url), L.join('\n'));
console.log(L.join('\n'));
