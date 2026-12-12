// Summarises a Chrome trace (trace-route.json) produced by measure.mjs --plan trace.
// Writes trace-summary.json and trace-summary.md next to the trace.
// Usage: node artifacts/perf/baseline-2026-12-12/analyze-trace.mjs [path/to/trace-route.json]
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const dir = 'F:/projects/WaySvgOpt/artifacts/perf/baseline-2026-12-12';
const tracePath = process.argv[2] ?? path.join(dir, 'trace-route.json');
const trace = JSON.parse(readFileSync(tracePath, 'utf8'));
const events = Array.isArray(trace) ? trace : trace.traceEvents;

// Thread and process names.
const threadName = new Map(); const processName = new Map();
for (const e of events) {
  if (e.ph !== 'M') continue;
  if (e.name === 'thread_name') threadName.set(`${e.pid}:${e.tid}`, e.args.name);
  if (e.name === 'process_name') processName.set(e.pid, e.args.name);
}
const procOf = pid => processName.get(pid) ?? `pid${pid}`;

// Convert B/E pairs to X events per thread.
const byThread = new Map();
for (const e of events) {
  if (!['X', 'B', 'E'].includes(e.ph) || e.ts == null) continue;
  const key = `${e.pid}:${e.tid}`;
  if (!byThread.has(key)) byThread.set(key, []);
  byThread.get(key).push(e);
}
function toIntervals(list) {
  const out = []; const open = [];
  list.sort((a, b) => a.ts - b.ts);
  for (const e of list) {
    if (e.ph === 'X') out.push({ name: e.name, cat: e.cat, ts: e.ts, dur: e.dur ?? 0 });
    else if (e.ph === 'B') open.push({ name: e.name, cat: e.cat, ts: e.ts });
    else if (e.ph === 'E' && open.length) { const b = open.pop(); out.push({ name: b.name, cat: b.cat, ts: b.ts, dur: e.ts - b.ts }); }
  }
  return out;
}
// Self time: duration minus the duration of direct children (stack based).
function selfTimes(intervals) {
  const items = intervals.map(i => ({ ...i, childDur: 0 })).sort((a, b) => a.ts - b.ts || b.dur - a.dur);
  const stack = [];
  for (const it of items) {
    while (stack.length && stack.at(-1).ts + stack.at(-1).dur <= it.ts) stack.pop();
    if (stack.length) stack.at(-1).childDur += it.dur;
    stack.push(it);
  }
  return items.map(it => ({ name: it.name, cat: it.cat, self: Math.max(0, it.dur - it.childDur), dur: it.dur }));
}

// Pick the renderer main thread (busiest CrRendererMain).
let mainKey = null; let mainCount = -1;
for (const [key, list] of byThread) {
  if (threadName.get(key) !== 'CrRendererMain') continue;
  if (list.length > mainCount) { mainCount = list.length; mainKey = key; }
}
const mainPid = Number(mainKey.split(':')[0]);

const bucketOf = name => {
  if (/^(FunctionCall|EvaluateScript|V8\.Execute|v8\.|V8\.|RunMicrotasks|EventDispatch|TimerFire|FireAnimationFrame|RunTask|ParseScriptOnBackground|v8\.compile|V8\.ParseOnBackground|Compile|ScriptCompiler)/.test(name)) return 'scripting';
  if (/^(UpdateLayoutTree|Layout|RecalculateStyles|InvalidateLayout|ScheduleStyleRecalculation|UpdateStyle|HitTest|ScrollLayer|PrePaint)/.test(name)) return 'style/layout';
  if (/^(Paint|PaintImage|PaintSetup|Decode|ImageDecodeTask|DecodeImage|Layerize|UpdateLayer|CompositeLayers|Commit|PaintArtifactCompositor)/.test(name)) return 'paint/composite';
  if (/^(ParseHTML|ParseAuthorStyleSheet|ResourceReceivedData|ResourceFinish|ResourceSendRequest)/.test(name)) return 'loading/parse';
  return 'other';
};

const main = selfTimes(toIntervals(byThread.get(mainKey)));
const sumBy = (list, f) => { const m = new Map(); for (const x of list) m.set(f(x), (m.get(f(x)) ?? 0) + x.self); return m; };
const byName = sumBy(main, x => x.name);
const totalSelf = [...byName.values()].reduce((s, v) => s + v, 0);
const topNames = [...byName.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15).map(([name, us]) => ({ name, self_ms: round(us / 1000), pct_of_main_thread_self: round(100 * us / totalSelf) , bucket: bucketOf(name) }));
const buckets = [...sumBy(main, x => bucketOf(x.name)).entries()].sort((a, b) => b[1] - a[1]).map(([b, us]) => ({ bucket: b, self_ms: round(us / 1000), pct: round(100 * us / totalSelf) }));
// Trace span covering the main thread.
const mainTs = main.map(x => x.ts ?? 0);

// Other threads in renderer and GPU processes: busy time per thread name.
const threads = [];
for (const [key, list] of byThread) {
  const [pid, tid] = key.split(':').map(Number);
  if (key === mainKey) continue;
  const self = selfTimes(toIntervals(list));
  const busy = self.reduce((s, x) => s + x.self, 0);
  if (busy <= 0) continue;
  const top = [...sumBy(self, x => x.name).entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n, us]) => `${n} ${round(us / 1000)}ms`);
  threads.push({ process: procOf(pid), thread: threadName.get(key) ?? `tid${tid}`, busy_ms: round(busy / 1000), top_events: top });
}
threads.sort((a, b) => b.busy_ms - a.busy_ms);
const gpuTotals = threads.filter(t => /GPU|Gpu|Raster|Compositor|viz/i.test(`${t.process} ${t.thread}`));

// JavaScript functions from sampled CPU profile on the main thread.
const nodes = new Map(); const sampleWeights = new Map();
// JS samples are recorded on the renderer process's profiled thread, which can differ from the CrRendererMain tid, so all chunks in the renderer pid are used.
// Node ids are only unique per thread, so keys are thread:nodeId.
const profileEvents = events.filter(e => e.pid === mainPid && (e.name === 'ProfileChunk' || e.name === 'Profile'));
for (const e of profileEvents) {
  const cp = e.args?.data?.cpuProfile;
  if (!cp) continue;
  for (const n of cp.nodes ?? []) nodes.set(`${e.tid}:${n.id}`, n.callFrame);
  const deltas = e.args.data.timeDeltas ?? [];
  const samples = cp.samples ?? [];
  for (let i = 0; i < samples.length; i++) {
    const w = deltas[i + 1] ?? 0; // duration attributed to a sample runs until the next sample
    const key = `${e.tid}:${samples[i]}`;
    sampleWeights.set(key, (sampleWeights.get(key) ?? 0) + w);
  }
}
const fnTotals = new Map();
let profTotal = 0;
for (const [id, us] of sampleWeights) {
  const cf = nodes.get(id) ?? {};
  const name = cf.functionName || '(anonymous)';
  const where = `${(cf.url || '').split('/').slice(-2).join('/') || '(native)'}:${(cf.lineNumber ?? -1) + 1}`;
  const key = `${name} @ ${where}`;
  fnTotals.set(key, (fnTotals.get(key) ?? 0) + us);
  profTotal += us;
}
const topFns = [...fnTotals.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15).map(([k, us]) => ({ function: k, self_ms: round(us / 1000), pct_of_profile: round(100 * us / profTotal) }));

// Per-file roll-up of JS self time.
const fileTotals = new Map();
for (const [id, us] of sampleWeights) {
  const url = (nodes.get(id)?.url || '(native or inline)');
  const short = url.split('/').slice(-2).join('/');
  fileTotals.set(short, (fileTotals.get(short) ?? 0) + us);
}
const topFiles = [...fileTotals.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([f, us]) => ({ file: f, self_ms: round(us / 1000), pct_of_profile: round(100 * us / profTotal) }));

function round(v, d = 1) { return Math.round(v * 10 ** d) / 10 ** d; }

const summary = {
  trace_file: tracePath, main_thread: { process: procOf(mainPid), thread: 'CrRendererMain', events: mainCount },
  main_thread_self_total_ms: round(totalSelf / 1000),
  buckets, top15_main_thread_by_self: topNames,
  other_threads_busy: threads.slice(0, 15), gpu_and_raster_threads: gpuTotals,
  js_profile_total_ms: round(profTotal / 1000), top15_js_functions_self: topFns, top10_js_files_self: topFiles,
};
writeFileSync(path.join(dir, 'trace-summary.json'), JSON.stringify(summary, null, 2));

const L = [];
L.push('## Trace summary (scenario 3, search to route playback, 6x CPU, traced run)', '');
L.push(`- Traced run is not in the medians. Tracing adds overhead, so absolute times are inflated.`);
L.push(`- Main thread: ${summary.main_thread.process} / CrRendererMain. Total self time ${summary.main_thread_self_total_ms} ms.`, '');
L.push('### Main-thread buckets (self time)', '', '| Bucket | self ms | % |', '|---|---:|---:|');
buckets.forEach(b => L.push(`| ${b.bucket} | ${b.self_ms} | ${b.pct} |`));
L.push('', '### Top 15 activities on main thread (bottom-up, self time)', '', '| # | Activity | bucket | self ms | % |', '|---|---|---|---:|---:|');
topNames.forEach((t, i) => L.push(`| ${i + 1} | ${t.name} | ${t.bucket} | ${t.self_ms} | ${t.pct_of_main_thread_self} |`));
L.push('', `### Top 15 JavaScript functions by self time (sampled CPU profile, ${summary.js_profile_total_ms} ms sampled)`, '', '| # | Function @ file:line | self ms | % |', '|---|---|---:|---:|');
topFns.forEach((f, i) => L.push(`| ${i + 1} | ${f.function} | ${f.self_ms} | ${f.pct_of_profile} |`));
L.push('', '### Top 10 JS files by self time', '', '| # | File | self ms | % |', '|---|---|---:|---:|');
topFiles.forEach((f, i) => L.push(`| ${i + 1} | ${f.file} | ${f.self_ms} | ${f.pct_of_profile} |`));
L.push('', '### Other threads (GPU, raster, compositor, workers) busy time', '', '| Process | Thread | busy ms | top events |', '|---|---|---:|---|');
threads.slice(0, 15).forEach(t => L.push(`| ${t.process} | ${t.thread} | ${t.busy_ms} | ${t.top_events.join('; ')} |`));
L.push('');
writeFileSync(path.join(dir, 'trace-summary.md'), L.join('\n') + '\n');
console.log('main self ms', summary.main_thread_self_total_ms, 'js profile ms', summary.js_profile_total_ms, 'threads', threads.length);
