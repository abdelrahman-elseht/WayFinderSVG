// Evidence only: idle map with a route ready (paused mid-route, and complete): canvas clears, React renders and caption DOM mutations over 2 s.
import fs from 'node:fs'; import path from 'node:path';
import { open, startRoute, waitComplete, sleep, setSettings } from './lib.mjs';
const OUT = new URL('../', import.meta.url).pathname.replace(/^\/(\w:)/, '$1');
setSettings(true, true);
const out = {};
const s = await open({ out: path.join(OUT, 'raw'), name: 'idle' }); const { page } = s;
await startRoute(page, 'gf', 'Lounge'); await waitComplete(page); await sleep(800);
const measure = async () => {
  await page.evaluate(() => { window.__mut = 0; new MutationObserver(r => { window.__mut += r.length; }).observe(document.querySelector('.map-workspace'), { attributes: true, childList: true, subtree: true, characterData: true }); window.__capMut = 0; new MutationObserver(r => { window.__capMut += r.length; }).observe(document.querySelector('[data-testid="route-captions"]'), { attributes: true, childList: true, subtree: true, characterData: true }); });
  const c0 = await page.evaluate(() => window.__clears); const r0 = await page.evaluate(() => window.__playback.renders());
  await sleep(2000);
  return { glClearsOver2s: (await page.evaluate(() => window.__clears)) - c0, reactRendersOver2s: (await page.evaluate(() => window.__playback.renders())) - r0, captionDomMutationsOver2s: await page.evaluate(() => window.__capMut), mapWorkspaceMutationsOver2s: await page.evaluate(() => window.__mut) };
};
out.complete = { phase: await page.evaluate(() => window.__playback.phase()), ...await measure() };
await page.locator('[data-testid="route-scrubber-slider"]').focus(); await page.keyboard.press('Home'); await sleep(300);
await page.locator('[data-testid="playback-toggle"]').click(); await sleep(1200); await page.locator('[data-testid="playback-toggle"]').click(); await sleep(500);
out.pausedMidRoute = { phase: await page.evaluate(() => window.__playback.phase()), progress: await page.evaluate(() => window.__playback.progress()), ...await measure() };
out.consoleErrors = s.errors;
fs.writeFileSync(path.join(OUT, 'idle.json'), JSON.stringify(out, null, 2)); console.log(JSON.stringify(out)); await s.close();
