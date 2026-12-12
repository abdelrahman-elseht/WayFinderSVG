// Owns: quality evidence for the shipped map raster: lossless render vs 12 KB / 24 KB / 48 KB AVIF, side-by-side crops,
// SSIM and mean absolute difference, plus 1920x1080 before/after drawing-layer crops with block outlines.
// Does not own: the generator (scripts/integration/map-raster.mjs) or runtime loading. Output only; changes no repo assets.
// Usage: node scripts/perf/map-raster/quality-report.mjs <outDir>
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as M from '../../integration/map-raster.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const outDir = path.resolve(process.argv[2] ?? path.join(root, 'artifacts/perf/map-raster-2026-12-12/quality'));
const BACKING = [0xF5, 0xF9, 0xFA];
const BUDGETS = [M.CANDIDATE_BYTE_BUDGET, M.RASTER_BYTE_BUDGET]; // 35 KB candidate (not shipped) and the shipped budget
const W = M.RASTER_WIDTH, H = M.RASTER_HEIGHT;

async function decodeInBrowser(page, bytes, sharp) {
  const url = await page.evaluate(async ({ b64, w, h }) => {
    const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/avif' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
    const context = canvas.getContext('2d'); context.drawImage(bitmap, 0, 0, w, h);
    return canvas.toDataURL('image/png');
  }, { b64: bytes.toString('base64'), w: W, h: H });
  return (await sharp(Buffer.from(url.split(',')[1], 'base64')).ensureAlpha().raw().toBuffer());
}

// Composite RGBA over the page-like backing colour, return luma (0..255) and RGB.
function composite(rgba) {
  const luma = new Float32Array(W * H), rgb = new Uint8Array(W * H * 3);
  for (let i = 0, p = 0; i < W * H; i++, p += 4) {
    const a = rgba[p + 3] / 255;
    for (let c = 0; c < 3; c++) rgb[i * 3 + c] = Math.round(rgba[p + c] * a + BACKING[c] * (1 - a));
    luma[i] = .299 * rgb[i * 3] + .587 * rgb[i * 3 + 1] + .114 * rgb[i * 3 + 2];
  }
  return { luma, rgb };
}

// Mean SSIM over 8x8 windows (stride 4), standard constants for an 8-bit range.
function ssim(a, b) {
  const c1 = 6.5025, c2 = 58.5225; let total = 0, count = 0;
  for (let y = 0; y + 8 <= H; y += 4) for (let x = 0; x + 8 <= W; x += 4) {
    let ma = 0, mb = 0;
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { const k = (y + j) * W + x + i; ma += a[k]; mb += b[k]; }
    ma /= 64; mb /= 64; let va = 0, vb = 0, cov = 0;
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { const k = (y + j) * W + x + i; va += (a[k] - ma) ** 2; vb += (b[k] - mb) ** 2; cov += (a[k] - ma) * (b[k] - mb); }
    va /= 63; vb /= 63; cov /= 63;
    total += ((2 * ma * mb + c1) * (2 * cov + c2)) / ((ma * ma + mb * mb + c1) * (va + vb + c2)); count++;
  }
  return total / count;
}

// Fraction of reference ink (alpha>=128) pixels that are still ink in the candidate, and the share of candidate ink with no reference ink within 1 px.
function inkOverlap(ref, cand) {
  let refInk = 0, kept = 0, candInk = 0, extra = 0;
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const k = (y * W + x) * 4 + 3;
    const near = (data) => { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (data[k + (j * W + i) * 4] >= 128) return true; return false; };
    if (ref[k] >= 128) { refInk++; if (near(cand)) kept++; }
    if (cand[k] >= 128) { candInk++; if (!near(ref)) extra++; }
  }
  return { recall: kept / refInk, spurious: extra / Math.max(candInk, 1) };
}

// Three 400x400 windows with the most ink that do not overlap, so crops show thin walls and edges.
function pickCrops(ref) {
  const cells = [];
  for (let y = 0; y + 400 <= H; y += 100) for (let x = 0; x + 400 <= W; x += 100) {
    let sum = 0; for (let j = 0; j < 400; j += 4) for (let i = 0; i < 400; i += 4) if (ref[((y + j) * W + x + i) * 4 + 3] > 128) sum++;
    cells.push({ x, y, sum });
  }
  cells.sort((a, b) => b.sum - a.sum);
  const picked = [];
  for (const cell of cells) if (picked.every(p => Math.abs(p.x - cell.x) >= 400 || Math.abs(p.y - cell.y) >= 400)) picked.push(cell);
  return picked.slice(0, 3);
}

// Panel on the backing colour; block footprints (texel-space polygons) are tinted amber with a thin red outline so interior vs border ink is obvious.
async function onBacking(sharp, rgba, region, texelPolygons) {
  let image = sharp(rgba, { raw: { width: W, height: H, channels: 4 } });
  if (region) image = image.extract({ left: region.x, top: region.y, width: 400, height: 400 });
  const flat = await image.flatten({ background: { r: BACKING[0], g: BACKING[1], b: BACKING[2] } }).png().toBuffer();
  if (!texelPolygons) return flat;
  const box = region ? `${region.x} ${region.y} 400 400` : `0 0 ${W} ${H}`;
  const shapes = texelPolygons.map(p => `<polygon points="${p.map(q => q.map(v => v.toFixed(1)).join(',')).join(' ')}" fill="rgba(255,190,0,.16)" stroke="#d62828" stroke-width="${region ? 1 : 2}"/>`).join('');
  const overlay = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${region ? 400 : W}" height="${region ? 400 : H}" viewBox="${box}">${shapes}</svg>`);
  return sharp(flat).composite([{ input: overlay }]).png().toBuffer();
}

async function sideBySide(sharp, buffers, labels, scale = 1) {
  const meta = await sharp(buffers[0]).metadata();
  const w = Math.round(meta.width * scale), h = Math.round(meta.height * scale), pad = 28;
  const parts = await Promise.all(buffers.map(async (b, i) => ({ input: await sharp(b).resize(w, h, { kernel: 'nearest' }).png().toBuffer(), left: i * (w + 6), top: pad })));
  const text = labels.map((label, i) => `<text x="${i * (w + 6) + 4}" y="20" font-family="Arial" font-size="16" fill="#111">${label}</text>`).join('');
  const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${buffers.length * (w + 6)}" height="${pad}">${text}</svg>`);
  return sharp({ create: { width: buffers.length * (w + 6), height: h + pad, channels: 3, background: '#ffffff' } }).composite([{ input: svg, left: 0, top: 0 }, ...parts]).png().toBuffer();
}

// 1920x1080 drawing layers laid out like the map plane (stretched to the viewBox ratio), each with the raised-block outlines.
// items: [{ file, mime, bytes }]; one PNG per item.
async function drawingLayers(page, items, polygons, viewBox) {
  const [vx, vy, vw, vh] = viewBox;
  const scale = Math.min(1920 / vw, 1080 / vh);
  const width = Math.round(vw * scale), height = Math.round(vh * scale);
  const outlines = polygons.map(p => `<polygon points="${p.map(([x, y]) => `${x},${y}`).join(' ')}" fill="rgba(255,190,0,.16)" stroke="#d62828" stroke-width="${1 / scale}"/>`).join('');
  const overlay = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox.join(' ')}" style="position:absolute;inset:0;width:100%;height:100%">${outlines}</svg>`;
  for (const { file, mime, bytes } of items) {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.setContent(`<body style="margin:0;background:#f6f7f2"><div style="position:relative;width:${width}px;height:${height}px"><img id="m" src="data:${mime};base64,${bytes.toString('base64')}" style="position:absolute;inset:0;width:100%;height:100%">${overlay}</div></body>`);
    await page.evaluate(() => document.getElementById('m').decode());
    writeFileSync(path.join(outDir, file), await page.screenshot({ clip: { x: 0, y: 0, width, height } }));
  }
}

async function main() {
  mkdirSync(outDir, { recursive: true });
  const sharp = await M.loadSharp(root);
  const browser = await (await M.loadChromium(root)).launch();
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  const encodeModule = await M.loadAvifEncoder(root);
  const footprints = await M.loadBlockFootprints(root);
  const manifest = M.readManifest(root);
  const results = {};
  for (const floor of ['GF', '01', '02']) {
    const key = `B03/${floor}`, tag = `B03-${floor}`;
    const data = JSON.parse(readFileSync(path.join(root, `data/buildings/B03/${floor}.json`), 'utf8'));
    const original = readFileSync(path.join(root, `apps/web/public/maps/B03/${floor}/master.svg`), 'utf8');
    const display = readFileSync(path.join(root, `apps/web/public/maps/B03/${floor}/master.display.svg`), 'utf8');
    const polygons = footprints.raisedBlockPolygons(data.rooms, data.mapFeatures ?? []);
    const inkColor = manifest[key].inkColor;
    const ref = await M.renderFloorPixels(page, display, sharp);
    if (inkColor) M.flattenInkColor(ref, inkColor);
    const before = await M.renderFloorPixels(page, original, sharp);
    const refComposite = composite(ref.data);
    const variants = [];
    for (const budget of BUDGETS) {
      const { bytes, quality } = await M.encodeToBudget(encodeModule, ref, budget);
      const decoded = await decodeInBrowser(page, bytes, sharp);
      const comp = composite(decoded);
      let mae = 0, maeAlpha = 0;
      for (let i = 0; i < W * H; i++) { mae += Math.abs(comp.luma[i] - refComposite.luma[i]); maeAlpha += Math.abs(decoded[i * 4 + 3] - ref.data[i * 4 + 3]); }
      if (budget === M.CANDIDATE_BYTE_BUDGET) { mkdirSync(path.join(outDir, 'candidates'), { recursive: true }); writeFileSync(path.join(outDir, 'candidates', `${floor}-master.raster.${Math.round(budget / 1024)}KB.avif`), bytes); }
      variants.push({ budget, file: bytes, bytes: bytes.length, alphaQuality: quality, decoded, ssimLuma: ssim(refComposite.luma, comp.luma), maeLuma: mae / (W * H), maeAlpha: maeAlpha / (W * H), ...inkOverlap(ref.data, decoded) });
    }
    // Colour fidelity of fully opaque ink after decode.
    let n = 0; const sum = [0, 0, 0];
    for (let i = 0; i < W * H; i++) if (variants[1].decoded[i * 4 + 3] === 255) { n++; for (let c = 0; c < 3; c++) sum[c] += variants[1].decoded[i * 4 + c]; }
    const [vx, vy, vw, vh] = data.floor.viewBox;
    const texel = polygons.map(p => p.map(([x, y]) => [(x - vx) / vw * W, (y - vy) / vh * H]));
    const kb = v => `${(v.bytes / 1024).toFixed(1)} KB (${v.bytes} B)`;
    const [candidate, shipped] = variants;
    const labels = ['original (uncut)', 'cut, lossless', `${kb(candidate)} candidate`, `${kb(shipped)} SHIPPED`];
    const half = [await onBacking(sharp, before.data, null, texel), await onBacking(sharp, ref.data, null, texel), await onBacking(sharp, candidate.decoded, null, texel), await onBacking(sharp, shipped.decoded, null, texel)];
    writeFileSync(path.join(outDir, `${floor}-full.png`), await sideBySide(sharp, half, labels, .25));
    const crops = pickCrops(ref.data);
    for (const [index, crop] of crops.entries()) {
      const buffers = [await onBacking(sharp, before.data, crop, texel), await onBacking(sharp, ref.data, crop, texel), ...await Promise.all(variants.map(v => onBacking(sharp, v.decoded, crop, texel)))];
      writeFileSync(path.join(outDir, `${floor}-crop${index + 1}-x${crop.x}-y${crop.y}.png`), await sideBySide(sharp, buffers, labels, 1));
    }
    if (floor === 'GF') for (const id of ['B03-GF-G-41', 'B03-GF-G-12']) {
      // Stall partitions: slits in the room polygon itself. Ink survives only in the slits/border band, never in the eroded interior.
      const room = data.rooms.find(r => r.id === id); const poly = room.polygon.map(([x, y]) => [(x - vx) / vw * W, (y - vy) / vh * H]);
      const x0 = Math.max(0, Math.floor(Math.min(...poly.map(q => q[0])) - 20)), y0 = Math.max(0, Math.floor(Math.min(...poly.map(q => q[1])) - 20));
      const w = Math.min(W - x0, Math.ceil(Math.max(...poly.map(q => q[0])) + 20) - x0), h = Math.min(H - y0, Math.ceil(Math.max(...poly.map(q => q[1])) + 20) - y0), z = 6;
      const base = await sharp(variants[1].decoded, { raw: { width: W, height: H, channels: 4 } }).extract({ left: x0, top: y0, width: w, height: h }).flatten({ background: { r: BACKING[0], g: BACKING[1], b: BACKING[2] } }).resize(w * z, h * z, { kernel: 'nearest' }).png().toBuffer();
      const outline = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w * z}" height="${h * z}" viewBox="${x0} ${y0} ${w} ${h}"><polygon points="${poly.map(q => q.join(',')).join(' ')}" fill="rgba(255,190,0,.16)" stroke="#d62828" stroke-width=".4"/></svg>`);
      writeFileSync(path.join(outDir, `${floor}-slit-proof-${id}.png`), await sharp(base).composite([{ input: outline }]).png().toBuffer());
    }
    const shippedFile = readFileSync(path.join(root, 'apps/web/public/maps/B03', floor, 'master.raster.avif'));
    if (!shippedFile.equals(shipped.file)) console.warn(`${floor}: shipped file differs from a fresh ${shipped.budget}-byte encode (regenerate with npm run raster:maps)`);
    await drawingLayers(page, [
      { file: `${floor}-drawing-layer-before-original.png`, mime: 'image/svg+xml', bytes: Buffer.from(original) },
      { file: `${floor}-drawing-layer-35KB-candidate.png`, mime: 'image/avif', bytes: candidate.file },
      { file: `${floor}-drawing-layer-46KB-shipped.png`, mime: 'image/avif', bytes: shippedFile },
    ], polygons, data.floor.viewBox);
    // One sheet to choose by: cut lossless | 35 KB | 46 KB on the densest corridor / outer-edge window, labelled with byte sizes.
    const dense = crops[0];
    writeFileSync(path.join(outDir, `${floor}-compare-35-vs-46.png`), await sideBySide(sharp, [await onBacking(sharp, ref.data, dense, texel), await onBacking(sharp, candidate.decoded, dense, texel), await onBacking(sharp, shipped.decoded, dense, texel)], ['cut, lossless', `35 KB candidate: ${candidate.bytes} B (q${candidate.alphaQuality})`, `46 KB shipped: ${shipped.bytes} B (q${shipped.alphaQuality})`], 1.5));
    let inkBefore = 0, inkAfter = 0;
    for (let i = 3; i < W * H * 4; i += 4) { if (before.data[i] > 128) inkBefore++; if (ref.data[i] > 128) inkAfter++; }
    results[floor] = {
      shipped: manifest[key].bytes, inkPixelsBeforeCut: inkBefore, inkPixelsAfterCut: inkAfter, decodedOpaqueInkRgb: n ? sum.map(v => Math.round(v / n)) : null, expectedInk: inkColor, crops,
      variants: variants.map(({ decoded, file, ...rest }) => rest),
    };
    console.log(floor, JSON.stringify(results[floor].variants.map(v => ({ b: v.bytes, q: v.alphaQuality, ssim: +v.ssimLuma.toFixed(4), maeL: +v.maeLuma.toFixed(3), recall: +v.recall.toFixed(3) }))));
  }
  writeFileSync(path.join(outDir, 'similarity.json'), `${JSON.stringify(results, null, 2)}\n`);
  await browser.close();
}

main().catch(error => { console.error(error); process.exitCode = 1; });
