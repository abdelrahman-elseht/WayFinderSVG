// Forces three blocks near the arrow to the faded state (dev hook) to prove roof text and door leaves fade with their block.
import path from 'node:path';
import { open, startRoute, sleep, trackBox, pointer, xFor } from './lib.mjs';
const OUT = new URL('../raw/', import.meta.url).pathname.replace(/^\/(\w:)/, '$1');
const s = await open({ out: OUT, name: 'fadeproof', follow: true }); const { page, cdp } = s;
await startRoute(page, 'gf', 'Lounge'); await sleep(400);
const box = await trackBox(page); const y = box.y + box.height / 2; const inp = pointer(page, cdp, 'mouse');
await inp.down(xFor(box, .45, false), y); await sleep(1500);
await page.screenshot({ path: path.join(OUT, 'fadeproof-before.png') });
const ids = await page.evaluate(() => {
  const cam = window.__follow.camera(); const V = cam.position.constructor; const rect = document.querySelector('canvas').getBoundingClientRect(); const { labels, center } = window.__roofNames;
  const scored = labels(0).map(l => { const v = new V((l.center[0] - center[0]) / 100, .67, (l.center[1] - center[1]) / 100).project(cam); return { id: l.id, d: Math.hypot(v.x - .25, v.y + .1), onscreen: Math.abs(v.x) < .9 && Math.abs(v.y) < .9 && v.z < 1 }; }).filter(x => x.onscreen).sort((a, b) => a.d - b.d);
  return scored.slice(0, 4).map(x => x.id);
});
await page.evaluate(ids => window.__follow.forceFade(ids), ids); await sleep(1500);
const faded = await page.evaluate(() => window.__follow.faded());
await page.screenshot({ path: path.join(OUT, 'fadeproof-after.png') });
const attr = await page.evaluate(() => { let r = null; window.__follow.scene().traverse(o => { if (o.geometry?.attributes?.aFade && !o.isInstancedMesh) { const a = o.geometry.attributes.aFade.array; r = { min: Math.min(...a), count: a.length, low: [...a].filter(v => v < 1).length }; } }); return r; });
console.log('roofAttr', JSON.stringify(attr));
console.log(JSON.stringify({ forced: ids, faded, targets: await page.evaluate(() => window.__follow.fadeTargets()) }));
await inp.up(); await s.close();
