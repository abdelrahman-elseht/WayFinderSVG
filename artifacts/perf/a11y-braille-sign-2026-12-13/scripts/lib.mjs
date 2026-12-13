// Evidence only: Playwright helpers for the accessibility quick-actions checks (dev server on 127.0.0.1:3933, software GL).
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const BASE = 'http://127.0.0.1:3933/';
export const OUT = new URL('../', import.meta.url).pathname.replace(/^\/(\w:)/, '$1');
export async function open({ width = 1920, height = 1080, lang = 'en', video = false, name = 'run', touch = false } = {}) {
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, reducedMotion: 'no-preference', hasTouch: touch,
    recordVideo: video ? { dir: path.join(OUT, 'raw', `${name}-video`), size: { width: Math.min(width, 1920), height: Math.min(height, 1080) } } : undefined });
  const page = await context.newPage();
  page.setDefaultTimeout(120000);
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto(BASE, { waitUntil: 'load' });
  await page.waitForFunction(() => document.querySelector('[data-testid="floor-map"][data-drawing-ready="true"] canvas'));
  if (lang === 'ar') await page.locator('[data-testid="language-toggle"]').click();
  const close = async () => { await context.close(); await browser.close(); };
  return { browser, context, page, errors, close };
}
export async function startRoute(page, dest = 'Lounge') {
  await page.locator('.mode-tabs button').nth(0).click();
  await page.locator('#room-search').fill(dest);
  await page.locator('[data-room-id]').first().click();
  await page.locator('.detail-actions .primary-button').first().click();
  await page.locator('.route-result.ok').waitFor({ state: 'visible' });
  await page.locator('[data-testid="route-scrubber-slider"]').waitFor({ state: 'visible' });
}
export const openPanel = async page => { await page.locator('[data-testid="a11y-button"]').click(); await page.locator('[data-testid="a11y-panel"]').waitFor(); };
export const shot = (page, name) => page.screenshot({ path: path.join(OUT, 'shots', `${name}.png`) });
/** Panel labels in both languages, read from the source of truth (components/a11y/strings.ts). */
export function labels() {
  const text = fs.readFileSync('F:/projects/WaySvgOpt/apps/web/components/a11y/strings.ts', 'utf8');
  const [enPart, arPart] = text.split('const ar: Strings');
  const grab = part => Object.fromEntries([...part.matchAll(/(\w+): ('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*")/g)].map(m => [m[1], m[2].slice(1, -1).replace(/\\'/g, "'")]));
  return { en: grab(enPart), ar: grab(arPart) };
}
export const L = labels();
export const switchBy = (page, lang, key) => page.getByRole('switch', { name: new RegExp(L[lang][key].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) });
export const radioBy = (page, lang, key) => page.getByRole('radio', { name: new RegExp(`: ${L[lang][key].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) });
export const panelReset = page => page.locator('[data-testid="a11y-reset"]').click();
export async function pauseRoute(page) {
  await sleep(1500);
  const t = page.locator('[data-testid="playback-toggle"]');
  if ((await t.textContent()).match(/pause|إيقاف/i)) await t.click();
  await sleep(400);
}
