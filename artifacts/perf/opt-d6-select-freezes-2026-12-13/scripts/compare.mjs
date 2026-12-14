// Builds compare.md and after.json from runs/<set>/baseline.json (medians, min-max). Run from the evidence folder: node scripts/compare.mjs
import fs from 'node:fs';
const load = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const flat = (o, p = '', a = {}) => { for (const [k, v] of Object.entries(o ?? {})) { const key = p ? p + '.' + k : k; if (typeof v === 'number') a[key] = v; else if (v && typeof v === 'object' && !Array.isArray(v) && k !== 'profile') flat(v, key, a); } return a; };
const med = xs => { const v = xs.filter(x => typeof x === 'number').sort((a, b) => a - b); if (!v.length) return null; const m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };
const cell = (runs, scen, key) => { const xs = runs.filter(r => r.scenario === scen).map(r => flat(r[scen])[key]).filter(x => typeof x === 'number'); return xs.length ? `${Math.round(med(xs) * 100) / 100} (${Math.min(...xs)}-${Math.max(...xs)})` : 'n/a'; };
const sets = { 'D3 (before)': load('runs/d3/baseline.json').runs, 'D5 (after)': load('runs/d5/baseline.json').runs };
const dwell = { 'D3 (before)': load('runs/d3-dwell/baseline.json').runs, 'D5 (after)': load('runs/d5-dwell/baseline.json').runs };
const rows = [
  ['S1 task ms/frame', 'S1', 'task_ms_per_frame'], ['S1 fps', 'S1', 'fps_avg'], ['S1 frames over 50 ms', 'S1', 'frames_over_50ms'],
  ['S2 switch to first frame', 'S2', 'floor_switch_to_first_frame_ms'], ['S2 frames over 50 ms', 'S2', 'frames_over_50ms'], ['S2 longest task', 'S2', 'longtask_max_ms'], ['S2 long-task sum', 'S2', 'longtask_sum_ms'], ['S2 task ms/frame', 'S2', 'task_ms_per_frame'], ['S2 choice to route visible', 'S2', 'choice_to_route_visible_ms'],
  ['S3 first switch to first frame', 'S34', 'first.floor_change_to_first_frame_ms'], ['S3 long-task sum +-1s', 'S34', 'first.longtask_sum_pm1s_ms'], ['S4 revisit first frame', 'S34', 'revisit.floor_change_to_first_frame_ms'],
  ['S5 same-floor tap to route visible, no selection beforehand (direct)', 'S1', 'tap_to_route_visible_ms'],
  ['S7 same-floor: Go here to route visible, room selected 1.5 s before (goal <=100)', 'S7', 'tap_to_route_visible_ms'], ['S7 longest task within 1.5 s after selecting a room (goal <=50)', 'S7', 'select_longtask_max_ms'], ['S7 long tasks after selecting (count)', 'S7', 'select_longtask_count'],
  ['S8 cross-floor: Go here to dialog', 'S8', 'go_to_dialog_ms'], ['S8 cross-floor: choice to route visible', 'S8', 'choice_to_route_visible_ms'], ['S8 cross-floor: Go here to route visible (dialog + choice) (goal <=150)', 'S8', 'tap_to_route_visible_ms'], ['S8 longest task within 1.5 s after selecting a room (goal <=50)', 'S8', 'select_longtask_max_ms'], ['S8 long tasks after selecting (count)', 'S8', 'select_longtask_count'],
];
const L = ['# D3 vs D5 (same harness, 3x CPU, real GTX 1660 Ti, 1920x1080, production builds, 5 runs per set run back to back, median (min-max))', '', '| Metric | D3 (before) | D5 (after) |', '|---|---|---|'];
for (const [name, s, k] of rows) L.push(`| ${name} | ${cell(sets['D3 (before)'], s, k)} | ${cell(sets['D5 (after)'], s, k)} |`);
L.push('', '## Visitor-like dwell variant (3 s after load, 2.5 s on the dialog)', '', '| Metric | D3 (before) | D5 (after) |', '|---|---|---|');
for (const [name, s, k] of rows.filter(r => ['S2', 'S34'].includes(r[1]))) L.push(`| ${name} | ${cell(dwell['D3 (before)'], s, k)} | ${cell(dwell['D5 (after)'], s, k)} |`);
fs.writeFileSync('compare.md', L.join('\n') + '\n');
const out = {}; for (const [n, runs] of Object.entries(sets)) out[n] = Object.fromEntries(rows.map(([name, s, k]) => [name, cell(runs, s, k)]));
fs.writeFileSync('after.json', JSON.stringify({ default: out, dwell: Object.fromEntries(Object.entries(dwell).map(([n, runs]) => [n, Object.fromEntries(rows.filter(r => ['S2', 'S34'].includes(r[1])).map(([name, s, k]) => [name, cell(runs, s, k)]))])) }, null, 1));
// Console errors are not recorded by the harness; they are checked separately (worker-smoke.mjs / console-check.mjs).
console.log(L.join('\n'));
