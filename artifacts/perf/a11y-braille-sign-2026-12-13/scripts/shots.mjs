// Evidence only: 1920x1080 screenshots of the caption and step list with Braille on, signs on and both, en and ar, through the panel UI;
// records console errors, requests to /sign/, and checks aria-hidden and dir on the Braille line.
import fs from 'node:fs';
import { open, startRoute, shot, sleep, L, switchBy, openPanel, pauseRoute, OUT } from './lib.mjs';
const results = [];
for (const lang of ['en', 'ar']) {
  const s = await open({ width: 1920, height: 1080, lang }); const { page } = s;
  const requests = []; page.on('response', r => { const u = r.url(); if (/\/sign\/|AltRender|alt-text/.test(u)) requests.push({ url: u.replace('http://127.0.0.1:3933', ''), status: r.status() }); });
  await startRoute(page); await pauseRoute(page);
  const before = requests.length;
  const toggle = async key => { await openPanel(page); await switchBy(page, lang, key).click(); await sleep(300); await page.keyboard.press('Escape'); await sleep(200); };
  const check = async name => {
    await sleep(1200);
    await page.waitForFunction(() => document.querySelectorAll('[data-testid="route-steps"] li').length > 0);
    const info = await page.evaluate(() => ({
      braille: [...document.querySelectorAll('[data-testid="alt-braille"]')].map(n => ({ text: n.textContent.slice(0, 60), dir: n.getAttribute('dir'), ariaHidden: n.getAttribute('aria-hidden') })).slice(0, 3),
      brailleCount: document.querySelectorAll('[data-testid="alt-braille"]').length,
      signImgs: document.querySelectorAll('[data-testid="alt-signs"] img').length, signBlocks: document.querySelectorAll('[data-testid="alt-signs"]').length,
      srText: [...document.querySelectorAll('.alt-source')].map(n => n.textContent).slice(0, 3),
      captionLive: document.querySelector('[data-testid="route-captions"]')?.getAttribute('aria-live'),
      stepItems: document.querySelectorAll('[data-testid="route-steps"] li').length,
    }));
    await shot(page, `${lang}-${name}`);
    const nav = page.locator('.navigation-panel'); const box = await nav.boundingBox();
    results.push({ lang, name, ...info, requestsSinceStart: requests.length - before });
  };
  await check('0-off');
  await toggle('braille'); await check('1-braille');
  await toggle('braille'); await toggle('signs'); await check('2-signs');
  await toggle('braille'); await check('3-both');
  // Both off again leaves no extra markup.
  await toggle('braille'); await toggle('signs'); await sleep(500);
  const after = await page.evaluate(() => ({ alt: document.querySelectorAll('[data-testid="alt-braille"],[data-testid="alt-signs"]').length }));
  results.push({ lang, name: '4-all-off', ...after });
  results.push({ lang, name: 'summary', consoleErrors: s.errors, signRequests: requests.filter(r => /\/sign\//.test(r.url)).length, badStatus: requests.filter(r => r.status >= 400) });
  await s.close();
}
fs.writeFileSync(OUT + 'shots.json', JSON.stringify(results, null, 1));
console.log(JSON.stringify(results.filter(r => r.name === 'summary'), null, 1));
