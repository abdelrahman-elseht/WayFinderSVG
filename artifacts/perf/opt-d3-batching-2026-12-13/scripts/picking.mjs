// Scripted picking check on the DEV server (window.__blockBatch exists only outside production): for every selectable block of every
// floor, find a roof point where the batch's own picker returns that block and that is not covered by page UI, click it with the mouse,
// and require the app to announce that room ("Selected room: <name>, <code>."). Output: picking.json. node picking.mjs <url> <out.json>
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
const [, , url, out] = process.argv;
const browser = await chromium.launch({ channel: 'chrome', headless: false, ignoreDefaultArgs: ['--enable-unsafe-swiftshader'], args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 })).newPage();
const errors = []; page.on('pageerror', e => errors.push(String(e).slice(0, 200)));
await page.goto(url, { waitUntil: 'load' });
await page.waitForSelector('[data-testid="floor-map"][data-drawing-ready="true"] canvas', { timeout: 120000 });
await page.waitForTimeout(2500);
const floors = await page.$$eval('[data-testid="floor-select"] option', os => os.map(o => o.value));
const result = {};
for (const floor of floors) {
  if (floor !== await page.evaluate(() => document.querySelector('[data-testid="floor-select"]').value)) {
    await page.selectOption('[data-testid="floor-select"]', floor);
    await page.waitForFunction(f => document.querySelector('[data-testid="floor-select"]')?.value === f && document.querySelector('[data-testid="floor-map"]')?.getAttribute('data-drawing-ready') === 'true', floor, { timeout: 60000 });
    await page.waitForTimeout(800);
  }
  const ids = await page.evaluate(() => window.__blockBatch?.pickable() ?? []);
  const rows = [];
  for (const id of ids) {
    const code = id.replace(/^B03-[^-]+-/, '');
    const pts = await page.evaluate(i => window.__blockBatch.screenPoints(i), id);
    let clicked = null;
    for (const p of pts) {
      const ok = await page.evaluate(([x, y, i]) => window.__blockBatch.pickAt(x, y) === i && !!document.elementFromPoint(x, y)?.closest('[data-testid="floor-map"]') && document.elementFromPoint(x, y)?.tagName === 'CANVAS', [p.x, p.y, id]);
      if (ok) { clicked = p; break; }
    }
    if (!clicked) { rows.push({ id, status: 'no-unoccluded-point' }); continue; }
    await page.mouse.move(clicked.x, clicked.y); await page.mouse.click(clicked.x, clicked.y);
    let live = '';
    for (let t = 0; t < 20; t++) { await page.waitForTimeout(50); live = await page.evaluate(() => [...document.querySelectorAll('[aria-live]')].map(e => e.textContent).find(x => /Selected room/.test(x)) ?? ''); if (live.includes(`, ${code}.`) || live.includes(`, ${code} `)) break; }
    rows.push({ id, code, status: live.includes(`, ${code}`) ? 'selected' : 'WRONG', announced: live.trim() });
  }
  result[floor] = { total: ids.length, selected: rows.filter(r => r.status === 'selected').length, noPoint: rows.filter(r => r.status === 'no-unoccluded-point').map(r => r.id), wrong: rows.filter(r => r.status === 'WRONG'), rows };
}
result.errors = errors;
writeFileSync(out, JSON.stringify(result, null, 1));
for (const f of floors) console.log(f, result[f].selected + '/' + result[f].total, 'noPoint', result[f].noPoint.length, 'wrong', result[f].wrong.length);
console.log('pageerrors', errors.length);
await browser.close();
