import { open, startRoute, hold, release, shot, sleep } from './lib.mjs';
const code = process.argv[2] ?? 'G-29';
const { page, errors, close } = await open({ follow: true });
await startRoute(page, code);
await sleep(400);
for (const p of [.2, .4, .55, .65, .72, .8, .88, .95, 1]) {
  await hold(page, p); await sleep(1500);
  const info = await page.evaluate(() => { const g = s => document.querySelector(s); const l = g('.room-popup-label'), sh = g('.room-popup'); return { label: l?.style.opacity, plate: g('.room-popup-plate')?.style.opacity, content: g('.room-popup-content')?.style.opacity, scale: sh?.style.transform.match(/scale\(([^)]*)\)/)?.[1], side: sh?.dataset.side, pinned: sh?.hasAttribute('data-pinned') }; });
  console.log(p, JSON.stringify(info));
  await shot(page, `x-follow-${code}-${String(p).replace('.', '')}`);
}
await release(page);
console.log(errors.filter(e => !/404/.test(e)));
await close();
