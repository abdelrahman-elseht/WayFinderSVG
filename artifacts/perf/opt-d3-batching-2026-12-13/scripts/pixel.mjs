// Pixel parity at 1920x1080 (no CPU throttle, reduced motion, headed GPU): the same scripted states on two servers, PNGs per state.
// node pixel.mjs <baseUrl> <outDir>   then   node pixel.mjs diff <dirA> <dirB> <outDiffDir>
import { chromium } from 'playwright';
import fs from 'node:fs'; import path from 'node:path'; import { PNG } from 'pngjs'; import pixelmatch from 'pixelmatch';
const [, , a, b, c, d] = process.argv;
if (a === 'diff') {
  const outDir = d; fs.mkdirSync(outDir, { recursive: true }); const rows = {};
  for (const f of fs.readdirSync(b).filter(f => f.endsWith('.png'))) {
    if (!fs.existsSync(path.join(c, f))) continue;
    const A = PNG.sync.read(fs.readFileSync(path.join(b, f))), B = PNG.sync.read(fs.readFileSync(path.join(c, f)));
    const diff = new PNG({ width: A.width, height: A.height });
    const n = pixelmatch(A.data, B.data, diff.data, A.width, A.height, { threshold: 0 });
    // bounding box of differing pixels
    let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
    for (let y = 0; y < A.height; y++) for (let x = 0; x < A.width; x++) { const i = (y * A.width + x) * 4; if (A.data[i] !== B.data[i] || A.data[i + 1] !== B.data[i + 1] || A.data[i + 2] !== B.data[i + 2]) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } }
    rows[f] = { differing_pixels: n, pct: +(100 * n / (A.width * A.height)).toFixed(4), bbox: n ? [x0, y0, x1, y1] : null };
    if (n) fs.writeFileSync(path.join(outDir, 'diff-' + f), PNG.sync.write(diff));
  }
  fs.writeFileSync(path.join(outDir, 'diff.json'), JSON.stringify(rows, null, 1)); console.log(JSON.stringify(rows, null, 1));
  process.exit(0);
}
const [url, out] = [a, b]; fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: false, ignoreDefaultArgs: ['--enable-unsafe-swiftshader'], args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const A11Y = { textSize: 0, contrast: 'default', colour: 'default' };
async function open(settings, query = '') {
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, reducedMotion: settings.__motion ? 'no-preference' : 'reduce' });
  const page = await context.newPage();
  const { __motion, ...rest } = settings;
  if (Object.keys(rest).length) await page.addInitScript(s => sessionStorage.setItem('wayfinding.a11y.v1', JSON.stringify(s)), rest);
  await page.goto(url + query, { waitUntil: 'load' });
  await page.waitForSelector('[data-testid="floor-map"][data-drawing-ready="true"] canvas', { timeout: 60000 });
  await page.waitForTimeout(2500);
  return { context, page };
}
async function toFloor(page, f) {
  await page.selectOption('[data-testid="floor-select"]', f);
  await page.waitForFunction(v => document.querySelector('[data-testid="floor-select"]')?.value === v && document.querySelector('[data-testid="floor-map"]')?.getAttribute('data-drawing-ready') === 'true', f, { timeout: 60000 });
  await page.waitForTimeout(2500);
}
const shot = (page, name) => page.screenshot({ path: path.join(out, name + '.png') });
async function selectFirstMatching(page, search) {
  await page.getByRole('button', { name: 'Browse' }).first().click();
  if (search) { const s = page.locator('#room-search'); await s.click(); await s.pressSequentially(search, { delay: 30 }); }
  await page.locator('[data-room-id]').nth(search ? 0 : 5).click(); await page.waitForTimeout(1800);
}
let s = await open({});
await shot(s.page, 'gf-idle');
await page_hover(s.page, 905, 480); await shot(s.page, 'gf-hover'); await s.page.mouse.move(5, 5);
await selectFirstMatching(s.page, 'Audit'); await s.page.mouse.move(5, 5); await s.page.waitForTimeout(500); await shot(s.page, 'gf-selected');
await toFloor(s.page, '01'); await shot(s.page, 'f01-idle');
await page_hover(s.page, 960, 560); await shot(s.page, 'f01-hover'); await s.page.mouse.move(5, 5);
await s.page.getByRole('button', { name: 'Browse' }).first().click(); await s.page.locator('#room-search').fill(''); await s.page.locator('[data-room-id^="B03-01-"]').nth(8).click(); await s.page.mouse.move(5, 5); await s.page.waitForTimeout(1800); await shot(s.page, 'f01-selected');
await toFloor(s.page, '02'); await shot(s.page, 'f02-idle');
await s.context.close();
for (const [name, settings] of [['high-contrast', { ...A11Y, contrast: 'high' }], ['dark', { ...A11Y, contrast: 'dark' }], ['deuteranopia', { ...A11Y, colour: 'deuteranopia' }]]) {
  s = await open(settings);
  await shot(s.page, `${name}-gf-idle`);
  await selectFirstMatching(s.page, 'Audit'); await s.page.mouse.move(5, 5); await s.page.waitForTimeout(500); await shot(s.page, `${name}-gf-selected`);
  await toFloor(s.page, '01'); await shot(s.page, `${name}-f01-idle`);
  await s.context.close();
}
// Follow view: hold the scrubber (pointer down, no movement) so the chase camera settles, then compare.
s = await open({ __motion: true }, '?follow=1');
await selectFirstMatching(s.page, 'Audit');
await s.page.getByRole('button', { name: 'Go here' }).click();
await s.page.locator('.route-result.ok').waitFor();
await s.page.waitForTimeout(600);
const slider = s.page.getByRole('slider').first(); const box = await slider.boundingBox();
if (box) { await s.page.mouse.move(box.x + box.width * .35, box.y + box.height / 2); await s.page.mouse.down(); await s.page.waitForTimeout(4000); await shot(s.page, 'follow-scrub-35'); await s.page.mouse.up(); }
await s.context.close();
await browser.close();
async function page_hover(page, x, y) { await page.mouse.move(x - 3, y - 3); await page.mouse.move(x, y); await page.waitForTimeout(700); }
