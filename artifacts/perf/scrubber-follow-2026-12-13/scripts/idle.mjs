// Idle map with a route ready (paused): GL clears, React renders and scrubber DOM mutations over 2 s.
import fs from 'node:fs'; import path from 'node:path';
import { open, startRoute, sleep, pb, slider } from './lib.mjs';
const OUT = new URL('../', import.meta.url).pathname.replace(/^\/(\w:)/, '$1');
const out = {};
for (const follow of [false, true]) {
  const s = await open({ out: OUT + 'raw', name: 'idle', follow }); const { page } = s;
  await startRoute(page, 'gf', 'Lounge'); await sleep(800);
  await page.locator('[data-testid="playback-toggle"]').click(); await sleep(1500);
  await page.evaluate(() => { window.__mut = 0; new MutationObserver(r => { window.__mut += r.length; }).observe(document.querySelector('.route-scrubber'), { attributes: true, childList: true, subtree: true, characterData: true }); });
  const c0 = await page.evaluate(() => window.__clears); const r0 = (await pb(page)).renders; const f0 = await page.evaluate(() => window.__playback.progress());
  await sleep(2000);
  const c1 = await page.evaluate(() => window.__clears); const r1 = (await pb(page)).renders; const mut = await page.evaluate(() => window.__mut);
  out[follow ? 'followOn' : 'followOff'] = { phase: (await pb(page)).phase, glClearsOver2s: c1 - c0, reactRendersOver2s: r1 - r0, scrubberDomMutationsOver2s: mut, errors: s.errors };
  await s.close();
}
console.log(JSON.stringify(out)); fs.writeFileSync(path.join(OUT, 'idle.json'), JSON.stringify(out, null, 2));
