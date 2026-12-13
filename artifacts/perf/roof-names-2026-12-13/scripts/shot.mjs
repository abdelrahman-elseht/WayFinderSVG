// Quick look: node shot.mjs --url http://127.0.0.1:3922/ --floor GF --lang en --out file.png [--w 1920 --h 1080] [--zoomIn n]
import { chromium } from 'playwright';
const a = Object.fromEntries(process.argv.slice(2).reduce((r, v, i, all) => (v.startsWith('--') ? [...r, [v.slice(2), all[i + 1]]] : r), []));
const W = Number(a.w ?? 1920), H = Number(a.h ?? 1080);
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: W, height: H } })).newPage();
page.setDefaultTimeout(120000);
const errs = []; page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); page.on('pageerror', e => errs.push(String(e)));
await page.goto(a.url ?? 'http://127.0.0.1:3922/', { waitUntil: 'load' });
const ready = () => page.waitForFunction(() => document.querySelector('[data-testid="floor-map"][data-drawing-ready="true"] canvas') && window.__roofNames);
await ready();
if ((a.floor ?? 'GF') !== 'GF') { await page.selectOption('[data-testid="floor-select"]', a.floor); await page.waitForFunction(f => window.__roofNames?.floorId === f, a.floor); }
if (a.lang === 'ar') { await page.locator('.language-button').click(); await page.waitForFunction(() => window.__roofNames?.language === 'ar'); }
for (let i = 0; i < Number(a.zoomIn ?? 0); i++) await page.locator('.map-control-stack button').first().click();
await new Promise(r => setTimeout(r, 1200));
await page.screenshot({ path: a.out });
const info = await page.evaluate(() => { const n = window.__roofNames; const L = n.labels(0); const c = {}; for (const l of L) c[l.mode] = (c[l.mode] ?? 0) + 1; return { counts: c, stats: n.stats, zoom: n.zoom() }; });
console.log(JSON.stringify(info), errs.slice(0, 3));
await browser.close();
