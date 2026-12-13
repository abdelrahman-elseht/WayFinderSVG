// Ownership: audit-only. Usefulness (instruction counts, short legs, duplicates, distance fields) and timing
// (where each turn falls along the route, and when the playback arrow reaches it). Writes ../usefulness.json and ../timing.json.
import { writeFileSync } from 'node:fs';
import { setup, buildCases, computedTurns, routeRuns } from './audit-lib.mjs';

const env = await setup();
const pb = env.playback;
const TURN = new Set(['left', 'right', 'slight-left', 'slight-right', 'destination-left', 'destination-right']);
const VERT = new Set(['stairs', 'elevator', 'escalator']);
const WORDS_PER_SEC = 2.5, LATENCY_S = 0.3, MARGIN_S = 0.5; // stated assumptions, see timing.md
const speechSec = (text) => text.trim().split(/\s+/).filter(Boolean).length / WORDS_PER_SEC + LATENCY_S;

const cases = buildCases(env, { accessibleOnly: [false], crossStride: 1 });
const routes = [];
const perType = {};
const clamp = { parts: 0, clampedMin: 0, clampedMax: 0, unclamped: 0 };
const timingRoutes = [];
let alignmentSkips = 0;
for (const c of cases) {
  const route = env.findRoute(c.graph, c.start, c.end, { accessibleOnly: false, unsafeGeometry: c.unsafeGeometry });
  if (route.status !== 'ok') continue;
  const ins = route.instructions;
  const turns = ins.filter(i => TURN.has(i.type));
  const runs = routeRuns(c.graph, route);
  const parts = pb.routePlaybackPlan(c.graph, route);
  const total = pb.playbackPlanDuration(parts);
  const floorParts = parts.map((p, i) => ({ ...p, idx: i })).filter(p => p.kind === 'floor');
  for (const p of floorParts) { clamp.parts++; const L = pb.routeArcLength(p.points); const raw = L / 0.25; if (raw < 900) clamp.clampedMin++; else if (raw > 9000) clamp.clampedMax++; else clamp.unclamped++; }
  // ---- usefulness ----
  const legs = turns.filter(t => t.distance !== null && t.distance !== undefined);
  const dupConsecutive = ins.reduce((n, x, i) => n + (i > 0 && ins[i - 1].type === x.type && ins[i - 1].nodeId === x.nodeId ? 1 : 0), 0);
  const textCounts = {}; for (const x of ins) textCounts[x.text.en] = (textCounts[x.text.en] ?? 0) + 1;
  const repeatedText = Object.values(textCounts).reduce((n, v) => n + (v > 1 ? v - 1 : 0), 0);
  const metreWords = ins.filter(x => /\b(m|metre|meter|metres|meters)\b|متر/i.test(x.text.en + x.text.ar)).length;
  const digits = ins.filter(x => /\d/.test(x.text.en + x.text.ar)).length;
  const meterUnit = ins.filter(x => x.distanceUnit === 'meter').length;
  const landmarkish = ins.filter(x => /[GFS]-\d|room|door|desk|lift|sign/i.test(x.text.en)).length;
  const record = {
    key: c.key, kind: c.kind, floors: c.floors, nInstr: ins.length, nTurns: turns.length, nContinue: ins.filter(i => i.type === 'continue').length,
    nVertical: ins.filter(i => VERT.has(i.type)).length, legsWithDistance: legs.length,
    shortLegs5: legs.filter(t => t.distance < 5).length, shortLegs20: legs.filter(t => t.distance < 20).length,
    dupConsecutive, repeatedText, metreWords, digits, meterUnit, landmarkish, routeDistance: route.distance,
    partsFloor: floorParts.length, runs: runs.length,
  };
  routes.push(record);
  for (const t of turns) { perType[t.type] = (perType[t.type] ?? 0) + 1; }

  // ---- timing ----
  if (runs.length !== floorParts.length) { alignmentSkips++; continue; }
  const T_before = []; let acc = 0;
  parts.forEach((p, i) => { T_before[i] = acc; acc += p.duration; });
  const L = floorParts.map(p => pb.routeArcLength(p.points));
  const sumL = L.reduce((a, b) => a + b, 0);
  const lenBefore = []; let lb = 0; floorParts.forEach((p, r) => { lenBefore[r] = lb; lb += L[r]; });
  const timeAt = (r, s) => { const p = floorParts[r]; const frac = L[r] > 0 ? Math.min(1, Math.max(0, s / L[r])) : 0; return T_before[p.idx] + p.duration * frac; };
  const distAt = (r, s) => sumL > 0 ? (lenBefore[r] + s) / sumL : 0;
  const speedAt = (r) => L[r] > 0 ? floorParts[r].duration / L[r] : 0; // ms per drawing unit
  const globalTurns = [];
  runs.forEach((run, r) => {
    const cum = [0]; run.vectors.forEach((v, j) => cum.push(cum[j] + Math.hypot(v.v[0], v.v[1])));
    for (const t of computedTurns([run])) {
      globalTurns.push({ r, s: cum[t.step], cls: t.cls, delta: t.delta });
    }
  });
  if (globalTurns.length !== turns.length) { alignmentSkips++; continue; }
  const timed = [];
  let ti = 0;
  for (const i of ins) {
    let r = null, s = null, t = null;
    if (i.type === 'start') { t = 0; }
    else if (i.type === 'arrival') { t = total; }
    else if (VERT.has(i.type)) { const k = parts.findIndex(p => p.kind === 'transition' && p.fromNodeId === i.nodeId); t = k >= 0 ? T_before[k] : null; }
    else if (TURN.has(i.type)) { const g = globalTurns[ti++]; r = g.r; s = g.s; t = timeAt(r, s); }
    else { t = null; } // continue / enter-corridor: no per-node position computed here
    if (t === null) continue;
    const speechS = speechSec(i.text.en);
    const lead = (speechS + MARGIN_S) * 1000;
    const announceMs = Math.max(0, t - lead);
    timed.push({ type: i.type, en: i.text.en, ar: i.text.ar, timeMs: Math.round(t), fraction: r === null ? (i.type === 'arrival' ? 1 : 0) : Number(distAt(r, s).toFixed(4)),
      partFloor: r === null ? null : floorParts[r].floorId, speedMsPerUnit: r === null ? null : Number(speedAt(r).toFixed(3)), speechSec: Number(speechS.toFixed(2)), announceMs: Math.round(announceMs) });
  }
  // Collisions: a later cue starts before the earlier utterance finishes (app's speak() cancels the earlier one).
  let collisions = 0;
  for (let k = 1; k < timed.length; k++) if (timed[k].timeMs - timed[k - 1].timeMs < timed[k - 1].speechSec * 1000) collisions++;
  timingRoutes.push({ key: c.key, kind: c.kind, totalMs: total, nTimed: timed.length, collisions, timed, nRoutes: routes.length });
}
const pct = (arr, p) => { if (!arr.length) return null; const s = [...arr].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const med = (a) => pct(a, 0.5), max = (a) => a.length ? a.reduce((m, v) => (v > m ? v : m), -Infinity) : null;
const byKind = (k) => routes.filter(r => (k === 'all' ? true : r.kind === k));
const summarize = (rs) => ({ routes: rs.length, nInstrMedian: med(rs.map(r => r.nInstr)), nInstrP90: pct(rs.map(r => r.nInstr), .9), nInstrMax: max(rs.map(r => r.nInstr)),
  nTurnsMedian: med(rs.map(r => r.nTurns)), nTurnsMax: max(rs.map(r => r.nTurns)), routesWithShortLeg5: rs.filter(r => r.shortLegs5 > 0).length,
  totalShortLegs5: rs.reduce((a, r) => a + r.shortLegs5, 0), totalShortLegs20: rs.reduce((a, r) => a + r.shortLegs20, 0), totalLegsWithDistance: rs.reduce((a, r) => a + r.legsWithDistance, 0),
  routesWithDupConsecutive: rs.filter(r => r.dupConsecutive > 0).length, totalDupConsecutive: rs.reduce((a, r) => a + r.dupConsecutive, 0),
  totalRepeatedText: rs.reduce((a, r) => a + r.repeatedText, 0), totalMetreWords: rs.reduce((a, r) => a + r.metreWords, 0), totalDigitsInText: rs.reduce((a, r) => a + r.digits, 0),
  totalMeterUnitInstr: rs.reduce((a, r) => a + r.meterUnit, 0), totalLandmarkish: rs.reduce((a, r) => a + r.landmarkish, 0) });
const usefulness = { cases: cases.length, routesOk: routes.length, alignmentSkips,
  all: summarize(byKind('all')), single: summarize(byKind('single')), cross: summarize(byKind('cross')),
  perTypeInstructionCount: perType, routes };
const timing = { assumptions: { wordsPerSec: WORDS_PER_SEC, latencySec: LATENCY_S, marginSec: MARGIN_S, speedDrawingUnitsPerMs: 0.25, playbackMinMs: 900, playbackMaxMs: 9000, transitionMs: 200 },
  partClamping: clamp, routesTimed: timingRoutes.length, collisionsTotal: timingRoutes.reduce((a, r) => a + r.collisions, 0),
  routesWithCollision: timingRoutes.filter(r => r.collisions > 0).length,
  turnFractionMedian: med(timingRoutes.flatMap(r => r.timed.filter(t => t.partFloor !== null && t.type !== 'start').map(t => t.fraction))),
  leadDistanceUnits: null };
const leadUnits = timingRoutes.flatMap(r => r.timed.filter(t => t.partFloor !== null && t.speedMsPerUnit).map(t => (t.timeMs - t.announceMs) / t.speedMsPerUnit));
timing.leadDistanceUnits = { median: med(leadUnits), p90: pct(leadUnits, .9), max: max(leadUnits) };
const speedVals = timingRoutes.flatMap(r => r.timed.filter(t => t.speedMsPerUnit).map(t => t.speedMsPerUnit));
timing.msPerUnitRange = { min: speedVals.reduce((m, v) => (v < m ? v : m), Infinity), median: med(speedVals), max: max(speedVals) };
// Keep example timed lists for a few routes only (full set is large).
timing.examples = timingRoutes.filter((r, i) => i % 2000 === 0).slice(0, 8);
writeFileSync(new URL('../usefulness.json', import.meta.url), JSON.stringify(usefulness, null, 1));
writeFileSync(new URL('../timing.json', import.meta.url), JSON.stringify(timing, null, 1));
console.log(JSON.stringify({ cases: cases.length, routesOk: routes.length, alignmentSkips, all: usefulness.all, single: usefulness.single, cross: usefulness.cross, clamp, collisionsTotal: timing.collisionsTotal, routesWithCollision: timing.routesWithCollision, routesTimed: timing.routesTimed, leadDistanceUnits: timing.leadDistanceUnits, msPerUnitRange: timing.msPerUnitRange, turnFractionMedian: timing.turnFractionMedian, perTypeInstructionCount: perType }, null, 1));
process.exit(0);
