// Evidence only: coverage vs slowdown trade-off. Every 4th routable pair, voice on, English, for several slowdown caps.
import { writeFileSync } from 'node:fs';
import { setup, buildCases } from '../../directions-audit-2026-12-13/scripts/audit-lib.mjs';
import { loader } from '../../directions-audit-2026-12-13/scripts/load.mjs';
const env = await setup(); const load = await loader(); const rs = await load('apps/web/lib/route-steps.ts');
const names = new Map(env.bundles.map(b => [b.floorData.floor.id, b.floorData.floor.name]));
const caps = [1, 1.1, 1.15, 1.25, 1.5, 2, 3];
const acc = Object.fromEntries(caps.map(c => [c, { must: 0, spoken: 0, allRoutes: 0, routes: 0, ratios: [] }]));
let n = 0;
for (const c of buildCases(env, { accessibleOnly: [false], crossStride: 1 })) {
  if (n++ % 4) continue;
  const route = env.findRoute(c.graph, c.start, c.end, { accessibleOnly: false, unsafeGeometry: c.unsafeGeometry }); if (route.status !== 'ok') continue;
  const parts = env.playback.routePlaybackPlan(c.graph, route); const base = env.playback.playbackPlanDuration(parts); if (!base) continue;
  const steps = rs.buildRouteSteps({ graph: c.graph, route, parts, floorName: id => names.get(id) });
  for (const cap of caps) {
    const plan = rs.planSteps(steps, parts, 'en', cap > 1, cap), a = acc[cap]; a.routes++;
    let all = true; steps.forEach((s, i) => { if (s.value >= 3) { a.must++; if (plan.covered[i]) a.spoken++; else all = false; } }); if (all) a.allRoutes++;
    a.ratios.push(plan.totalMs / base);
  }
}
const pct = (arr, p) => [...arr].sort((x, y) => x - y)[Math.min(arr.length - 1, Math.floor(p * arr.length))];
const out = caps.map(cap => { const a = acc[cap]; return { maxSlowdown: cap, highPrioritySpokenShare: Number((a.spoken / a.must).toFixed(4)), routesWithEveryHighPrioritySpoken: Number((a.allRoutes / a.routes).toFixed(4)), durationVsBaseMedian: Number(pct(a.ratios, .5).toFixed(3)), p90: Number(pct(a.ratios, .9).toFixed(3)), max: Number(a.ratios.reduce((x, y) => Math.max(x, y), 0).toFixed(3)) }; });
writeFileSync(new URL('../sweep.json', import.meta.url), JSON.stringify({ routes: acc[1].routes, note: 'English, voice on, every 4th routable pair; maxSlowdown 1 = no slowdown', rows: out }, null, 2)); console.log(JSON.stringify(out, null, 1)); process.exit(0);
