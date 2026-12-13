// Ownership: evidence only. Runs buildRouteSteps over every routable pair (same enumeration as the directions audit) and writes
// ../steps-quality.json, ../timing.json and ../examples.md. Reads repo modules through Vite SSR (cache on E:); writes only the evidence folder.
import { writeFileSync } from 'node:fs';
import { setup, buildCases } from '../../directions-audit-2026-12-13/scripts/audit-lib.mjs';
import { loader } from '../../directions-audit-2026-12-13/scripts/load.mjs';

const env = await setup();
const load = await loader();
const rs = await load('apps/web/lib/route-steps.ts');
const out = new URL('../', import.meta.url);
const floorNames = new Map(env.bundles.map(b => [b.floorData.floor.id, b.floorData.floor.name]));
const sideOf = (type) => type.endsWith('left') ? 'L' : type.endsWith('right') ? 'R' : null;
const VERT = new Set(['stairs', 'elevator', 'escalator']);
const pct = (arr, p) => { if (!arr.length) return null; const s = [...arr].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const stat = (arr) => ({ n: arr.length, median: pct(arr, 0.5), p90: pct(arr, 0.9), max: arr.reduce((a, b) => Math.max(a, b), -Infinity), min: arr.reduce((a, b) => Math.min(a, b), Infinity) });

const cases = buildCases(env, { accessibleOnly: [false], crossStride: 1 });
const acc = { routes: 0, before: [], after: [], beforeBy: {}, afterBy: {}, sideChanges: 0, keptTurns: 0, notSubsequence: 0, verticalSrc: 0, verticalKept: 0, destSrc: 0, destKept: 0, arrivalMissing: 0, misaligned: 0, routesMisaligned: 0, upgraded: 0, landmarks: 0, routesWithLandmark: 0, emptyOutputs: 0 };
const mk = () => ({ routes: 0, voiceCollisionsAfter: 0, spokenCues: 0, totalSteps: 0, must: 0, mustSpoken: 0, optional: 0, optionalSpoken: 0, routesAllMustSpoken: 0, byKind: {}, ratios: [], maxFactor: 1, windows: [], leads: [], monotoneViolations: 0, ratioSamples: [] });
const timing = { en: { on: mk(), off: mk() }, ar: { on: mk(), off: mk() } };
const samples = {};
const exampleKeys = {
  'GF-median': 'single|GF|B03-GF-G-01-approach|B03-GF-G-28-approach|false',
  'GF-max': 'single|GF|B03-GF-G-13-approach|B03-GF-G-32-approach|false',
  '01-spur': 'single|01|B03-01-F-07-approach|B03-01-F-23-approach|false',
  '02-median': 'single|02|B03-02-S-05-approach|B03-02-S-13-approach|false',
  'cross-GF-01': 'cross|GF>01|B03-transition-escalator-west|B03-GF-G-01-approach|B03-01-F-23-approach|false',
};
const examples = {};
for (const c of cases) {
  const route = env.findRoute(c.graph, c.start, c.end, { accessibleOnly: false, unsafeGeometry: c.unsafeGeometry });
  if (route.status !== 'ok') continue;
  const parts = env.playback.routePlaybackPlan(c.graph, route);
  const steps = rs.buildRouteSteps({ graph: c.graph, route, parts, floorName: id => floorNames.get(id) });
  const scope = c.kind === 'single' ? c.floors[0] : 'cross';
  acc.routes++;
  const src = route.instructions;
  acc.before.push(src.length); acc.after.push(steps.length);
  for (const [k, list] of [['beforeBy', src.length], ['afterBy', steps.length]]) (acc[k][scope] ??= []).push(list);
  const mis = rs.countMisaligned(c.graph, route); acc.misaligned += Math.max(0, mis); if (mis > 0) acc.routesMisaligned++;
  if (!steps.length) acc.emptyOutputs++;
  // left/right fidelity and subsequence
  const srcSides = src.map(i => sideOf(i.type)).filter((x, i) => x && !src[i].type.startsWith('destination')); // turn sides only
  const srcTurnSides = src.filter(i => ['left', 'right', 'slight-left', 'slight-right'].includes(i.type)).map(i => sideOf(i.type));
  const keptSides = [];
  for (const s of steps) if (s.kind === 'turn') {
    const rep = src[s.representative];
    acc.keptTurns++;
    if (sideOf(s.type) !== sideOf(rep.type)) acc.sideChanges++;
    if (s.type !== rep.type) acc.upgraded++;
    keptSides.push(sideOf(s.type));
  }
  let j = 0; for (const side of srcTurnSides) if (j < keptSides.length && keptSides[j] === side) j++;
  if (j !== keptSides.length) acc.notSubsequence++;
  const vs = src.filter(i => VERT.has(i.type)).length, vk = steps.filter(s => s.kind === 'vertical').length;
  acc.verticalSrc += vs; acc.verticalKept += vk;
  const ds = src.filter(i => i.type.startsWith('destination')).length, dk = steps.filter(s => s.kind === 'destination').length;
  acc.destSrc += ds; acc.destKept += dk;
  if (steps.at(-1)?.kind !== 'arrival') acc.arrivalMissing++;
  // timing and voice, per language, voice on (slowdown allowed) and voice off (base pace)
  const total = env.playback.playbackPlanDuration(parts);
  for (const lang of ['en', 'ar']) for (const voice of [true, false]) {
    const plan = rs.planSteps(steps, parts, lang, voice), T = timing[lang][voice ? 'on' : 'off'];
    T.routes++; T.totalSteps += steps.length;
    let all = 0; for (let i = 1; i < steps.length; i++) if (plan.voiceStartMs[i] < plan.voiceStartMs[i - 1] + plan.speechMs[i - 1]) all++;
    T.voiceCollisionsAfter += rs.spokenOverlaps(plan);
    T.spokenCues += plan.spoken.filter(Boolean).length;
    steps.forEach((st, i) => { const k = st.value >= 3 ? 'must' : 'optional'; T[k] += 1; if (plan.covered[i]) T[k + 'Spoken'] += 1; (T.byKind[st.kind] ??= { n: 0, spoken: 0 }).n++; if (plan.covered[i]) T.byKind[st.kind].spoken++; });
    if (steps.every((st, i) => st.value < 3 || plan.covered[i])) T.routesAllMustSpoken++;
    if (total > 0) T.ratios.push(plan.totalMs / total); T.maxFactor = Math.max(T.maxFactor, ...plan.factors);
    for (let i = 0; i < steps.length; i++) {
      if (i + 1 < steps.length) T.windows.push(plan.announceMs[i + 1] - plan.announceMs[i]);
      if (i > 0 && i < steps.length - 1) T.leads.push(plan.nodeMs[i] - plan.announceMs[i]);
      if (i > 0 && plan.announceMs[i] < plan.announceMs[i - 1]) T.monotoneViolations++;
    }
    if (voice && lang === 'en' && T.ratioSamples.length < 0) T.ratioSamples.push(0);
  }
  if (!samples[scope] || samples[scope].length < 3) (samples[scope] ??= []).push({ key: c.key, baseTotalMs: total, steps: steps.map(s => ({ kind: s.kind, type: s.type, caption: s.text.en, voice: s.voice.en, baseNodeMs: Math.round(s.nodeMs) })), planVoiceOn: rs.planSteps(steps, parts, 'en', true), planVoiceOff: rs.planSteps(steps, parts, 'en', false) });
  for (const [label, key] of Object.entries(exampleKeys)) if (c.key === key) examples[label] = { key, src, steps };
}
const sum = (m) => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, stat(v)]));
const quality = {
  generatedBy: 'artifacts/perf/captions-voice-2026-12-13/scripts/steps-quality.mjs', routes: acc.routes,
  stepsPerRoute: { before: stat(acc.before), after: stat(acc.after), beforeByScope: sum(acc.beforeBy), afterByScope: sum(acc.afterBy) },
  fidelity: { keptTurns: acc.keptTurns, leftRightChangesVsSource: acc.sideChanges, routesWhereKeptSidesNotSubsequence: acc.notSubsequence, mergedTurnsWhoseTypeDiffersFromRepresentative: acc.upgraded },
  alwaysKept: { sourceVertical: acc.verticalSrc, keptVertical: acc.verticalKept, droppedVertical: acc.verticalSrc - acc.verticalKept, sourceDestination: acc.destSrc, keptDestination: acc.destKept, droppedDestination: acc.destSrc - acc.destKept, routesWithoutFinalArrival: acc.arrivalMissing },
  alignment: { sourceInstructionsNotPlacedOnGeometry: acc.misaligned, routesAffected: acc.routesMisaligned, routesWithEmptyStepList: acc.emptyOutputs },
};
writeFileSync(new URL('steps-quality.json', out), JSON.stringify(quality, null, 1));
const tsum = (T) => ({ routes: T.routes, steps: T.totalSteps, spokenCues: T.spokenCues, shareOfStepsSpoken: Number((T.spokenCues / T.totalSteps).toFixed(4)),
  highPriority: { steps: T.must, spoken: T.mustSpoken, share: Number((T.mustSpoken / T.must).toFixed(4)), routesWithAllSpoken: T.routesAllMustSpoken, ofRoutes: T.routes },
  optional: { steps: T.optional, spoken: T.optionalSpoken }, byKind: Object.fromEntries(Object.entries(T.byKind).map(([k, v]) => [k, { steps: v.n, spoken: v.spoken, share: Number((v.spoken / v.n).toFixed(4)) }])),
  voiceOverlapsAfterRule: T.voiceCollisionsAfter, announceOrderViolations: T.monotoneViolations, durationVsBase: { median: pct(T.ratios, 0.5), p90: pct(T.ratios, 0.9), max: T.ratios.reduce((a, b) => Math.max(a, b), 0), routesSlowed: T.ratios.filter(r => r > 1.0000001).length, largestPartFactor: T.maxFactor },
  captionWindowMs: stat(T.windows), leadBeforeArrowMs: stat(T.leads), windowsUnder500ms: T.windows.filter(x => x < 500).length, windowsUnder900ms: T.windows.filter(x => x < 900).length });
writeFileSync(new URL('timing.json', out), JSON.stringify({ assumptions: { wordsPerSecond: 2.5, latencyMs: 300, leadMarginMs: rs.LEAD_MARGIN_MS, minDwellMs: rs.MIN_DWELL_MS, maxStretch: rs.MAX_STRETCH, note: 'speech lengths are estimates, not measured voice timings' }, en: { voiceOn: tsum(timing.en.on), voiceOffOrMuted: tsum(timing.en.off) }, ar: { voiceOn: tsum(timing.ar.on), voiceOffOrMuted: tsum(timing.ar.off) }, samples }, null, 1));
let md = '# Example routes: source instructions vs simplified steps\n\nSteps are what the panel, captions and voice show. Times are playback milliseconds when the arrow reaches the point.\n';
for (const [label, e] of Object.entries(examples)) {
  md += `\n## ${label}\n\n\`${e.key}\`: ${e.src.length} source instructions, ${e.steps.length} steps.\n\n| # | Kind | Arrow at (ms) | English | Arabic |\n|---:|---|---:|---|---|\n`;
  e.steps.forEach((s, i) => { md += `| ${i + 1} | ${s.kind}${s.side ? ' ' + s.side : ''} | ${Math.round(s.nodeMs)} | ${s.text.en} | ${s.text.ar} |\n`; });
}
writeFileSync(new URL('examples.md', out), md);
console.log(JSON.stringify(quality.stepsPerRoute.after)); console.log(JSON.stringify({ en: tsum(timing.en.on), enOff: tsum(timing.en.off) }, null, 1));
process.exit(0);
