// UI flow + playback-smoothness check, driven like a user (Playwright). Records video.
// Usage: node ui-flow.mjs --out ui-flow/ --video ui-flow/video [--rate 6]
// Roof-names version (labels read through the dev hook window.__roofNames). Asserts: block click, keyboard selection, route playback samples (route pixels / camera shift / progress rise gradually),
// floor switch, cross-floor route, Arabic/RTL.
import { chromium } from 'playwright';
import { PNG } from 'pngjs';
import fs from 'node:fs';
import path from 'node:path';

const args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, all) => (v.startsWith('--') ? [...a, [v.slice(2), all[i + 1]]] : a), []));
const URL_ = args.url ?? 'http://127.0.0.1:3922/';
const OUT = args.out ?? 'ui-flow';
const RATE = Number(args.rate ?? 6);
fs.mkdirSync(OUT, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = []; let failed = 0;
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); if (!ok) failed++; console.log(ok ? 'PASS' : 'FAIL', name, detail); };

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, recordVideo: args.video ? { dir: args.video, size: { width: 960, height: 540 } } : undefined });
const page = await context.newPage();
page.setDefaultTimeout(240000);
const consoleErrors = [];
page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text()); });
page.on('pageerror', e => consoleErrors.push(String(e)));
const cdp = await context.newCDPSession(page);
await page.goto(URL_, { waitUntil: 'load' });
const ready = () => page.waitForFunction(() => document.querySelector('[data-testid="floor-map"][data-drawing-ready="true"] canvas'));
await ready();
await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE });

// 1. click a block on its roof (roof names replace the DOM labels; the dev hook gives the roof text position)
await page.waitForFunction(() => window.__roofNames?.labels().length > 5);
await sleep(500);
const at = await page.evaluate(() => window.__roofNames.project('B03-GF-G-05'));
await page.mouse.click(at.x, at.y);
await page.locator('.detail-card').waitFor();
const live = await page.locator('[data-testid="live-status"]').textContent();
check('roof click selects the block, opens details and announces it', live.includes('Auditorium'), live);
await page.screenshot({ path: path.join(OUT, '1-block-selected.png') });

// 2. choose destination by search, then start the route
await page.getByRole('button', { name: 'Browse' }).first().click();
await page.locator('#room-search').fill('Audit');
await page.locator('[data-room-id]').first().click();
// 3. start route and sample playback
const go = page.getByRole('button', { name: 'Go here' });
await go.waitFor();
const canvasBox = await page.locator('[data-testid="floor-map"] canvas').boundingBox();
const countRoute = async () => {
  const png = PNG.sync.read(await page.screenshot({ clip: canvasBox }));
  let n = 0;
  for (let i = 0; i < png.data.length; i += 4) if (Math.abs(png.data[i] - 0) < 14 && Math.abs(png.data[i + 1] - 110) < 14 && Math.abs(png.data[i + 2] - 112) < 14) n++;
  return n;
};
const labelShift = () => page.evaluate(() => { const p = window.__roofNames.project('B03-GF-G-05'); return p ? p.x.toFixed(1) + ',' + p.y.toFixed(1) : ''; });
await page.evaluate(() => { window.__s = []; window.__si = setInterval(() => window.__s.push({ progress: Number(document.querySelector('progress.playback-progress')?.value ?? -1), label: (() => { const p = window.__roofNames.project('B03-GF-G-05'); return p ? p.x.toFixed(1) + ',' + p.y.toFixed(1) : ''; })() }), 40); });
await go.click();
const samples = [];
for (let i = 0; i < 400; i++) {
  const sample = { t: Date.now(), progress: await page.evaluate(() => Number(document.querySelector('progress.playback-progress')?.value ?? -1)), label: await labelShift() };
  if (sample.progress >= 0) sample.pixels = await countRoute();
  samples.push(sample);
  if (sample.progress >= 1) break;
  await sleep(80);
}
const pageSamples = await page.evaluate(() => { clearInterval(window.__si); return window.__s; });
fs.writeFileSync(path.join(OUT, 'playback-samples.json'), JSON.stringify({ pixelSamples: samples, pageSamples }, null, 1));
const prog = pageSamples.map(s => s.progress).filter(v => v >= 0); const pix = samples.filter(s => s.pixels !== undefined).map(s => s.pixels);
const bucket = (v, n) => new Set(v.map(x => Math.round(x * n))).size;
check('playback progress rises gradually (>=5 distinct tenths, no 0 then 1 jump)', bucket(prog, 10) >= 5 && prog.every((v, i) => i === 0 || v >= prog[i - 1] - 1e-9), prog.map(v => v.toFixed(2)).join(','));
check('drawn route pixels grow gradually', bucket(pix.map(v => v / Math.max(...pix)), 10) >= 3 && pix[0] < Math.max(...pix) * 0.6 && pix.every((v, i) => i === 0 || v >= pix[i - 1] * 0.9), pix.join(','));
check('camera follows during playback (roof position moves at >=4 distinct positions)', new Set(pageSamples.map(s => s.label)).size >= 4, String(new Set(pageSamples.map(s => s.label)).size));
await page.waitForFunction(() => document.querySelector('[data-testid="playback-toggle"]')?.disabled === true || Number(document.querySelector('progress.playback-progress')?.value) >= 1);
await sleep(600);
const finalPixels = await countRoute();
check('route fully drawn at end', finalPixels >= Math.max(...pix) * 0.92, `${finalPixels} vs ${Math.max(...pix)}`);
await page.screenshot({ path: path.join(OUT, '2-route-complete.png') });

// keyboard selection in the directory (after playback)
await page.getByRole('button', { name: 'Browse' }).first().click();
const search = page.locator('#room-search');
await search.click(); await search.fill('Lab');
let focusedRoom = null;
for (let i = 0; i < 5 && !focusedRoom; i++) { await page.keyboard.press('Tab'); focusedRoom = await page.evaluate(() => document.activeElement?.getAttribute('data-room-id')); }
await page.keyboard.press('Enter');
await sleep(600);
check('keyboard selects a directory room', !!focusedRoom && await page.locator('.detail-card').count() === 1, String(focusedRoom));

// 4. floor switch
await page.selectOption('[data-testid="floor-select"]', '01');
await page.waitForFunction(() => document.querySelector('[data-testid="floor-select"]')?.value === '01' && document.querySelector('[data-testid="floor-map"][data-drawing-ready="true"] canvas'));
await sleep(800);
const roofCount = await page.evaluate(() => window.__roofNames.labels().filter(l => l.mode !== 'none').length);
check('floor switch to 01 shows roof names', await page.evaluate(() => window.__roofNames.floorId === '01') && roofCount > 5, String(roofCount));
await page.screenshot({ path: path.join(OUT, '3-floor-01.png') });
await page.selectOption('[data-testid="floor-select"]', 'GF');
await page.waitForFunction(() => document.querySelector('[data-testid="floor-select"]')?.value === 'GF' && document.querySelector('[data-testid="floor-map"][data-drawing-ready="true"] canvas'));

// 5. cross-floor route
await page.getByRole('button', { name: 'Browse' }).first().click();
await page.locator('#room-search').fill('Audit');
await page.locator('[data-room-id]').first().click();
await page.getByRole('button', { name: 'Go here' }).click();
await page.locator('.route-result.ok').waitFor({ state: 'visible' });
await page.waitForFunction(() => document.querySelector('[data-testid="playback-toggle"]')?.disabled === true);
await page.getByRole('button', { name: 'Navigate' }).first().click();
const startVal = await page.$$eval('#start-room option', os => os.find(o => /First Floor/.test(o.textContent))?.value);
await page.selectOption('#start-room', startVal);
await page.locator('[data-testid="transition-choice-dialog"]').waitFor();
const opts = (await page.$$eval('[data-testid^="transition-choice-"]', bs => bs.map(b => b.dataset.testid))).filter(id => id !== 'transition-choice-dialog');
await page.locator(`[data-testid="${opts.includes('transition-choice-elevator') ? 'transition-choice-elevator' : opts[0]}"]`).click();
await page.evaluate(() => { window.__f = new Set(); setInterval(() => window.__f.add(document.querySelector('[data-testid="floor-select"]')?.value), 30); });
await page.locator('.route-result.ok').waitFor({ state: 'visible' });
await page.waitForFunction(() => window.__f.size > 1 && document.querySelector('[data-testid="playback-toggle"]')?.disabled === true, null, { timeout: 180000 });
const floors = new Set(await page.evaluate(() => [...window.__f]));
check('cross-floor playback visits both floors', floors.has('01') && floors.has('GF'), [...floors].join(','));
await page.screenshot({ path: path.join(OUT, '4-cross-floor-complete.png') });

// 6. Arabic / RTL
await page.locator('.language-button').click();
await sleep(800);
check('Arabic sets dir=rtl and lang=ar', await page.evaluate(() => document.documentElement.dir === 'rtl' && document.documentElement.lang === 'ar'));
await page.waitForFunction(() => window.__roofNames.language === 'ar');
const arLabel = await page.evaluate(() => { const l = window.__roofNames.labels().find(x => x.mode !== 'none'); return l.lines.map(x => x.text).join(' | '); });
check('roof names switch to Arabic', /[\u0600-\u06FF]/.test(arLabel), arLabel);
await page.screenshot({ path: path.join(OUT, '5-arabic.png') });

check('no console errors', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | ').slice(0, 300));
fs.writeFileSync(path.join(OUT, 'ui-flow-results.json'), JSON.stringify({ rate: RATE, results, consoleErrors }, null, 1));
await context.close(); await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASSED');
process.exit(failed ? 1 : 0);
