// Reads window.__blockGeometryStats (dev only) after each floor switch GF -> 01 -> GF -> 01. Usage: node geometry-reuse.mjs
import { chromium } from 'playwright';
import fs from 'node:fs';
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
page.setDefaultTimeout(120000);
await page.goto('http://127.0.0.1:3913/', { waitUntil: 'load' });
const ready = id => page.waitForFunction(i => document.querySelector('[data-testid="floor-select"]')?.value === i && document.querySelector('[data-testid="floor-map"][data-drawing-ready="true"] canvas'), id);
await ready('GF');
const snap = () => page.evaluate(() => ({ ...window.__blockGeometryStats, meshes: document.querySelectorAll('canvas').length }));
const steps = [['initial GF', await snap()]];
for (const id of ['01', 'GF', '01', 'GF']) {
  await page.selectOption('[data-testid="floor-select"]', id); await ready(id);
  await page.waitForTimeout(800);
  steps.push([`switch to ${id}`, await snap()]);
}
const out = steps.map(([step, s], i) => ({ step, built: s.built, reused: s.reused, builtDelta: i ? s.built - steps[i - 1][1].built : null, reusedDelta: i ? s.reused - steps[i - 1][1].reused : null }));
fs.writeFileSync('geometry-reuse.json', JSON.stringify({ note: 'Dev server. built = new extrude+outline geometry created, reused = cache hit in blockGeometryFor. Revisit steps must show builtDelta 0.', steps: out }, null, 2));
console.log(JSON.stringify(out, null, 1));
await browser.close();
