import { open, startRoute, sleep, parseArgs, trackBox, pointer, xFor } from './lib.mjs';
const a = parseArgs();
const s = await open({ out: new URL('../raw/', import.meta.url).pathname.replace(/^\/(\w:)/, '$1'), name: 'fadesweep', follow: true });
const { page, cdp } = s; await startRoute(page, a.scenario ?? 'gf', a.dest ?? 'Lounge'); await sleep(500);
const box = await trackBox(page); const y = box.y + box.height / 2; const inp = pointer(page, cdp, 'mouse');
await inp.down(xFor(box, .05, false), y);
const res = [];
for (let p = .05; p <= .96; p += .025) { await inp.move(xFor(box, p, false), y); await sleep(350); res.push([+p.toFixed(2), await page.evaluate(() => window.__follow ? [window.__follow.entries(), window.__follow.occluders(), window.__follow.faded().join(','), window.__follow.sight().join(',')] : null) ]); }
console.log(JSON.stringify(res.filter(r => r[1] && (r[1][2] || r[1][3])))); await inp.up(); await s.close();
