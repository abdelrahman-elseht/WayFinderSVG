// Screenshot of floor 01 after a floor switch (1080p, no throttle) on one server; and a pixel diff of two PNGs.
// node shots.mjs shot <url> <out.png> | node shots.mjs diff <a.png> <b.png>
import { chromium } from 'playwright';
import fs from 'node:fs'; import { PNG } from 'pngjs'; import pixelmatch from 'pixelmatch';
const [, , mode, a, b] = process.argv;
if (mode === 'shot') {
  const browser = await chromium.launch({ channel: 'chrome', headless: false, ignoreDefaultArgs: ['--enable-unsafe-swiftshader'], args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  const page = await (await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, reducedMotion: 'reduce' })).newPage();
  await page.goto(a, { waitUntil: 'load' });
  await page.waitForSelector('[data-testid="floor-map"][data-drawing-ready="true"] canvas', { timeout: 60000 });
  await page.selectOption('[data-testid="floor-select"]', '01');
  await page.waitForFunction(() => document.querySelector('[data-testid="floor-select"]')?.value === '01' && document.querySelector('[data-testid="floor-map"]')?.getAttribute('data-drawing-ready') === 'true', null, { timeout: 60000 });
  await page.waitForTimeout(3000);
  await page.screenshot({ path: b });
  await browser.close();
} else {
  const A = PNG.sync.read(fs.readFileSync(a)), B = PNG.sync.read(fs.readFileSync(b));
  const n = pixelmatch(A.data, B.data, null, A.width, A.height, { threshold: 0 });
  console.log(JSON.stringify({ width: A.width, height: A.height, differing_pixels: n, pct: +(100 * n / (A.width * A.height)).toFixed(4) }));
}
