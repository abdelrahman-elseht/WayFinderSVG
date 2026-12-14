// v2: same cases as shots-normal.mjs plus G-06 (has a route note); records card height and placement side; saves en small, large, ar small, G-06 and follow near to shots/v2.
import { open, selectRoom, startRoute, hold, release, sleep, OUT } from './lib.mjs';
import fs from 'node:fs';
const cases = [
  { lang: 'en', name: 'small', code: 'G-36', keep: true }, { lang: 'en', name: 'large', code: 'G-05', keep: true },
  { lang: 'en', name: 'left-edge', code: 'G-36', drag: [-700, 0] }, { lang: 'en', name: 'top-edge', code: 'G-52', drag: [0, -330] },
  { lang: 'ar', name: 'small', code: 'G-36', keep: true }, { lang: 'ar', name: 'large', code: 'G-05' },
  { lang: 'ar', name: 'left-edge', code: 'G-36', drag: [-700, 0] }, { lang: 'ar', name: 'right-edge', code: 'G-36', drag: [620, 0] },
  { lang: 'en', name: 'small-high-contrast', code: 'G-36', a11y: { contrast: 'high' } }, { lang: 'en', name: 'small-text-size-2', code: 'G-36', a11y: { textSize: 2 } },
  { lang: 'en', name: 'small-dark', code: 'G-36', a11y: { contrast: 'dark' } },
  { lang: 'en', name: 'route-note-G-06', code: 'G-06', keep: true },
];
const report = [];
for (const c of cases) {
  const { page, errors, close } = await open({ lang: c.lang, a11y: c.a11y });
  await selectRoom(page, c.code);
  if (c.drag) { const [dx, dy] = c.drag; await page.mouse.move(900, 930); await page.mouse.down(); await page.mouse.move(900 + dx / 2, 930 + dy / 2, { steps: 12 }); await page.mouse.move(900 + dx, 930 + dy, { steps: 12 }); await page.mouse.up(); await sleep(500); }
  const name = `normal-${c.lang}-${c.name}`;
  if (c.keep) await page.screenshot({ path: `${OUT}/shots/v2/${name}.png` });
  const info = await page.evaluate(() => { const s = document.querySelector('.room-popup'); const r = document.querySelector('[data-testid="room-details"]').getBoundingClientRect(); return { side: s.dataset.side, pinned: s.hasAttribute('data-pinned'), w: Math.round(r.width), h: Math.round(r.height), hint: !!document.querySelector('.rp-note-hint'), more: !!document.querySelector('.rp-more') }; });
  report.push({ name, ...info, errors: errors.filter(e => !/404/.test(e)) });
  console.log(name, JSON.stringify(info));
  await close();
}
{
  const { page, errors, close } = await open({ follow: true });
  await startRoute(page, 'G-29'); await sleep(300);
  await hold(page, .88); await sleep(1800);
  await page.screenshot({ path: `${OUT}/shots/v2/follow-en-near.png` });
  const sc = await page.evaluate(() => ({ side: document.querySelector('.room-popup').dataset.side, h: Math.round(document.querySelector('[data-testid="room-details"]').getBoundingClientRect().height) }));
  report.push({ name: 'follow-en-near', ...sc, errors: errors.filter(e => !/404/.test(e)) }); console.log('follow near', JSON.stringify(sc));
  await release(page); await close();
}
fs.writeFileSync(`${OUT}/shots/v2/report.json`, JSON.stringify(report, null, 1));
const above = report.filter(r => r.side === 'above').length; console.log('above', above, 'of', report.length);
