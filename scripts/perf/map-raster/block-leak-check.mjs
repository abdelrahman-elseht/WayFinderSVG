// Owns: measurable check that the shipped AVIF has (almost) no drawing ink inside the cut mask (raised-block footprints closed over
// wall-thickness gaps, see scripts/integration/map_cut_mask.py), plus the shared mask helpers used by closed-mask-evidence.mjs.
// Decodes each floor's shipped master.raster.avif in Chromium, rasterizes the cut mask in texture space, erodes it by
// ERODE texels (the tolerance for mask antialiasing and AVIF blur at block borders), and counts ink pixels (alpha >= 128) inside.
// Does not own: the generator (scripts/integration/map-raster.mjs). Usage: node scripts/perf/map-raster/block-leak-check.mjs [out.json]
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as M from '../../integration/map-raster.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
export const ERODE = 4;       // texels (about 6 plan units); border walls inside this band are kept on purpose
export const MAX_LEAK = 50;   // ink pixels allowed per floor after erosion (target 0)
const W = M.RASTER_WIDTH, H = M.RASTER_HEIGHT;

// Rasterizes polygons given as ring lists (exterior + holes, even-odd) in plan coordinates into a texture-space PNG data URL (black on transparent).
export async function ringMask(page, polygons, viewBox) {
  const [vx, vy, vw, vh] = viewBox;
  return page.evaluate(({ polygons, vx, vy, vw, vh, W, H }) => {
    const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
    const context = canvas.getContext('2d'); context.fillStyle = '#000';
    for (const rings of polygons) {
      context.beginPath();
      for (const ring of rings) ring.forEach(([x, y], i) => { const px = (x - vx) / vw * W, py = (y - vy) / vh * H; i ? context.lineTo(px, py) : context.moveTo(px, py); });
      context.fill('evenodd');
    }
    return canvas.toDataURL('image/png');
  }, { polygons, vx, vy, vw, vh, W, H });
}

export async function maskBits(page, sharp, polygons, viewBox) {
  const raw = await sharp(Buffer.from((await ringMask(page, polygons, viewBox)).split(',')[1], 'base64')).ensureAlpha().raw().toBuffer();
  const bits = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) if (raw[i * 4 + 3] > 128) bits[i] = 1;
  return bits;
}

// Raw block footprints and the closed cut mask for one floor, exactly as the generator computes them.
export async function floorMasks(page, sharp, footprints, floor) {
  const data = JSON.parse(readFileSync(path.join(root, `data/buildings/B03/${floor}.json`), 'utf8'));
  const graph = JSON.parse(readFileSync(path.join(root, `data/buildings/B03/${floor}.graph.json`), 'utf8'));
  const blocks = footprints.raisedBlockPolygons(data.rooms, data.mapFeatures ?? []);
  const cut = M.computeCutMask(root, blocks, graph.navigableAreas ?? []);
  return { data, blocks, cut, raw: await maskBits(page, sharp, blocks.map(p => [p]), data.floor.viewBox), closed: await maskBits(page, sharp, cut.polygons, data.floor.viewBox) };
}

// Square erosion of a binary mask (separable min filter).
export function erode(mask, r) {
  const tmp = new Uint8Array(W * H), out = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let v = 1; for (let i = -r; i <= r && v; i++) { const xx = x + i; if (xx < 0 || xx >= W || !mask[y * W + xx]) v = 0; } tmp[y * W + x] = v; }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let v = 1; for (let j = -r; j <= r && v; j++) { const yy = y + j; if (yy < 0 || yy >= H || !tmp[yy * W + x]) v = 0; } out[y * W + x] = v; }
  return out;
}

export async function decodeShipped(page, bytes, sharp) {
  const url = await page.evaluate(async ({ b64, W, H }) => {
    const data = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([data], { type: 'image/avif' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
    canvas.getContext('2d').drawImage(bitmap, 0, 0, W, H); return canvas.toDataURL('image/png');
  }, { b64: bytes.toString('base64'), W, H });
  return sharp(Buffer.from(url.split(',')[1], 'base64')).ensureAlpha().raw().toBuffer();
}

async function main() {
  const out = path.resolve(process.argv[2] ?? path.join(root, 'artifacts/perf/map-raster-2026-12-12/block-leak.json'));
  const sharp = await M.loadSharp(root);
  const browser = await (await M.loadChromium(root)).launch();
  const page = await browser.newPage();
  const footprints = await M.loadBlockFootprints(root);
  const result = { mask: 'closed (footprint union, buffered +r then -r)', erodeTexels: ERODE, maxAllowed: MAX_LEAK, floors: {} };
  for (const floor of ['GF', '01', '02']) {
    const { data, blocks, cut, raw, closed } = await floorMasks(page, sharp, footprints, floor);
    let rawArea = 0, closedArea = 0; for (let i = 0; i < W * H; i++) { rawArea += raw[i]; closedArea += closed[i]; }
    const core = erode(closed, ERODE);
    let coreArea = 0; for (let i = 0; i < core.length; i++) coreArea += core[i];
    const original = await M.renderFloorPixels(page, readFileSync(path.join(root, `apps/web/public/maps/B03/${floor}/master.svg`), 'utf8'), sharp);
    const decoded = await decodeShipped(page, readFileSync(path.join(root, `apps/web/public/maps/B03/${floor}/master.raster.avif`)), sharp);
    let leak = 0, leakOriginal = 0; const where = [];
    for (let i = 0; i < W * H; i++) {
      if (!core[i]) continue;
      if (original.data[i * 4 + 3] >= 128) leakOriginal++;
      if (decoded[i * 4 + 3] >= 128) { leak++; if (where.length < 20) where.push([i % W, Math.floor(i / W)]); }
    }
    result.floors[floor] = {
      blockPolygons: blocks.length, closingRadius: cut.radius, widestClosedGap: cut.widestClosedGap, narrowestCorridor: cut.narrowestCorridor,
      rawFootprintTexels: rawArea, closedMaskTexels: closedArea, erodedClosedMaskTexels: coreArea,
      inkInsideBeforeCut: leakOriginal, inkInsideShipped: leak, pass: leak <= MAX_LEAK, sampleLeakTexels: where,
    };
    console.log(floor, JSON.stringify({ ...result.floors[floor], sampleLeakTexels: undefined }));
  }
  await browser.close();
  writeFileSync(out, `${JSON.stringify(result, null, 2)}\n`);
  if (Object.values(result.floors).some(f => !f.pass)) process.exitCode = 1;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(error => { console.error(error); process.exitCode = 1; });
