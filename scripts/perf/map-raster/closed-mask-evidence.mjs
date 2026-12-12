// Owns: evidence that the closed cut mask clears wall-thickness gaps between blocks but keeps corridor columns, corridors and open areas.
// Per floor: counts small drawing objects (connected ink components, squarish, <= 45 texels) outside vs inside the cut gaps, how many survive
// in the shipped AVIF, and writes three between-block-wall crops and three corridor-column crops (before | after, shipped file).
// Does not own: the generator or the mask maths (scripts/integration/map-raster.mjs, map_cut_mask.py). Usage: node closed-mask-evidence.mjs <outDir>
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as M from '../../integration/map-raster.mjs';
import { decodeShipped, floorMasks } from './block-leak-check.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const outDir = path.resolve(process.argv[2] ?? path.join(root, 'artifacts/perf/map-raster-2026-12-12/closed-mask'));
const W = M.RASTER_WIDTH, H = M.RASTER_HEIGHT, BACKING = { r: 0xF5, g: 0xF9, b: 0xFA };
const MAX_OBJECT = 45, MIN_OBJECT = 5, CROP = 240, ZOOM = 2;

// 8-connected components of ink (alpha >= 128).
function components(rgba) {
  const label = new Int32Array(W * H), found = [];
  const stack = [];
  for (let start = 0; start < W * H; start++) {
    if (label[start] || rgba[start * 4 + 3] < 128) continue;
    const id = found.length + 1; label[start] = id; stack.push(start);
    const pixels = []; let x0 = W, y0 = H, x1 = 0, y1 = 0;
    while (stack.length) {
      const index = stack.pop(); pixels.push(index);
      const x = index % W, y = (index - x) / W;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const xx = x + i, yy = y + j; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
        const next = yy * W + xx; if (!label[next] && rgba[next * 4 + 3] >= 128) { label[next] = id; stack.push(next); }
      }
    }
    found.push({ pixels, x0, y0, x1, y1, w: x1 - x0 + 1, h: y1 - y0 + 1 });
  }
  return found;
}

const smallSquarish = c => c.w <= MAX_OBJECT && c.h <= MAX_OBJECT && c.w >= MIN_OBJECT && c.h >= MIN_OBJECT && Math.max(c.w, c.h) / Math.min(c.w, c.h) <= 2.5;
const centre = c => [Math.round((c.x0 + c.x1) / 2), Math.round((c.y0 + c.y1) / 2)];
const survives = (c, shipped) => c.pixels.filter(i => shipped[i * 4 + 3] >= 128).length / c.pixels.length;

async function panel(sharp, rgba, [cx, cy], overlay) {
  const left = Math.max(0, Math.min(W - CROP, cx - CROP / 2)), top = Math.max(0, Math.min(H - CROP, cy - CROP / 2));
  const flat = await sharp(rgba, { raw: { width: W, height: H, channels: 4 } }).extract({ left, top, width: CROP, height: CROP }).flatten({ background: BACKING }).resize(CROP * ZOOM, CROP * ZOOM, { kernel: 'nearest' }).png().toBuffer();
  const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${CROP * ZOOM}" height="${CROP * ZOOM}" viewBox="${left} ${top} ${CROP} ${CROP}">${overlay}</svg>`);
  return sharp(flat).composite([{ input: svg }]).png().toBuffer();
}

async function sheet(sharp, file, panels, labels) {
  const size = CROP * ZOOM, pad = 26;
  const text = labels.map((l, i) => `<text x="${i * (size + 6) + 4}" y="19" font-family="Arial" font-size="15" fill="#111">${l}</text>`).join('');
  const top = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${panels.length * (size + 6)}" height="${pad}">${text}</svg>`);
  writeFileSync(path.join(outDir, file), await sharp({ create: { width: panels.length * (size + 6), height: size + pad, channels: 3, background: '#fff' } })
    .composite([{ input: top, left: 0, top: 0 }, ...panels.map((input, i) => ({ input, left: i * (size + 6), top: pad }))]).png().toBuffer());
}

async function main() {
  mkdirSync(outDir, { recursive: true });
  const sharp = await M.loadSharp(root);
  const browser = await (await M.loadChromium(root)).launch();
  const page = await browser.newPage();
  const footprints = await M.loadBlockFootprints(root);
  const result = {};
  for (const floor of ['GF', '01', '02']) {
    const { data, blocks, cut, raw, closed } = await floorMasks(page, sharp, footprints, floor);
    const original = await M.renderFloorPixels(page, readFileSync(path.join(root, `apps/web/public/maps/B03/${floor}/master.svg`), 'utf8'), sharp);
    const shipped = await decodeShipped(page, readFileSync(path.join(root, `apps/web/public/maps/B03/${floor}/master.raster.avif`)), sharp);
    const small = components(original.data).filter(smallSquarish);
    const touchesMask = (c, mask) => c.pixels.some(i => mask[i]);
    const insideRaw = small.filter(c => c.pixels.some(i => raw[i]));
    const gapObjects = small.filter(c => !c.pixels.some(i => raw[i]) && c.pixels.some(i => closed[i]));
    const openObjects = small.filter(c => !touchesMask(c, closed));
    const viewBox = data.floor.viewBox;
    const outline = `<g fill="none" stroke-width="1">${blocks.map(p => `<polygon points="${p.map(([x, y]) => `${((x - viewBox[0]) / viewBox[2] * W).toFixed(1)},${((y - viewBox[1]) / viewBox[3] * H).toFixed(1)}`).join(' ')}" stroke="#d62828"/>`).join('')}${cut.polygons.map(rings => `<path d="${rings.map(ring => `M${ring.map(([x, y]) => `${((x - viewBox[0]) / viewBox[2] * W).toFixed(1)},${((y - viewBox[1]) / viewBox[3] * H).toFixed(1)}`).join('L')}Z`).join('')}" fill-rule="evenodd" stroke="#1a59ad" stroke-dasharray="3 2"/>`).join('')}</g>`;
    const keptOpen = openObjects.filter(c => survives(c, shipped) >= .5);
    const keptGap = gapObjects.filter(c => survives(c, shipped) >= .5);
    // Crops: largest gap-fill regions that contain original ink, and the biggest open-area objects (corridor columns).
    const gapCandidates = gapObjects.sort((a, b) => b.pixels.length - a.pixels.length);
    const columnCandidates = openObjects.sort((a, b) => b.pixels.length - a.pixels.length);
    const pick = list => { const out = []; for (const c of list) if (out.every(o => Math.hypot(centre(o)[0] - centre(c)[0], centre(o)[1] - centre(c)[1]) > CROP)) out.push(c); return out.slice(0, 3); };
    for (const [kind, list] of [['between-blocks', pick(gapCandidates)], ['corridor-columns', pick(columnCandidates)]]) {
      for (const [index, c] of list.entries()) {
        const at = centre(c);
        await sheet(sharp, `${floor}-${kind}-${index + 1}.png`, [await panel(sharp, original.data, at, outline), await panel(sharp, shipped, at, outline)],
          ['before: original drawing', 'after: shipped AVIF']);
      }
    }
    result[floor] = {
      closingRadius: cut.radius, widestClosedGap: cut.widestClosedGap, narrowestCorridor: cut.narrowestCorridor, openVoidPairs: cut.openVoidPairs,
      smallObjectsTotal: small.length, insideBlocksBefore: insideRaw.length,
      betweenBlockObjectsBefore: gapObjects.length, betweenBlockObjectsAfter: keptGap.length,
      corridorColumnsBefore: openObjects.length, corridorColumnsKeptAfter: keptOpen.length, corridorColumnsLost: openObjects.length - keptOpen.length,
    };
    console.log(floor, JSON.stringify(result[floor]));
  }
  await browser.close();
  writeFileSync(path.join(outDir, 'closed-mask-evidence.json'), `${JSON.stringify(result, null, 2)}\n`);
}
main().catch(error => { console.error(error); process.exitCode = 1; });
