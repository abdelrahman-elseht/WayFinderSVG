// node shoot.mjs : default-zoom shots per floor, dpr3 close-ups of door leaves, one 4K GF shot, door click. Dev server on 3924.
import { chromium } from '@playwright/test';
const out = 'artifacts/perf/door-leaves-double-2026-12-13/screenshots';
const base = 'http://127.0.0.1:3924/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const open = async (floor, vp, dpr) => {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: dpr, reducedMotion: 'reduce' });
  const page = await ctx.newPage(); page.setDefaultTimeout(240000);
  const errors = []; page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); page.on('pageerror', e => errors.push(String(e)));
  await page.goto(`${base}?floor=${floor}`, { waitUntil: 'load' });
  await page.waitForSelector('canvas'); await page.waitForFunction(() => window.__doorLeaves && window.__roofNames);
  await page.waitForTimeout(4000);
  return { ctx, page, errors };
};
const HD = { width: 1920, height: 1080 };
const groups = {
  GF: { 'lounge-G-29-skipped-G-28': ['G-29', 'G-28'], 'labs-top': ['G-43', 'G-48'], 'G-30-G-47-G-50': ['G-30', 'G-47', 'G-50'] },
  '01': { 'bottom-row': ['F-35', 'F-34', 'F-33', 'F-32'] },
};
const info = {};
for (const floor of ['GF', '01', '02']) {
  const { ctx, page, errors } = await open(floor, HD, 1);
  await page.screenshot({ path: `${out}/${floor}-default-dpr1.png` });
  info[floor] = { leaves: await page.evaluate(() => window.__doorLeaves.count), errors };
  await ctx.close();
}
// Close-ups: dpr3, clip around the room centres of each group.
for (const [floor, gs] of Object.entries(groups)) {
  const { ctx, page } = await open(floor, HD, 3);
  for (const [name, codes] of Object.entries(gs)) {
    const pts = [];
    for (const code of codes) { const p = await page.evaluate(c => { const r = window.__roofNames.labels(0).find(l => l.code === c); return r ? window.__roofNames.project(r.id) : null; }, code); if (p) pts.push(p); }
    if (!pts.length) { console.log('no points for', name); continue; }
    const x0 = Math.min(...pts.map(p => p.x)) - 160, x1 = Math.max(...pts.map(p => p.x)) + 160, y0 = Math.min(...pts.map(p => p.y)) - 120, y1 = Math.max(...pts.map(p => p.y)) + 140;
    const clip = { x: Math.max(0, x0), y: Math.max(0, y0), width: Math.min(1920, x1) - Math.max(0, x0), height: Math.min(1080, y1) - Math.max(0, y0) };
    await page.screenshot({ path: `${out}/crop-${floor}-${name}-dpr3.png`, clip });
    console.log(floor, name, JSON.stringify(clip));
  }
  await ctx.close();
}
{ const { ctx, page } = await open('GF', { width: 3840, height: 2160 }, 1); await page.screenshot({ path: `${out}/GF-4k-dpr1.png` }); await ctx.close(); }
console.log(JSON.stringify(info));
await browser.close();
