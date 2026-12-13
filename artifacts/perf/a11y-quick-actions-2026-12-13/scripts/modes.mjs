// Evidence: screenshots of the closed button, the open panel and each mode applied through the panel UI, 1920x1080 and 3840x2160, en and ar.
import fs from 'node:fs';
import { open, startRoute, shot, sleep, L, switchBy, radioBy, panelReset, pauseRoute } from './lib.mjs';
const sizes = process.argv[2] === '4k' ? [[3840, 2160, '4k']] : process.argv[2] === 'hd' ? [[1920, 1080, 'hd']] : [[1920, 1080, 'hd'], [3840, 2160, '4k']];
const results = [];
for (const [width, height, tag] of sizes) for (const lang of ['en', 'ar']) {
  const s = await open({ width, height, lang }); const { page } = s; const x = L[lang];
  await startRoute(page); await pauseRoute(page);
  const panelButton = page.locator('[data-testid="a11y-button"]'); const panel = page.locator('[data-testid="a11y-panel"]');
  const openIt = async () => { if (!(await panel.count())) { await panelButton.click(); await panel.waitFor(); } };
  const closeIt = async () => { if (await panel.count()) { await page.keyboard.press('Escape'); await panel.waitFor({ state: 'detached' }); } };
  const name = n => `${tag}-${lang}-${n}`;
  await shot(page, name('01-button-closed'));
  await openIt(); await sleep(300); await shot(page, name('02-panel-open'));
  await page.locator('.qa-body').evaluate(e => { e.scrollTop = e.scrollHeight; }); await sleep(200); await shot(page, name('03-panel-open-lower'));
  await page.locator('.qa-body').evaluate(e => { e.scrollTop = 0; });
  const modes = [
    ['text-max', async () => { const more = page.getByRole('button', { name: `${x.textSize}: ${x.larger}`, exact: true }); for (let i = 0; i < 4; i++) await more.click(); }],
    ['contrast-high', () => radioBy(page, lang, 'contrastHigh').click()],
    ['contrast-dark', () => radioBy(page, lang, 'contrastDark').click()],
    ['contrast-yellow', () => radioBy(page, lang, 'contrastYellow').click()],
    ['colour-protanopia', () => radioBy(page, lang, 'protanopia').click()],
    ['colour-deuteranopia', () => radioBy(page, lang, 'deuteranopia').click()],
    ['colour-tritanopia', () => radioBy(page, lang, 'tritanopia').click()],
    ['colour-monochrome', () => radioBy(page, lang, 'monochrome').click()],
    ['focus-mask', async () => { await switchBy(page, lang, 'focusMask').click(); }],
    ['reading-guide', () => switchBy(page, lang, 'guideLine').click()],
    ['dyslexia', async () => { await switchBy(page, lang, 'dyslexia').click(); await switchBy(page, lang, 'dyslexiaFont').click(); }],
    ['simplified', () => switchBy(page, lang, 'simplified').click()],
    ['highlight-step', () => switchBy(page, lang, 'highlightStep').click()],
    ['large-targets', () => switchBy(page, lang, 'largeTargets').click()],
    ['reach-mode', () => switchBy(page, lang, 'reachMode').click()],
    ['caption-size-max', async () => { await radioBy(page, lang, 'capLarger').click(); }],
    ['reduced-motion', () => switchBy(page, lang, 'reducedMotion').click()],
  ];
  for (const [id, apply] of modes) {
    if (process.env.ONLY && !process.env.ONLY.split(',').includes(id)) continue;
    await openIt();
    await apply(); await sleep(400);
    if (id === 'focus-mask') { await page.mouse.move(width * 0.6, height * 0.45); }
    if (id === 'reading-guide') { await page.mouse.move(width * 0.6, height * 0.35); }
    const count = await page.locator('[data-testid="a11y-count"]').textContent();
    await closeIt(); await sleep(900);
    if (id === 'focus-mask' || id === 'reading-guide') await page.mouse.move(width * 0.6, height * 0.5);
    await sleep(300);
    await shot(page, name(`mode-${id}`));
    results.push({ size: tag, lang, mode: id, countText: count });
    await openIt(); await panelReset(page); await closeIt(); await sleep(500);
  }
  results.push({ size: tag, lang, consoleErrors: s.errors });
  console.log(tag, lang, 'errors', s.errors.length);
  await s.close();
}
fs.writeFileSync(`${new URL('../', import.meta.url).pathname.replace(/^\/(\w:)/, '$1')}modes-${process.argv[2] ?? 'all'}.json`, JSON.stringify(results, null, 2));
