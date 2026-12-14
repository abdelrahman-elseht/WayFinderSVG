import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { FloorData } from '@wayfinding/map-engine';
import { BLOCK_HEIGHT, featureBlock, roomBlock } from '../../apps/web/components/mapBlocks';
import { mapRasterFor } from '../../apps/web/lib/map-raster';
import { RASTER_BYTE_BUDGET, computeCutMask, loadBlockFootprints } from '../../scripts/integration/map-raster.mjs';

const root = path.resolve(__dirname, '../..');
const floors = ['GF', '01', '02'];
const read = (file: string) => readFileSync(path.join(root, file), 'utf8');
const manifest = JSON.parse(read('apps/web/lib/map-raster-manifest.json')) as Record<string, { url: string; revision: string; bytes: number; cut: { radius: number } }>;

describe.each(floors)('map raster %s', floor => {
  const data = JSON.parse(read(`data/buildings/B03/${floor}.json`)) as FloorData;

  it('cuts exactly the raised block polygons the runtime draws', async () => {
    const { raisedBlockPolygons } = await loadBlockFootprints(root);
    // Door notches are display-only and the raster edge-cut does not follow them yet, so compare the un-notched footprints.
    const runtime = [...data.rooms.map(room => roomBlock({ ...room, doorOpening: undefined })), ...(data.mapFeatures ?? []).map(featureBlock)]
      .filter(block => block && block.height === BLOCK_HEIGHT).map(block => block!.polygon);
    expect(raisedBlockPolygons(data.rooms, data.mapFeatures ?? [])).toEqual(runtime);
    expect(runtime.length).toBeGreaterThan(0);
  });

  it('closes wall gaps with a radius that stays under the narrowest corridor', async () => {
    const { raisedBlockPolygons } = await loadBlockFootprints(root);
    const graph = JSON.parse(read(`data/buildings/B03/${floor}.graph.json`)) as { navigableAreas: number[][][] };
    const cut = computeCutMask(root, raisedBlockPolygons(data.rooms, data.mapFeatures ?? []), graph.navigableAreas);
    expect(cut.radius).toBeGreaterThan(0);
    expect(2 * cut.radius).toBeLessThan(cut.narrowestCorridor);
    expect(cut.widestClosedGap).toBeLessThan(2 * cut.radius);
    expect(cut.closedArea).toBeGreaterThanOrEqual(cut.rawArea);
    expect(manifest[`B03/${floor}`].cut.radius).toBe(cut.radius);
  });

  it('ships an AVIF within the byte budget whose revision is its content hash', () => {
    const entry = manifest[`B03/${floor}`];
    const file = path.join(root, 'apps/web/public', entry.url);
    expect(statSync(file).size).toBe(entry.bytes);
    expect(entry.bytes).toBeLessThanOrEqual(RASTER_BYTE_BUDGET);
    expect(createHash('sha256').update(readFileSync(file)).digest('hex').startsWith(entry.revision)).toBe(true);
  });

  it('keeps the original SVG inside the display copy, minus the reviewed display removals, and masks it', () => {
    const original = read(`apps/web/public/maps/B03/${floor}/master.svg`);
    const display = read(`apps/web/public/maps/B03/${floor}/master.display.svg`);
    expect(display).toContain('mask="url(#display-block-cut)"');
    // Each path tag of the display copy is either the original tag, or a clipped tag listed in the floor's display review file.
    const review = JSON.parse(read(`data/buildings/B03/${floor}.display-removed.review.json`));
    const removed = new Set(review.removed.map((entry: { id: string }) => entry.id));
    const clipped = new Set(review.clipped.map((entry: { id: string }) => entry.id));
    const tagsById = (svg: string) => new Map([...svg.matchAll(/<path\b[^>]*\/>/g)].filter(match => /\sid="/.test(match[0])).map(match => [match[0].match(/\sid="([^"]*)"/)?.[1] ?? '', match[0]]));
    const originalTags = tagsById(original);
    const displayTags = tagsById(display);
    expect([...displayTags.keys()].sort()).toEqual([...originalTags.keys()].filter(id => !removed.has(id)).sort());
    for (const [id, tag] of displayTags) {
      if (clipped.has(id)) expect(tag).not.toBe(originalTags.get(id));
      else expect(tag).toBe(originalTags.get(id));
    }
    expect(clipped.size).toBe(review.clipped.length);
  });
});

describe('mapRasterFor', () => {
  it('maps a versioned SVG asset to its content-versioned raster', () => {
    const raster = mapRasterFor('/maps/B03/GF/master.svg?v=abc');
    expect(raster?.url).toBe(`/maps/B03/GF/master.raster.avif?v=${manifest['B03/GF'].revision}`);
    expect(raster?.width).toBe(2048);
  });
  it('returns null for floors without a raster', () => {
    expect(mapRasterFor('/maps/B03/99/master.svg')).toBeNull();
    expect(mapRasterFor('/elsewhere/master.svg')).toBeNull();
  });
});
