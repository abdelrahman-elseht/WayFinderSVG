// Records one route playback. Usage: node capture.mjs --scenario gf|cross --follow 1|0 --out DIR --name NAME [--dest Audit] [--rate 1] [--video 1] [--stills 4] [--idle 1]
// Writes DIR/NAME.json (rAF stats, idle frame count) and, with --video, DIR/NAME.webm (Playwright recordVideo, 1920x1080).
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
const args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, all) => (v.startsWith('--') ? [...a, [v.slice(2), all[i + 1]]] : a), []));
const OUT = args.out; const NAME = args.name; const RATE = Number(args.rate ?? 1); const FOLLOW = args.follow === '1';
const BASE = args.url ?? 'http://127.0.0.1:3927/';
const sleep = ms => new Promise(r => setTimeout(r, ms));
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
const videoDir = path.join(OUT, `${NAME}-video`);
const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, reducedMotion: 'no-preference', recordVideo: args.video === '1' ? { dir: videoDir, size: { width: 1920, height: 1080 } } : undefined });
const page = await context.newPage(); const tPage = Date.now();
page.setDefaultTimeout(240000);
const errors = [];
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', e => errors.push(String(e)));
await page.addInitScript(() => {
  window.__rec = { on: false, t: [] };
  const loop = now => { if (window.__rec.on) window.__rec.t.push(now); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  window.__clears = 0;
  for (const proto of [WebGL2RenderingContext.prototype]) { const c = proto.clear; proto.clear = function (...a) { window.__clears++; return c.apply(this, a); }; }
});
const cdp = await context.newCDPSession(page);
await page.goto(BASE + (FOLLOW ? '?follow=1' : ''), { waitUntil: 'load' });
await page.waitForFunction(() => document.querySelector('[data-testid="floor-map"][data-drawing-ready="true"] canvas'));
if (RATE > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE });
const toggle = page.locator('[data-testid="follow-view-toggle"]');

if (args.scenario === 'cross') {
  await page.getByRole('button', { name: 'Navigate' }).first().click();
  const val = await page.$$eval('#destination-room option', (os, d) => os.find(o => new RegExp(d, 'i').test(o.textContent))?.value, args.dest ?? 'First Floor');
  await page.selectOption('#destination-room', val);
  const dialog = page.locator('[data-testid="transition-choice-dialog"]');
  if (await dialog.waitFor({ timeout: 8000 }).then(() => true).catch(() => false)) {
    const opts = (await page.$$eval('[data-testid^="transition-choice-"]', bs => bs.map(b => b.dataset.testid))).filter(id => id !== 'transition-choice-dialog');
    await page.locator(`[data-testid="${opts.includes('transition-choice-elevator') ? 'transition-choice-elevator' : opts[0]}"]`).click();
  }
  await page.locator('.route-result.ok').waitFor({ state: 'visible' });
} else {
  await page.getByRole('button', { name: 'Browse' }).first().click();
  await page.locator('#room-search').fill(args.dest ?? 'Audit');
  await page.locator('[data-room-id]').first().click();
  await page.getByRole('button', { name: 'Go here' }).click();
  await page.locator('.route-result.ok').waitFor({ state: 'visible' });
}
// Routing starts playback by itself; stop at 0 only for the follow toggle check.
const t0 = Date.now();
await page.evaluate(() => { window.__rec.t = []; window.__rec.on = true; });
const pressed = FOLLOW ? await toggle.getAttribute('aria-pressed') : await toggle.getAttribute('aria-pressed');
const stillsN = Number(args.stills ?? 0); const stillAt = []; for (let i = 1; i <= stillsN; i++) stillAt.push(i / (stillsN + 1));
let nextStill = 0;
const floors = new Set();
for (;;) {
  const s = await page.evaluate(() => ({ p: Number(document.querySelector('progress.playback-progress')?.value ?? 0), done: document.querySelector('[data-testid="playback-toggle"]')?.disabled === true, floor: document.querySelector('[data-testid="floor-select"]')?.value }));
  floors.add(s.floor);
  if (nextStill < stillAt.length && s.p >= stillAt[nextStill]) { await page.screenshot({ path: path.join(OUT, `${NAME}-still-${nextStill + 1}.png`) }); nextStill++; }
  if (s.done || s.p >= 1) break;
  if (Date.now() - t0 > 300000) break;
  await sleep(60);
}
const rec = await page.evaluate(() => { window.__rec.on = false; return window.__rec.t; });
const dur = (rec.at(-1) - rec[0]) / 1000;
const gaps = rec.slice(1).map((t, i) => t - rec[i]).sort((a, b) => a - b);
await sleep(2500); // let Follow view ease back
await page.screenshot({ path: path.join(OUT, `${NAME}-end.png`) });
const idle0 = await page.evaluate(() => window.__clears); await sleep(2000); const idle1 = await page.evaluate(() => window.__clears);
const result = { playbackStartSec: +((t0 - tPage) / 1000).toFixed(2), name: NAME, scenario: args.scenario, follow: FOLLOW, cpuRate: RATE, togglePressed: pressed, playbackSeconds: +dur.toFixed(2), rafFrames: rec.length, rafFps: +(rec.length / dur).toFixed(1), p95GapMs: +gaps[Math.floor(gaps.length * .95)].toFixed(1), idleGlClearsOver2s: idle1 - idle0, floorsSeen: [...floors], consoleErrors: errors.slice(0, 5) };
fs.writeFileSync(path.join(OUT, `${NAME}.json`), JSON.stringify(result, null, 2));
console.log(JSON.stringify(result));
await context.close(); await browser.close();
