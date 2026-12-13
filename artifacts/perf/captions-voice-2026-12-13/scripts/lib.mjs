// Evidence only: browser helpers for the captions / voice checks (Playwright, 1920x1080, software GL, dev server on 127.0.0.1:3929).
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const BASE = 'http://127.0.0.1:3929/';
export const SETTINGS_FILE = 'E:/tmp/waysvg/captions/settings.json';
export const setSettings = (captionsEnabled, voiceEnabled) => {
  const v = { captionsEnabled, voiceEnabled };
  fs.mkdirSync(path.dirname(SETTINGS_FILE), { recursive: true });
  fs.writeFileSync(SETTINGS_FILE, JSON.stringify({ draft: v, published: v }, null, 2));
};
export async function open({ out, name, video = false, lang = 'en', rate = 1, path: urlPath = '', credentials = false }) {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, reducedMotion: 'no-preference',
    httpCredentials: credentials ? { username: 'captionsqa', password: 'captions-test-pw' } : undefined,
    recordVideo: video ? { dir: path.join(out, `${name}-video`), size: { width: 1920, height: 1080 } } : undefined });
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
  await page.goto(BASE + urlPath, { waitUntil: 'load' });
  if (!credentials) await page.waitForFunction(() => document.querySelector('[data-testid="floor-map"][data-drawing-ready="true"] canvas'));
  if (lang === 'ar') await page.locator('[data-testid="language-toggle"]').click();
  if (rate > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate });
  const close = async () => { await context.close(); await browser.close(); };
  return { browser, context, page, cdp, errors, close };
}
export async function startRoute(page, scenario, dest) {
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
/** Records every caption text change with the playback time at that moment (page side, no polling jitter). */
export const watchCaptions = page => page.evaluate(() => {
  window.__capLog = [];
  const record = () => { const el = document.querySelector('[data-testid="caption-current"]'); if (!el) return; const last = window.__capLog.at(-1); if (last?.index === window.__playback.caption() && last?.text === el.textContent) return; window.__capLog.push({ text: el.textContent, atMs: window.__playback.progress() * window.__playback.duration(), wall: performance.now(), index: window.__playback.caption() }); };
  new MutationObserver(record).observe(document.querySelector('.map-workspace'), { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['data-step'] });
  record();
});
export const waitComplete = page => page.waitForFunction(() => window.__playback.phase() === 'complete');
