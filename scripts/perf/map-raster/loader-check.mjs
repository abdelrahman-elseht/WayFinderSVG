// Browser check of the map texture loader: screenshots each floor with the AVIF raster and with the SVG fallback (.avif blocked), then reports the pixel diff.
// Usage: node scripts/perf/map-raster/loader-check.mjs <outDir> [baseUrl]. Needs a running dev server; writes only to outDir.
import { chromium } from 'playwright';
import { PNG } from 'pngjs';
import pixelmatch from 'pixelmatch';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const out = process.argv[2];
const base = process.argv[3] ?? 'http://localhost:3911';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const result = {};

async function shoot(floor, mode) {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const seen = { avif: 0, svg: 0, errors: [] };
  page.on('request', r => { const u = r.url(); if (u.includes('master.raster.avif')) seen.avif++; if (u.includes('master.svg')) seen.svg++; });
  page.on('pageerror', e => seen.errors.push(String(e)));
  if (mode === 'svg') await page.route(/master\.raster\.avif/, route => route.abort());
  await page.goto(`${base}/?floor=${floor}`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForSelector('[data-testid=floor-map] canvas', { timeout: 120000 });
  await page.waitForFunction(() => !document.querySelector('.map-drawing-preview'), null, { timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(4000);
  const file = path.join(out, `${floor}-${mode}.png`);
  await page.locator('[data-testid=floor-map]').screenshot({ path: file });
  await page.close();
  return { file, seen };
}

for (const floor of ['GF', '01', '02']) {
  const a = await shoot(floor, 'avif');
  const s = await shoot(floor, 'svg');
  const A = PNG.sync.read((await import('node:fs')).readFileSync(a.file));
  const S = PNG.sync.read((await import('node:fs')).readFileSync(s.file));
  const diff = new PNG({ width: A.width, height: A.height });
  const n = A.width === S.width && A.height === S.height ? pixelmatch(A.data, S.data, diff.data, A.width, A.height, { threshold: 0.1 }) : -1;
  writeFileSync(path.join(out, `${floor}-diff.png`), PNG.sync.write(diff));
  // Fraction of pixels whose colour differs by more than a threshold, plus mean abs channel diff.
  let sum = 0; for (let i = 0; i < A.data.length; i++) sum += Math.abs(A.data[i] - S.data[i]);
  result[floor] = { width: A.width, height: A.height, differingPixels: n, diffPercent: n < 0 ? null : +(100 * n / (A.width * A.height)).toFixed(3), meanAbsChannelDiff: +(sum / A.data.length).toFixed(3), avifRequestsInAvifMode: a.seen.avif, svgRequestsInAvifMode: a.seen.svg, avifRequestsInSvgMode: s.seen.avif, errors: [...a.seen.errors, ...s.seen.errors] };
  console.log(floor, JSON.stringify(result[floor]));
}
writeFileSync(path.join(out, 'diff.json'), JSON.stringify(result, null, 2));
await browser.close();
