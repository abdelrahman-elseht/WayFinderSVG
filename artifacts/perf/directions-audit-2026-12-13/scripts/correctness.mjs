// Ownership: audit-only. Recomputes each turn's direction from route geometry and compares it with route.instructions.
// Usage: node correctness.mjs [crossStride=1]. Writes ../correctness.json, ../disagreements-raw.json.
import { writeFileSync } from 'node:fs';
import { setup, buildCases, computedTurns, routeRuns, heading, wrap, cross, dist } from './audit-lib.mjs';

const crossStride = Number(process.argv[2] ?? 1);
const env = await setup();
const roomByDoor = new Map();
for (const b of env.bundles) for (const room of b.floorData.rooms) if (room.doorNodeId) roomByDoor.set(room.doorNodeId, { ...room, floor: b.floorData.floor.id });
const TURN = new Set(['left', 'right', 'slight-left', 'slight-right', 'destination-left', 'destination-right']);
const sideOf = (t) => t.includes('left') ? 'left' : 'right';

const t0 = Date.now();
const cases = buildCases(env, { accessibleOnly: [false], crossStride });
const stats = {};
const B0 = () => ({ routes: 0, noRoute: 0, noRouteReasons: {}, turns: 0, agree: 0, disagree: 0, thresholdNear: 0, reversalTurns: 0,
  countMismatchRoutes: 0, destinations: 0, destAgree: 0, destMismatch: 0, destMismatchSpike: 0, destAmbiguous: 0, destNoRoom: 0 });
const bucket = (floor) => (stats[floor] ??= B0());
const disagreements = [];
const reversalSites = new Map(); // distinct spike/reversal sites (vertex + instructed type)
const destSpike = new Map();
let routesOk = 0;
for (const c of cases) {
  const route = env.findRoute(c.graph, c.start, c.end, { accessibleOnly: c.accessibleOnly, unsafeGeometry: c.unsafeGeometry });
  const floorKey = c.kind === 'single' ? c.floors[0] : `${c.floors[0]}>${c.floors[1]}`;
  const B = bucket(floorKey);
  B.routes++;
  if (route.status !== 'ok') { B.noRoute++; B.noRouteReasons[route.status] = (B.noRouteReasons[route.status] ?? 0) + 1; continue; }
  routesOk++;
  const runs = routeRuns(c.graph, route);
  const comp = computedTurns(runs);
  const instr = route.instructions.filter(i => TURN.has(i.type));
  if (comp.length !== instr.length) {
    B.countMismatchRoutes++;
    if (disagreements.length < 5000) disagreements.push({ kind: 'count-mismatch', key: c.key, floor: floorKey, computed: comp.map(x => x.cls), instructed: instr.map(i => i.type) });
  }
  for (let k = 0; k < Math.min(comp.length, instr.length); k++) {
    const x = comp[k], y = instr[k];
    const m = Math.abs(x.delta);
    if (y.type.startsWith('destination')) continue; // judged against room side below
    B.turns++;
    if (m > 170) { // U-turn: the instruction should say turn around, not left or right
      B.reversalTurns++;
      const site = `${Math.round(x.vertex[0] * 2) / 2},${Math.round(x.vertex[1] * 2) / 2}|${y.type}`;
      const s = reversalSites.get(site) ?? { vertex: x.vertex, instructed: y.type, floors: new Set(), routes: 0, nodeIds: new Set() };
      s.routes++; s.floors.add(floorKey); s.nodeIds.add(y.nodeId); reversalSites.set(site, s);
      continue;
    }
    if ((m >= 14 && m <= 16) || (m >= 44 && m <= 46)) { B.thresholdNear++; continue; }
    if (sideOf(y.type) === (x.delta > 0 ? 'right' : 'left') && y.type === x.cls) B.agree++;
    else {
      B.disagree++;
      disagreements.push({ kind: 'turn-mismatch', key: c.key, floor: floorKey, from: c.start, to: c.end, node: y.nodeId,
        computedDelta: Number(x.delta.toFixed(2)), computedClass: x.cls, instructed: y.type, vertex: x.vertex });
    }
  }
  // Destination side: room centroid relative to the walking heading on the final approach.
  const dest = route.instructions.find(i => i.type.startsWith('destination'));
  if (dest) {
    const room = roomByDoor.get(c.end);
    const lastRun = runs.at(-1);
    const lastEdge = route.edgeIds.length - 1;
    const k0 = lastRun ? lastRun.vectors.findIndex(v => v.edge === lastEdge) : -1;
    if (!room || k0 <= 0) { B.destNoRoom++; }
    else {
      B.destinations++;
      const incoming = lastRun.vectors[k0 - 1].v;
      const J = lastRun.vectors[k0].point;
      const rel = [room.centroid[0] - J[0], room.centroid[1] - J[1]];
      const relAngle = wrap(heading(rel) - heading(incoming));
      const roomSide = cross(incoming, rel) > 0 ? 'right' : 'left';
      const instrSide = sideOf(dest.type);
      // The final junction turn that produced this instruction (last computed turn), if any.
      const finalTurn = comp.at(-1);
      const reversalAtJunction = finalTurn && Math.abs(finalTurn.delta) > 170;
      if (Math.abs(relAngle) < 10 || Math.abs(relAngle) > 170) { B.destAmbiguous++; }
      else if (instrSide === roomSide) B.destAgree++;
      else {
        B.destMismatch++;
        if (reversalAtJunction) {
          B.destMismatchSpike++;
          const site = `${Math.round(J[0] * 2) / 2},${Math.round(J[1] * 2) / 2}`;
          destSpike.set(site, (destSpike.get(site) ?? 0) + 1);
        }
        disagreements.push({ kind: 'destination-side-mismatch', spikeAtFinalJunction: !!reversalAtJunction, key: c.key, floor: floorKey,
          from: c.start, to: c.end, node: dest.nodeId, roomId: room.id, roomCentroid: room.centroid.map(v => Number(v.toFixed(1))),
          junction: J.map(v => Number(v.toFixed(2))), incoming: incoming.map(v => Number(v.toFixed(2))),
          roomRelAngleDeg: Number(relAngle.toFixed(2)), roomSide, instructed: dest.type, finalTurnDelta: finalTurn ? Number(finalTurn.delta.toFixed(2)) : null });
      }
    }
  }
}
const elapsed = (Date.now() - t0) / 1000;
const total = Object.values(stats).reduce((acc, s) => { for (const k of Object.keys(s)) { if (typeof s[k] === 'number') acc[k] = (acc[k] ?? 0) + s[k]; } return acc; }, {});
const reversalList = [...reversalSites.values()].map(s => ({ vertex: s.vertex.map(v => Number(v.toFixed(2))), instructed: s.instructed,
  floors: [...s.floors], routesAffected: s.routes, nodeIds: [...s.nodeIds] })).sort((a, b) => b.routesAffected - a.routesAffected);
const out = { generatedBy: 'artifacts/perf/directions-audit-2026-12-13/scripts/correctness.mjs', crossStride, accessibleOnly: false,
  cases: cases.length, routesOk, elapsedSeconds: Number(elapsed.toFixed(1)),
  method: { sign: 'delta = wrap(heading_out - heading_in); heading = atan2(dy, dx) in SVG y-down; delta > 0 => right, < 0 => left', straightBelowDeg: 15, slightBelowDeg: 45,
    thresholdNear: '14-16 or 44-46 deg (counted, not judged)', reversal: '|delta| > 170 deg (U-turn-like; counted as reversalTurns, not judged left/right)',
    destination: 'room centroid side relative to incoming heading at the junction before the door edge; ambiguous if |angle| < 10 or > 170 deg; spike = final junction delta > 170 deg' },
  perFloor: stats, total,
  reversalSites: { distinct: reversalList.length, occurrences: reversalList.reduce((a, s) => a + s.routesAffected, 0), top: reversalList.slice(0, 15) },
  destinationSpikeSites: { distinct: destSpike.size, top: [...destSpike.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10) },
  disagreementCounts: disagreements.reduce((acc, d) => { acc[d.kind] = (acc[d.kind] ?? 0) + 1; return acc; }, {}),
};
writeFileSync(new URL('../correctness.json', import.meta.url), JSON.stringify(out, null, 2));
writeFileSync(new URL('../disagreements-raw.json', import.meta.url), JSON.stringify(disagreements, null, 1));
console.log(JSON.stringify({ cases: out.cases, routesOk, elapsedSeconds: out.elapsedSeconds, total, reversalSites: { distinct: reversalList.length, occurrences: out.reversalSites.occurrences }, destinationSpikeSites: out.destinationSpikeSites.distinct, disagreementCounts: out.disagreementCounts }, null, 1));
process.exit(0);
