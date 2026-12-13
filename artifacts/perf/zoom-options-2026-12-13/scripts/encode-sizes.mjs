// Owns: scratch AVIF encode of the display SVG at 2048x1024, 3072x1536 and 4096x2048 for the zoom-options study.
// Uses the same render/encode helpers as scripts/integration/map-raster.mjs (read-only import; nothing in the repo is written).
// Writes only into artifacts/perf/zoom-options-2026-12-13/. Usage: node encode-sizes.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const evidence = path.resolve(here, '..');
const root = 'F:/projects/WaySvgOpt';
const M = await import(pathToFileURL(path.join(root, 'scripts/integration/map-raster.mjs')).href);
const SIZES = [[2048, 1024], [3072, 1536], [4096, 2048]];
const FLOORS = ['GF', '01'];
const avifDir = path.join(evidence, 'avif');
mkdirSync(avifDir, { recursive: true });

const manifest = M.readManifest(root);
const encode = await M.loadAvifEncoder(root);
const sharp = await M.loadSharp(root);
const browser = await (await M.loadChromium(root)).launch();
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });

// Same drawing call as M.renderFloorPixels, but at the requested size.
async function renderAt(svg, width, height) {
  const dataUrl = await page.evaluate(async ({ svgText, width, height }) => {
    const url = URL.createObjectURL(new Blob([svgText], { type: 'image/svg+xml' }));
    const image = new Image();
    await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = () => reject(new Error('SVG failed to load')); image.src = url; });
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    canvas.getContext('2d').drawImage(image, 0, 0, width, height);
    URL.revokeObjectURL(url);
    return canvas.toDataURL('image/png');
  }, { svgText: svg, width, height });
  const { data, info } = await sharp(Buffer.from(dataUrl.split(',')[1], 'base64')).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

const results = { budget: M.RASTER_BYTE_BUDGET, colourQuality: M.COLOUR_QUALITY, avifOptions: M.AVIF_OPTIONS, floors: {} };
try {
  for (const floor of FLOORS) {
    const dir = path.join(root, 'apps/web/public/maps/B03', floor);
    const masterSvg = readFileSync(path.join(dir, 'master.svg'), 'utf8');
    const displaySvg = readFileSync(path.join(dir, 'master.display.svg'), 'utf8');
    const inkColor = M.svgInkColor(masterSvg);
    const shipped = manifest[`B03/${floor}`];
    results.floors[floor] = { inkColor, shippedQuality: shipped?.quality, shippedBytes: shipped?.bytes, sizes: {} };
    for (const [width, height] of SIZES) {
      const pixels = await renderAt(displaySvg, width, height);
      if (inkColor) M.flattenInkColor(pixels, inkColor);
      const image = { data: new Uint8ClampedArray(pixels.data.buffer, pixels.data.byteOffset, pixels.data.byteLength), width, height };
      // Budget-searched encode (the shipped pipeline's search), timed.
      const t0 = Date.now();
      let fit = null, fitError = null;
      try { fit = await M.encodeToBudget(encode, pixels, M.RASTER_BYTE_BUDGET); } catch (error) { fitError = String(error.message); }
      const searchMs = Date.now() - t0;
      // Bytes at the same alpha quality as the shipped 2048 file, for a like-for-like comparison.
      const sameQ = shipped ? Buffer.from(await encode(image, { ...M.AVIF_OPTIONS, quality: M.COLOUR_QUALITY, qualityAlpha: shipped.quality })) : null;
      const minQ = Buffer.from(await encode(image, { ...M.AVIF_OPTIONS, quality: M.COLOUR_QUALITY, qualityAlpha: 0 }));
      const chosen = fit ?? { bytes: minQ, quality: 0 };
      const file = path.join(avifDir, `${floor}-${width}.avif`);
      writeFileSync(file, chosen.bytes);
      // Decoded-to-PNG copy is made by crops.mjs; keep the raw pixel size here for the crop maths.
      results.floors[floor].sizes[width] = {
        width, height, file,
        fitsBudget: Boolean(fit), budgetError: fitError,
        bytes: chosen.bytes.length, qualityAlpha: chosen.quality,
        searchMs,
        bytesAtShippedQuality: sameQ?.length ?? null,
        bytesAtQualityZero: minQ.length,
      };
      console.log(floor, width, JSON.stringify(results.floors[floor].sizes[width]));
    }
  }
} finally {
  await browser.close();
}
const out = path.join(evidence, 'raw', 'encode-sizes.json');
mkdirSync(path.dirname(out), { recursive: true });
writeFileSync(out, `${JSON.stringify(results, null, 2)}\n`);
console.log('wrote', out);
