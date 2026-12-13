// Shared helpers for the scrubber / Follow view browser checks (Playwright, 1920x1080, software GL).
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const parseArgs = () => Object.fromEntries(process.argv.slice(2).reduce((a, v, i, all) => (v.startsWith('--') ? [...a, [v.slice(2), all[i + 1]]] : a), []));
export const BASE = 'http://127.0.0.1:3927/';

export async function open({ out, name, video = false, touch = false, follow = false, lang = 'en', rate = 1, reduced = false }) {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
  const videoDir = path.join(out, `${name}-video`);
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, hasTouch: touch, isMobile: false, reducedMotion: reduced ? 'reduce' : 'no-preference', recordVideo: video ? { dir: videoDir, size: { width: 1920, height: 1080 } } : undefined });
  const page = await context.newPage();
  page.setDefaultTimeout(240000);
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(() => {
    window.__clears = 0; window.__rec = { on: false, t: [] };
    const loop = now => { if (window.__rec.on) window.__rec.t.push(now); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
    const c = WebGL2RenderingContext.prototype.clear; WebGL2RenderingContext.prototype.clear = function (...a) { window.__clears++; return c.apply(this, a); };
  });
  const cdp = await context.newCDPSession(page);
  await page.goto(BASE + (follow ? '?follow=1' : ''), { waitUntil: 'load' });
  await page.waitForFunction(() => document.querySelector('[data-testid="floor-map"][data-drawing-ready="true"] canvas'));
  if (lang === 'ar') await page.locator('[data-testid="language-toggle"]').click();
  if (rate > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate });
  const close = async () => { await context.close(); await browser.close(); };
  return { browser, context, page, cdp, errors, close, videoDir };
}

export async function startRoute(page, scenario, dest, lang = 'en') {
  if (scenario === 'cross') {
    await page.locator('.mode-tabs button').nth(1).click();
    const val = await page.$$eval('#destination-room option', (os, d) => os.find(o => new RegExp(d, 'i').test(o.textContent + ' ' + o.value))?.value, dest ?? 'LIBRARY');
    await page.selectOption('#destination-room', val);
    const dialog = page.locator('[data-testid="transition-choice-dialog"]');
    if (await dialog.waitFor({ timeout: 8000 }).then(() => true).catch(() => false)) {
      const opts = (await page.$$eval('[data-testid^="transition-choice-"]', bs => bs.map(b => b.dataset.testid))).filter(id => id !== 'transition-choice-dialog');
      await page.locator(`[data-testid="${opts.includes('transition-choice-elevator') ? 'transition-choice-elevator' : opts[0]}"]`).click();
    }
  } else {
    await page.locator('.mode-tabs button').nth(0).click();
    await page.locator('#room-search').fill(dest ?? 'Lounge');
    await page.locator('[data-room-id]').first().click();
    await page.locator('.detail-actions .primary-button').first().click();
  }
  await page.locator('.route-result.ok').waitFor({ state: 'visible' });
  await page.locator('[data-testid="route-scrubber-slider"]').waitFor({ state: 'visible' });
}

export const pb = page => page.evaluate(() => ({ p: window.__playback.progress(), reveal: window.__playback.reveal(), phase: window.__playback.phase(), floor: window.__playback.floor(), scrubbing: window.__playback.scrubbing(), renders: window.__playback.renders(), duration: window.__playback.duration(), tip: { ...window.__routeTip.tip }, now: performance.now() }));
export const trackBox = page => page.locator('.scrubber-track').boundingBox();
export const slider = page => page.locator('[data-testid="route-scrubber-slider"]');

/** Input driver: touch uses real CDP touch events (pointerType touch), mouse uses page.mouse. */
export function pointer(page, cdp, kind) {
  if (kind === 'touch') return {
    down: (x, y) => cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] }),
    move: (x, y) => cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y, id: 1 }] }),
    up: () => cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }),
  };
  return { down: async (x, y) => { await page.mouse.move(x, y); await page.mouse.down(); }, move: (x, y) => page.mouse.move(x, y), up: () => page.mouse.up() };
}
export const xFor = (box, p, rtl) => box.x + box.width * (rtl ? 1 - p : p);
