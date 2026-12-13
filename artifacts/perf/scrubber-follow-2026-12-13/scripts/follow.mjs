// Follow view checks: fade, picking, pin close-up, video. Usage: node follow.mjs --scenario gf|cross --name NAME [--video 1] [--dest X]
import fs from 'node:fs'; import path from 'node:path';
import { open, startRoute, sleep, parseArgs, pb } from './lib.mjs';
const a = parseArgs(); const OUT = new URL('../raw/', import.meta.url).pathname.replace(/^\/(\w:)/, '$1');
const checks = []; const log = {}; const check = (n, ok, d) => { checks.push({ name: n, ok: !!ok, detail: d }); console.log(ok ? 'PASS' : 'FAIL', n, d ?? ''); };
const s = await open({ out: OUT, name: a.name, video: a.video === '1', follow: true });
const { page } = s;
await startRoute(page, a.scenario, a.dest);
const picks = []; let lastPick = 0; let maxFaded = 0; let fadeTargets = 0; let picked = null; let blendSeen = 0; let pinShot = false; const floors = new Set();
for (let i = 0; i < 600; i++) {
  const st = await pb(page); floors.add(st.floor);
  const f = await page.evaluate(() => window.__follow ? { blend: window.__follow.blend(), faded: window.__follow.faded(), targets: window.__follow.fadeTargets() } : null);
  if (f) { blendSeen = Math.max(blendSeen, f.blend); maxFaded = Math.max(maxFaded, f.faded.length); fadeTargets = Math.max(fadeTargets, f.targets); }
  if (f && f.blend > .95 && picks.length < 5 && st.p > .3 && st.p < .85 && a.scenario === 'gf' && Date.now() - lastPick > 400) {
    lastPick = Date.now();
    const target = await page.evaluate(() => {
      const cam = window.__follow.camera(); const V = cam.position.constructor; const rect = document.querySelector('canvas').getBoundingClientRect();
      const { labels, center } = window.__roofNames; const cur = document.querySelector('.detail-card h2')?.textContent ?? '';
      let best = null;
      for (const l of labels(0)) {
        if (!l.name || (l.name.en ?? l.name) === cur) continue;
        const v = new V((l.center[0] - center[0]) / 100, .67, (l.center[1] - center[1]) / 100).project(cam);
        const x = rect.left + (v.x + 1) / 2 * rect.width, y = rect.top + (1 - v.y) / 2 * rect.height;
        if (v.z > 1 || x < rect.left + 220 || x > rect.right - 420 || y < rect.top + 160 || y > rect.bottom - 160) continue;
        const d = Math.hypot(x - rect.left - rect.width / 2, y - rect.top - rect.height * .45);
        if (!best || d < best.d) best = { d, x, y, name: l.name.en ?? l.name, code: l.code };
      }
      return best;
    });
    if (target) {
      await page.mouse.click(target.x, target.y); await sleep(150);
      const shown = await page.locator('.detail-card h2').first().textContent().catch(() => null);
      picks.push({ clicked: target.name, code: target.code, shown, ok: shown === target.name });
      if (picks.length === 1) await page.screenshot({ path: path.join(OUT, `${a.name}-pick.png`) });
    }
  }
  if (a.scenario === 'gf' && st.p > .93 && !pinShot) { pinShot = true; await page.screenshot({ path: path.join(OUT, `${a.name}-pin-full.png`) }); }
  if (st.phase === 'complete') break;
  await sleep(80);
}
log.picks = picks; log.maxFaded = maxFaded; log.fadeTargets = fadeTargets; log.blendSeen = blendSeen; log.floors = [...floors];
check('chase camera engaged', blendSeen > .95, blendSeen);
log.fadedDuringRoute = maxFaded; // informational: corridor routes rarely have a block on the sight line; fade is proven by fadeproof.mjs
check('roof text and door leaves register as fade targets', fadeTargets >= 2, fadeTargets);
if (a.scenario === 'gf') check('click on a roof while following selects that room', picks.length >= 2 && picks.filter(p => p.ok).length >= Math.ceil(picks.length * .6), JSON.stringify(picks));
check('0 console errors', s.errors.length === 0, s.errors.slice(0, 3).join(' | '));
fs.writeFileSync(path.join(OUT, `${a.name}.json`), JSON.stringify({ args: a, checks, log }, null, 2));
await s.close();
