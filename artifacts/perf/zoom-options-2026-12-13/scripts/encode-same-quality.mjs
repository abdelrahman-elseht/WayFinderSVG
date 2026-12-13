// Owns: GF 3072 and 4096 AVIFs at the shipped alpha quality (35), so crops compare resolution at equal encoder settings.
// Same helpers as scripts/integration/map-raster.mjs (read-only import). Writes only into the evidence folder.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const evidence = path.resolve(here, '..');
const root = 'F:/projects/WaySvgOpt';
const M = await import(pathToFileURL(path.join(root, 'scripts/integration/map-raster.mjs')).href);
const encode = await M.loadAvifEncoder(root);
const sharp = await M.loadSharp(root);
const browser = await (await M.loadChromium(root)).launch();
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
const svg = readFileSync(path.join(root, 'apps/web/public/maps/B03/GF/master.display.svg'), 'utf8');
const inkColor = M.svgInkColor(readFileSync(path.join(root, 'apps/web/public/maps/B03/GF/master.svg'), 'utf8'));
const out = {};
try {
  for (const [width, height] of [[3072, 1536], [4096, 2048]]) {
    const dataUrl = await page.evaluate(async ({ svgText, width, height }) => {
      const url = URL.createObjectURL(new Blob([svgText], { type: 'image/svg+xml' }));
      const image = new Image();
      await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = () => reject(new Error('svg')); image.src = url; });
      const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
      canvas.getContext('2d').drawImage(image, 0, 0, width, height);
      return canvas.toDataURL('image/png');
    }, { svgText: svg, width, height });
    const { data, info } = await sharp(Buffer.from(dataUrl.split(',')[1], 'base64')).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const pixels = { data, width: info.width, height: info.height };
    if (inkColor) M.flattenInkColor(pixels, inkColor);
    const image = { data: new Uint8ClampedArray(pixels.data.buffer, pixels.data.byteOffset, pixels.data.byteLength), width, height };
    const bytes = Buffer.from(await encode(image, { ...M.AVIF_OPTIONS, quality: M.COLOUR_QUALITY, qualityAlpha: 35 }));
    writeFileSync(path.join(evidence, 'avif', `GF-${width}-q35.avif`), bytes);
    out[width] = { bytes: bytes.length, qualityAlpha: 35 };
    console.log(width, bytes.length);
  }
} finally { await browser.close(); }
writeFileSync(path.join(evidence, 'raw', 'encode-same-quality.json'), JSON.stringify(out, null, 2) + '\n');
