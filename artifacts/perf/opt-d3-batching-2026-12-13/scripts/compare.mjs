// Builds compare.md and after.json from runs/<set>/baseline.json (medians, min-max). node compare.mjs
import fs from 'node:fs';
const load = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const flat = (o, p = '', a = {}) => { for (const [k, v] of Object.entries(o ?? {})) { const key = p ? p + '.' + k : k; if (typeof v === 'number') a[key] = v; else if (v && typeof v === 'object' && !Array.isArray(v) && k !== 'profile') flat(v, key, a); } return a; };
const med = xs => { const v = xs.filter(x => typeof x === 'number').sort((a, b) => a - b); if (!v.length) return null; const m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };
const cell = (runs, scen, key) => { const xs = runs.filter(r => r.scenario === scen).map(r => flat(r[scen])[key]).filter(x => typeof x === 'number'); return xs.length ? `${Math.round(med(xs) * 100) / 100} (${Math.min(...xs)}-${Math.max(...xs)})` : 'n/a'; };
const sets = { 'D2 (before)': load('runs/before-d2/baseline.json').runs, 'D3 (after)': load('runs/after-d3/baseline.json').runs };
const dwell = { 'D2 (before)': load('runs/before-d2-dwell/baseline.json').runs, 'D3 (after)': load('runs/after-d3-dwell/baseline.json').runs };
const rows = [
  ['S1 task ms/frame (goal <=1.7)', 'S1', 'task_ms_per_frame'], ['S1 fps', 'S1', 'fps_avg'], ['S1 frames over 50 ms', 'S1', 'frames_over_50ms'],
  ['S2 switch to first frame (<=150)', 'S2', 'floor_switch_to_first_frame_ms'], ['S2 frames over 50 ms (<=2)', 'S2', 'frames_over_50ms'], ['S2 longest task (<=150)', 'S2', 'longtask_max_ms'], ['S2 long-task sum', 'S2', 'longtask_sum_ms'], ['S2 task ms/frame', 'S2', 'task_ms_per_frame'], ['S2 choice to route visible', 'S2', 'choice_to_route_visible_ms'],
  ['S3 first switch to first frame (<=390)', 'S34', 'first.floor_change_to_first_frame_ms'], ['S3 long-task sum +-1s', 'S34', 'first.longtask_sum_pm1s_ms'], ['S4 revisit first frame', 'S34', 'revisit.floor_change_to_first_frame_ms'],
  ['S5 same-floor tap to route visible (no speculation window)', 'S1', 'tap_to_route_visible_ms'],
  ['S7 same-floor: Go here tap to route visible, room selected 1.5 s before (<=100)', 'S7', 'tap_to_route_visible_ms'], ['S7 long task max after selecting a room (<=50)', 'S7', 'select_longtask_max_ms'],
  ['S8 cross-floor: Go here tap to dialog', 'S8', 'go_to_dialog_ms'], ['S8 cross-floor: choice to route visible', 'S8', 'choice_to_route_visible_ms'], ['S8 cross-floor: tap to route visible (dialog + choice)', 'S8', 'tap_to_route_visible_ms'], ['S8 long task max after selecting a room', 'S8', 'select_longtask_max_ms'],
];
const L = ['# D3+D4 compare (same harness, 3x CPU, real GTX 1660 Ti, 1920x1080, production builds, 5 runs per set run back to back, median (min-max))', '', '| Metric | D2 (before) | D3 (after) |', '|---|---|---|'];
for (const [name, s, k] of rows) L.push(`| ${name} | ${cell(sets['D2 (before)'], s, k)} | ${cell(sets['D3 (after)'], s, k)} |`);
L.push('', '## Visitor-like dwell variant (3 s after load, 2.5 s on the dialog)', '', '| Metric | D2 (before) | D3 (after) |', '|---|---|---|');
for (const [name, s, k] of rows.filter(r => ['S2', 'S34'].includes(r[1]))) L.push(`| ${name} | ${cell(dwell['D2 (before)'], s, k)} | ${cell(dwell['D3 (after)'], s, k)} |`);
fs.writeFileSync('compare.md', L.join('\n') + '\n');
const out = {}; for (const [n, runs] of Object.entries(sets)) out[n] = Object.fromEntries(rows.map(([name, s, k]) => [name, cell(runs, s, k)]));
fs.writeFileSync('after.json', JSON.stringify({ default: out, dwell: Object.fromEntries(Object.entries(dwell).map(([n, runs]) => [n, Object.fromEntries(rows.filter(r => ['S2', 'S34'].includes(r[1])).map(([name, s, k]) => [name, cell(runs, s, k)]))])) }, null, 1));
console.log(L.join('\n'));
