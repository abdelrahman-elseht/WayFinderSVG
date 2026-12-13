// Evidence: same-floor playback frame rate at 6x CPU throttle, 1920x1080, interleaved runs: all options off, focus mask on (pointer still), focus mask on (pointer moving).
// rAF fps from software GL is a relative number only (see memory: smoothness-evidence); the point is off versus on.
import fs from 'node:fs';
import { chromium } from 'playwright';
import { BASE, OUT, sleep, startRoute } from './lib.mjs';
const stored = JSON.stringify({ focusMask: true, maskHeight: 1 });
const runs = [];
for (let i = 1; i <= Number(process.env.RUNS||3); i++) for (const variant of (process.env.VARIANTS||'off,mask-still,mask-moving').split(',')) {
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, reducedMotion: 'no-preference' }); const page = await context.newPage(); page.setDefaultTimeout(240000);
  const errors = []; page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); page.on('pageerror', e => errors.push(String(e)));
  if (variant.startsWith('mask')) await page.addInitScript(v => sessionStorage.setItem('wayfinding.a11y.v1', v), stored);
  await page.addInitScript(() => { window.__rec = { on: false, t: [] }; const loop = n => { if (window.__rec.on) window.__rec.t.push(n); requestAnimationFrame(loop); }; requestAnimationFrame(loop); });
  if (variant === 'mask-noblur') await page.addInitScript(() => { document.addEventListener('DOMContentLoaded', () => { const st = document.createElement('style'); st.textContent = '.qa-mask{-webkit-backdrop-filter:none!important;backdrop-filter:none!important}'; document.head.append(st); }); });
  await page.goto(BASE); await page.waitForFunction(() => document.querySelector('[data-testid="floor-map"][data-drawing-ready="true"] canvas'));
  const cdp = await context.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  await startRoute(page, 'Lounge'); await page.waitForFunction(() => window.__playback.phase() === 'complete'); await sleep(500);
  await page.locator('[data-testid="route-scrubber-slider"]').focus(); await page.keyboard.press('Home'); await sleep(500);
  const maskPresent = await page.locator('[data-testid="mask-band"]').count();
  await page.evaluate(() => { window.__rec.t = []; window.__rec.on = true; });
  await page.locator('[data-testid="playback-toggle"]').click();
  if (variant === 'mask-moving') { let k = 0; while (await page.evaluate(() => window.__playback.phase() === 'playing')) { await page.mouse.move(700 + (k % 20) * 30, 300 + (k % 40) * 15); k++; await sleep(16); } }
  else await page.waitForFunction(() => window.__playback.phase() === 'complete');
  const t = await page.evaluate(() => { window.__rec.on = false; return window.__rec.t; });
  const gaps = t.slice(1).map((v, k) => v - t[k]).sort((a, b) => a - b); const secs = (t.at(-1) - t[0]) / 1000;
  const r = { variant, run: i, maskPresent: !!maskPresent, frames: t.length, seconds: Number(secs.toFixed(2)), fps: Number(((t.length - 1) / secs).toFixed(2)), p95GapMs: Math.round(gaps[Math.floor(gaps.length * .95)]), consoleErrors: errors.length };
  runs.push(r); console.log(JSON.stringify(r)); await context.close(); await browser.close();
}
const avg = v => { const x = runs.filter(r => r.variant === v); return Number((x.reduce((n, r) => n + r.fps, 0) / x.length).toFixed(2)); };
const summary = { offAvgFps: avg('off'), maskStillAvgFps: avg('mask-still'), maskMovingAvgFps: avg('mask-moving'), maskNoBlurAvgFps: avg('mask-noblur'), maskStillVsOffPercent: Number(((avg('mask-still') / avg('off') - 1) * 100).toFixed(1)), maskMovingVsOffPercent: Number(((avg('mask-moving') / avg('off') - 1) * 100).toFixed(1)) };
fs.writeFileSync(`${OUT}${process.env.OUTNAME||'fps'}.json`, JSON.stringify({ summary, runs }, null, 2)); console.log(JSON.stringify(summary));
