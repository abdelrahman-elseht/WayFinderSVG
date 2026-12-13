// Owns: Chromium/sharp side of the crop study: decodes each AVIF to PNG (what the GPU would read), renders master.display.svg
// to the GF canvas size for max zoom, and draws the SVG vector straight to the screen-space crop using the affine in crop-params.json.
// Run after crops.py --params. Writes only into the evidence folder. Usage: node crops-render.mjs
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const evidence = path.resolve(here, '..');
const root = 'F:/projects/WaySvgOpt';
const raw = path.join(evidence, 'raw');
const M = await import(pathToFileURL(path.join(root, 'scripts/integration/map-raster.mjs')).href);
const params = JSON.parse(readFileSync(path.join(raw, 'crop-params.json'), 'utf8'));
const sharp = await M.loadSharp(root);

// 1) AVIF -> PNG (lossless copy of what the decoder returns).
const decodes = [
  ['GF-2048', path.join(root, 'apps/web/public/maps/B03/GF/master.raster.avif')],
  ['GF-3072', path.join(evidence, 'avif/GF-3072.avif')],
  ['GF-4096', path.join(evidence, 'avif/GF-4096.avif')],
];
for (const [name, file] of decodes) {
  const info = await sharp(file).ensureAlpha().png().toFile(path.join(raw, `decoded-${name}.png`));
  console.log('decoded', name, info.width, info.height);
}

const browser = await (await M.loadChromium(root)).launch();
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
try {
  const svg = readFileSync(path.join(root, 'apps/web/public/maps/B03/GF/master.display.svg'), 'utf8');
  const [w, h] = params.svg_canvas_GF;
  // 2) SVG rasterised at the size needed for max zoom (plan-aligned texture, sampled like the other rasters).
  const canvasPng = await page.evaluate(async ({ svgText, width, height }) => {
    const url = URL.createObjectURL(new Blob([svgText], { type: 'image/svg+xml' }));
    const image = new Image();
    await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = () => reject(new Error('svg')); image.src = url; });
    const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
    canvas.getContext('2d').drawImage(image, 0, 0, width, height);
    return canvas.toDataURL('image/png');
  }, { svgText: svg, width: w, height: h });
  writeFileSync(path.join(raw, 'svg-canvas-GF.png'), Buffer.from(canvasPng.split(',')[1], 'base64'));

  // 3) Reference: SVG vector drawn straight into the screen-space crop (no texture resampling).
  const [a, b, c, d, e, f] = params.affine_drawing_to_screen;
  const [cw, ch] = params.crop;
  const [vx, vy, vw, vh] = params.viewBox;
  const vectorPng = await page.evaluate(async ({ svgText, a, b, c, d, e, f, cw, ch, vx, vy, vw, vh }) => {
    const url = URL.createObjectURL(new Blob([svgText], { type: 'image/svg+xml' }));
    const image = new Image();
    await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = () => reject(new Error('svg')); image.src = url; });
    const canvas = document.createElement('canvas'); canvas.width = cw; canvas.height = ch;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(a, b, c, d, e, f);
    ctx.drawImage(image, vx, vy, vw, vh);
    return canvas.toDataURL('image/png');
  }, { svgText: svg, a, b, c, d, e, f, cw, ch, vx, vy, vw, vh });
  writeFileSync(path.join(raw, 'svg-vector-crop.png'), Buffer.from(vectorPng.split(',')[1], 'base64'));
  console.log('wrote svg canvas', w, h, 'and vector crop', cw, ch);
} finally {
  await browser.close();
}
