// Windowed hot-spot analysis of a Chrome trace (CPU profile samples + main-thread events).
// Owns: reading trace-route.json and printing self time by function for a time window and a per-250 ms activity table.
// Does not own: the whole-run summary (artifacts/perf/baseline-2026-12-12/analyze-trace.mjs) or source attribution (minified names).
// Usage: node trace-hotspots.mjs <trace.json> [windowMs=1917] [windowStartMs=auto] [outJson]
import { readFileSync, writeFileSync } from 'node:fs';

const [, , tracePath, windowArg = '1917', startArg = 'auto', outJson] = process.argv;
const trace = JSON.parse(readFileSync(tracePath, 'utf8'));
const events = Array.isArray(trace) ? trace : trace.traceEvents;
const WINDOW_MS = Number(windowArg);

// Rebase to the first non-zero timestamp (metadata events carry ts 0).
let base = Infinity;
for (const e of events) if (typeof e.ts === 'number' && e.ts > 0 && e.ts < base) base = e.ts;
const ms = us => (us - base) / 1000;

const threadName = new Map();
for (const e of events) if (e.ph === 'M' && e.name === 'thread_name') threadName.set(`${e.pid}:${e.tid}`, e.args.name);
const mainKey = [...threadName].find(([, name]) => name === 'CrRendererMain')?.[0];
if (!mainKey) throw new Error('No CrRendererMain thread in trace');
const [mainPid, mainTid] = mainKey.split(':').map(Number);

// Per-250 ms buckets of main-thread activity.
const BUCKET = 250;
const buckets = new Map();
const bucketOf = t => Math.floor(t / BUCKET) * BUCKET;
const bump = (t, key, value = 1) => {
  const b = bucketOf(t);
  if (!buckets.has(b)) buckets.set(b, { frames: 0, rafCallbacks: 0, scriptMs: 0, styleLayoutMs: 0, paintMs: 0, gcMs: 0 });
  buckets.get(b)[key] += value;
};
for (const e of events) {
  if (e.pid !== mainPid || e.tid !== mainTid || typeof e.ts !== 'number' || e.ts <= 0 || e.ph !== 'X') continue;
  const t = ms(e.ts), dur = (e.dur ?? 0) / 1000;
  if (e.name === 'BeginMainFrame' || e.name === 'DrawFrame') bump(t, 'frames');
  if (e.name === 'AnimationFrame' || e.name === 'FireAnimationFrame') bump(t, 'rafCallbacks');
  if (e.name === 'FunctionCall' || e.name === 'EvaluateScript') bump(t, 'scriptMs', dur);
  if (e.name.startsWith('Document::UpdateStyleAndLayout') || e.name === 'LocalFrameView::performLayout' || e.name === 'Document::recalcStyle') bump(t, 'styleLayoutMs', dur);
  if (e.name === 'Paint' || e.name === 'PaintArtifactCompositor::Update' || e.name === 'Layerizer') bump(t, 'paintMs', dur);
  if (e.name.startsWith('V8.GC')) bump(t, 'gcMs', dur);
}

// Pick the window with the most rAF callbacks + frames (the playback loop runs one rAF per frame).
const starts = [...buckets.keys()].sort((a, b) => a - b);
let bestStart = 0, bestScore = -1;
if (startArg === 'auto') {
  const span = WINDOW_MS / BUCKET;
  for (const s of starts) {
    let score = 0;
    for (let k = 0; k < span; k++) { const b = buckets.get(s + k * BUCKET); if (b) score += b.rafCallbacks + b.frames; }
    if (score > bestScore) { bestScore = score; bestStart = s; }
  }
} else bestStart = Number(startArg);
const windowFrom = bestStart, windowTo = bestStart + WINDOW_MS;

// Profile samples: nodes + timeDeltas per chunk (only the renderer main thread).
const nodes = new Map();
const samples = [];
// CPU profile events live on a sibling thread of the same renderer process, so filter by process id.
for (const e of events) {
  if (e.pid !== mainPid) continue;
  if (e.name === 'Profile' && e.args?.data?.startTime != null && samples.startTime === undefined) samples.startTime = e.args.data.startTime;
  if (e.name !== 'ProfileChunk') continue;
  const profile = e.args?.data?.cpuProfile;
  if (profile?.nodes) for (const n of profile.nodes) nodes.set(n.id, n.callFrame);
  if (profile?.samples) {
    const deltas = e.args.data.timeDeltas ?? [];
    for (let i = 0; i < profile.samples.length; i++) samples.push({ id: profile.samples[i], dt: deltas[i] ?? 0 });
  }
}
// Absolute sample times: startTime plus accumulated deltas (microseconds), in the trace's time base.
let t = samples.startTime ?? base;
// startTime is absolute microseconds; convert to the rebased clock used by ms().
const selfAll = new Map(), selfWin = new Map(), fileWin = new Map();
let totalAll = 0, totalWin = 0;
const label = cf => `${cf.functionName || '(anonymous)'} @ ${(cf.url || '(native)').split('/').pop()}${cf.lineNumber >= 0 && cf.url ? ':' + (cf.lineNumber + 1) : ''}`;
for (const s of samples) {
  t += s.dt;
  const sampleMs = ms(t);
  const dur = s.dt / 1000;
  const cf = nodes.get(s.id);
  if (!cf) continue;
  const key = label(cf);
  selfAll.set(key, (selfAll.get(key) ?? 0) + dur); totalAll += dur;
  if (sampleMs >= windowFrom && sampleMs < windowTo) {
    selfWin.set(key, (selfWin.get(key) ?? 0) + dur); totalWin += dur;
    const file = (cf.url || '(native)').split('/').pop().replace(/\?.*$/, '');
    fileWin.set(file, (fileWin.get(file) ?? 0) + dur);
  }
}
const top = (map, total, n = 25) => [...map].sort((a, b) => b[1] - a[1]).slice(0, n)
  .map(([name, v]) => ({ name, selfMs: +v.toFixed(1), pct: +(100 * v / total).toFixed(1) }));

const result = {
  trace: tracePath, mainThread: mainKey, sampleCount: samples.length, sampledMsAll: +totalAll.toFixed(1),
  window: { fromMs: windowFrom, toMs: windowTo, lengthMs: WINDOW_MS, selection: startArg === 'auto' ? `auto: max rAF+frames, score ${bestScore}` : 'given', sampledMs: +totalWin.toFixed(1) },
  topSelfWindow: top(selfWin, totalWin || 1), topSelfWholeRun: top(selfAll, totalAll || 1),
  selfByFileWindow: top(fileWin, totalWin || 1, 12),
  activity250ms: starts.filter(s => s >= windowFrom - 1000 && s <= windowTo + 500).map(s => ({ fromMs: s, ...buckets.get(s) })),
};
console.log(JSON.stringify({ window: result.window }, null, 1));
console.log('Top self time in window (ms, %):');
for (const r of result.topSelfWindow.slice(0, 15)) console.log(`  ${r.selfMs}\t${r.pct}%\t${r.name}`);
if (outJson) writeFileSync(outJson, JSON.stringify(result, null, 1));
