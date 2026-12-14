// Normal-view screenshots: small, large, left-edge, top-edge rooms in en; ar; one high-contrast mode. 1920x1080, production build, headed Chrome.
import { open, selectRoom, shot, sleep } from './lib.mjs';
import fs from 'node:fs';
const cases = [
  { lang: 'en', name: 'small', code: 'G-36' },
  { lang: 'en', name: 'large', code: 'G-05' },
  { lang: 'en', name: 'left-edge', code: 'G-36', drag: [-700, 0] },
  { lang: 'en', name: 'top-edge', code: 'G-52', drag: [0, -330] },
  { lang: 'ar', name: 'small', code: 'G-36' },
  { lang: 'ar', name: 'large', code: 'G-05' },
  { lang: 'ar', name: 'left-edge', code: 'G-36', drag: [-700, 0] },
  { lang: 'ar', name: 'right-edge', code: 'G-36', drag: [620, 0] },
  { lang: 'en', name: 'small-high-contrast', code: 'G-36', a11y: { contrast: 'high' } },
  { lang: 'en', name: 'small-text-size-2', code: 'G-36', a11y: { textSize: 2 } },
  { lang: 'en', name: 'small-dark', code: 'G-36', a11y: { contrast: 'dark' } },
];
const report = [];
for (const c of cases) {
  const { page, errors, close } = await open({ lang: c.lang, a11y: c.a11y });
  await selectRoom(page, c.code);
  if (c.drag) { const [dx, dy] = c.drag; await page.mouse.move(900, 930); await page.mouse.down(); await page.mouse.move(900 + dx / 2, 930 + dy / 2, { steps: 12 }); await page.mouse.move(900 + dx, 930 + dy, { steps: 12 }); await page.mouse.up(); await sleep(500); }
  const name = `normal-${c.lang}-${c.name}`;
  await shot(page, name);
  const info = await page.evaluate(() => { const s = document.querySelector('.room-popup'); const r = document.querySelector('[data-testid="room-details"]').getBoundingClientRect(); const w = document.querySelector('.map-workspace').getBoundingClientRect(); const cv = document.querySelector('[data-testid="floor-map"]').getBoundingClientRect(); return { side: s.dataset.side, pinned: s.hasAttribute('data-pinned'), card: [r.left, r.top, r.right, r.bottom].map(Math.round), workspace: [w.left, w.top, w.right, w.bottom].map(Math.round), canvas: [cv.left, cv.top, cv.width, cv.height].map(Math.round) }; });
  report.push({ name, ...info, errors: errors.filter(e => !/404/.test(e)) });
  console.log(name, JSON.stringify(info));
  await close();
}
fs.writeFileSync(new URL('../shots/shots-normal.json', import.meta.url), JSON.stringify(report, null, 1));
