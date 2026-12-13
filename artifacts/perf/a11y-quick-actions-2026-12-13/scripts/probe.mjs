import { open, startRoute, openPanel, sleep, L, radioBy } from './lib.mjs';
const s = await open({}); const { page } = s;
await startRoute(page); await sleep(500);
await page.evaluate(() => { document.documentElement.setAttribute('data-a11y-text', '4'); }); await sleep(500);
console.log(JSON.stringify(await page.evaluate(() => Object.fromEntries(['.directory-shell', '.directory-panel', '.map-workspace', '.qa-button', '.main-layout'].map(sel => { const e = document.querySelector(sel); const r = e.getBoundingClientRect(); return [sel, { x: Math.round(r.x), w: Math.round(r.width), basis: getComputedStyle(e).flexBasis, pos: getComputedStyle(e).position, zoom: getComputedStyle(e).zoom, varw: getComputedStyle(e).getPropertyValue('--directory-expanded-width') }]; })))));
await s.close();
