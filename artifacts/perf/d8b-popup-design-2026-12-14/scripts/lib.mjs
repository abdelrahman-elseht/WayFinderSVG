// Shared helpers for the D8b room pop-up (mockup v5) checks: headed Chrome on the real GPU, 1920x1080 kiosk window, production build on :3951.
import { chromium } from 'playwright';
import fs from 'node:fs';
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const BASE = process.env.BASE ?? 'http://127.0.0.1:3951/';
export const OUT = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
export const ROOMS = { small: 'G-36', large: 'G-05', left: 'G-43', top: 'G-52' };

export async function open({ lang = 'en', follow = false, reduced = false, a11y = null, query = '' } = {}) {
  const browser = await chromium.launch({ channel: 'chrome', headless: false, args: ['--window-position=0,0', '--window-size=1936,1176', '--disable-infobars', '--force-device-scale-factor=1'] });
  const context = await browser.newContext({ viewport: null, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  const page = await context.newPage();
  if (a11y) await page.addInitScript(value => sessionStorage.setItem('wayfinding.a11y.v1', JSON.stringify(value)), a11y);
  page.setDefaultTimeout(60000);
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  const cdp = await context.newCDPSession(page);
  const { windowId } = await cdp.send('Browser.getWindowForTarget');
  await sleep(500);
  for (let i = 0; i < 3; i++) {
    const [iw, ih, ow, oh] = await page.evaluate(() => [innerWidth, innerHeight, outerWidth, outerHeight]);
    if (iw === 1920 && ih === 1080) break;
    await cdp.send('Browser.setWindowBounds', { windowId, bounds: { windowState: 'normal', left: 0, top: 0, width: ow + 1920 - iw, height: oh + 1080 - ih } });
    await sleep(500);
  }
  await page.goto(BASE + (follow ? '?follow=1' : '') + query, { waitUntil: 'load' });
  await page.waitForFunction(() => document.querySelector('[data-testid="floor-map"][data-drawing-ready="true"] canvas'));
  if (lang === 'ar') await page.locator('[data-testid="language-toggle"]').click();
  const close = async () => { await context.close(); await browser.close(); };
  return { browser, context, page, errors, close };
}

export async function selectRoom(page, code) {
  await page.locator('.mode-tabs button').nth(0).click();
  await page.locator('#room-search').fill(code);
  await page.locator('[data-room-id]').first().click();
  await page.locator('[data-testid="room-details"]').waitFor({ state: 'visible' });
  await sleep(900);
}
export const shot = (page, name) => page.screenshot({ path: `${OUT}/shots/${name}.png` });

export async function startRoute(page, code) {
  await page.locator('.mode-tabs button').nth(0).click();
  await page.locator('#room-search').fill(code);
  await page.locator('[data-room-id]').first().click();
  await page.locator('[data-testid="room-details"] .rp-go').click();
  await page.locator('.route-result.ok').waitFor({ state: 'visible' });
  await page.locator('[data-testid="route-scrubber-slider"]').waitFor({ state: 'visible' });
}
export const trackBox = page => page.locator('.scrubber-track').boundingBox();
export async function hold(page, p, rtl = false) {
  const box = await trackBox(page);
  const x = box.x + box.width * (rtl ? 1 - p : p); const y = box.y + box.height / 2;
  if (!hold.down) { await page.mouse.move(x, y); await page.mouse.down(); hold.down = true; } else await page.mouse.move(x, y, { steps: 20 });
}
export const release = async page => { if (hold.down) { await page.mouse.up(); hold.down = false; } };
export async function seek(page, p, rtl = false) {
  const box = await trackBox(page);
  const x = box.x + box.width * (rtl ? 1 - p : p); const y = box.y + box.height / 2;
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.up();
}
