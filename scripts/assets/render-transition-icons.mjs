// Renders the route-choice pictures from the map's own landmark meshes (D049): bundles scripts/assets/transition-icons-entry.ts with rolldown, draws each
// model in headless Chromium (WebGL) on a transparent background and writes WebP files to apps/web/public/transition/. Run: node scripts/assets/render-transition-icons.mjs
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { build } from 'rolldown';
import { chromium } from '@playwright/test';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const out = path.join(root, 'apps/web/public/transition');
const bundle = path.join(process.env.TEMP ?? root, 'transition-icons-bundle.js');
const WIDTH = 640, HEIGHT = 400;

await build({ input: path.join(root, 'scripts/assets/transition-icons-entry.ts'), output: { file: bundle, format: 'iife' }, platform: 'browser', transform: { define: { 'process.env.NODE_ENV': '"production"' } }, cwd: root });
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage();
await page.setContent('<!doctype html><body></body>');
await page.addScriptTag({ path: bundle });
for (const kind of ['escalator', 'elevator']) {
  const dataUrl = await page.evaluate(([k, w, h]) => window.renderLandmark(k, w, h), [kind, WIDTH, HEIGHT]);
  const png = Buffer.from(dataUrl.split(',')[1], 'base64');
  const file = path.join(out, `${kind}.webp`);
  const webp = await sharp(png).webp({ quality: 85, alphaQuality: 90 }).toBuffer();
  await writeFile(file, webp);
  console.log(file, webp.length, 'bytes');
}
await browser.close(); await rm(bundle, { force: true });
