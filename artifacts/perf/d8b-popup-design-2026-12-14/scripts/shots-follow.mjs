// Follow view stills at three moments (far: label, mid: growing, near: full card), found by scrubbing to where the card scale is ~0.42, ~0.72 and 1.
import { open, startRoute, hold, release, shot, sleep } from './lib.mjs';
import fs from 'node:fs';
const results = [];
for (const lang of ['en', 'ar']) {
  const { page, errors, close } = await open({ follow: true, lang });
  await startRoute(page, 'G-29');
  await sleep(300);
  const rtl = lang === 'ar';
  const read = () => page.evaluate(() => { const g = s => document.querySelector(s); const sh = g('.room-popup'); return { scale: +(sh?.style.transform.match(/scale\(([^)]*)\)/)?.[1] ?? -1), plate: +g('.room-popup-plate')?.style.opacity, content: +g('.rp-body')?.style.opacity, label: +(g('.room-popup-label')?.style.opacity ?? -1), side: sh?.dataset.side, rect: (() => { const el = +(g('.room-popup-label')?.style.opacity ?? 0) > .5 ? g('.room-popup-pill') : g('.room-popup-plate'); const r = el.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); })(), tf: sh?.style.transform, pct: document.querySelector('[data-testid="route-scrubber-slider"]').getAttribute('aria-valuenow') }; });
  const plan = [['far', .35], ['mid', .7], ['near', 1]];
  for (const [name, wantScale] of plan.map(([n, s]) => [n, n === 'far' ? .4 : n === 'mid' ? .8 : 1])) {
    let best = null;
    for (let p = name === 'far' ? .28 : .4; p <= (name === 'far' ? .2801 : 1.0001); p += .02) {
      await hold(page, Math.min(1, p), rtl); await sleep(name === 'far' ? 350 : 650);
      const r = await read();
      const err = Math.abs(r.scale - wantScale);
      if (!best || err < best.err) best = { err, p, r };
      if (name === 'far' && r.scale <= .41 && r.label > .99) break;
      if (r.scale >= wantScale && name !== 'far') break;
    }
    await hold(page, best.p, rtl); await sleep(1600);
    const fin = await read();
    await shot(page, `follow-${lang}-${name}`);
    console.log(lang, name, 'p', best.p.toFixed(2), JSON.stringify(fin));
    results.push({ lang, name, p: best.p, ...fin });
  }
  await release(page);
  console.log('errors', errors.filter(e => !/404/.test(e)));
  await close();
}
fs.writeFileSync(new URL('../shots/shots-follow.json', import.meta.url), JSON.stringify(results, null, 1));
