// Builds the same public bundle the route serves for each floor, using the real lib functions.
// Run from repo root with: node --experimental-strip-types --import <evidence>/register.mjs <evidence>/bundles.ts
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { publishedNavigation } from '../../../apps/web/lib/navigation-store.ts';
import { publicNavigationBundle, publicNavigationRevision } from '../../../apps/web/lib/public-navigation-bundle.ts';
import { validateFloorBundle } from '../../../packages/map-engine/src/validate.ts';

const R = 'F:/projects/WaySvgOpt';
const readJson = (p: string) => JSON.parse(readFileSync(`${R}/${p}`, 'utf8'));
const floors = ['GF', '01', '02'] as const;
type FloorId = typeof floors[number];
const fileFloor = (f: FloorId) => f === 'GF' ? 'GF' : f;

export type Built = { floorId: FloorId; validated: any; body: string; bundle: any; revision: string; dataVariantBody: string; dataVariantBundle: any; servedSource: string };

export async function buildAll(): Promise<Built[]> {
  const out: Built[] = [];
  for (const floorId of floors) {
    const floor = readJson(`data/buildings/B03/${fileFloor(floorId)}.json`);
    const graph = readJson(`data/buildings/B03/${fileFloor(floorId)}.graph.json`);
    // publicContent falls back to canonical content when no CMS override exists (.data/content-overrides is empty).
    const contents = readJson(`content/B03/${floorId}.json`);
    const bundle = await publishedNavigation(floorId, floor, graph, contents);
    const publicBundle = publicNavigationBundle(bundle);
    const revision = publicNavigationRevision(publicBundle);
    const body = JSON.stringify({ revision, bundle: publicBundle });
    // Source the route actually reads: snapshot for 01/02 if present, else the data files.
    const snapshotPath = `.data/navigation/B03-GF.json.${floorId}`;
    let servedSource = `data/buildings/B03/${fileFloor(floorId)}.graph.json (+ canonical content)`;
    try { readFileSync(`${R}/${snapshotPath}`); servedSource = `${snapshotPath} (published snapshot) + content/B03/${floorId}.json`; } catch { /* no snapshot */ }
    if (floorId === 'GF') servedSource = `data/buildings/B03/GF.graph.json (no snapshot file B03-GF.json present) + content/B03/GF.json`;
    // Data-file variant: same lib path with the data graph forced (ignores any snapshot), for comparison.
    const dataBundle = publicNavigationBundle(validateFloorBundle(floor, graph, contents, { allowUnsafeGeometry: floorId !== '02' }));
    const dataVariantBody = JSON.stringify({ revision: publicNavigationRevision(dataBundle), bundle: dataBundle });
    out.push({ floorId, validated: bundle, body, bundle: publicBundle, revision, dataVariantBody, dataVariantBundle: dataBundle, servedSource });
  }
  return out;
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}` || process.argv[1]?.endsWith('bundles.ts')) {
  const built = await buildAll();
  for (const b of built) {
    console.log(b.floorId, b.servedSource, 'raw', Buffer.byteLength(b.body), 'gzip', gzipSync(b.body).length, '| dataVariant raw', Buffer.byteLength(b.dataVariantBody), 'gzip', gzipSync(b.dataVariantBody).length);
  }
}
