import { open, selectRoom, shot, ROOMS, sleep } from './lib.mjs';
const lang = process.argv[2] ?? 'en';
const only = process.argv[3];
const { page, errors, close } = await open({ lang });
for (const [k, code] of Object.entries(ROOMS)) {
  if (only && only !== k) continue;
  await selectRoom(page, code); await shot(page, `normal-${lang}-${k}`);
  console.log(k, await page.evaluate(() => { const s = document.querySelector('.room-popup'); const c = document.querySelector('[data-testid="room-details"]').getBoundingClientRect(); return { side: s.dataset.side, tf: s.style.transform, op: s.style.opacity, card: [c.x, c.y, c.width, c.height].map(Math.round) }; }));
  await page.locator('[data-testid="room-details"] button[aria-label="Close"]').click(); await sleep(300);
}
console.log('errors', errors);
await close();
