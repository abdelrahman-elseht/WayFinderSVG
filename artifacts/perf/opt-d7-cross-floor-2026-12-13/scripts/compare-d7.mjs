// Builds compare.md: before (base) vs after (d7), cold (fresh profile) and warm (persistent profile, run 1 dropped). Run from the evidence folder:
// node scripts/compare-d7.mjs base d7 [extraLabel=name:dirPrefix ...]
import fs from 'node:fs';
const [A, B] = process.argv.slice(2, 4);
const load = f => fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')).runs : [];
const flat = (o, p = '', a = {}) => { for (const [k, v] of Object.entries(o ?? {})) { const key = p ? p + '.' + k : k; if (typeof v === 'number') a[key] = v; else if (v && typeof v === 'object' && !Array.isArray(v) && k !== 'profile') flat(v, key, a); } return a; };
const med = xs => { const v = xs.slice().sort((a, b) => a - b); if (!v.length) return null; const m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };
const cell = (runs, scen, key) => { const xs = runs.filter(r => r.scenario === scen && !r.error).map(r => flat(r[scen])[key]).filter(x => typeof x === 'number'); return xs.length ? `${Math.round(med(xs) * 100) / 100} (${Math.min(...xs)}-${Math.max(...xs)}) n=${xs.length}` : 'n/a'; };
const rows = [
  ['S1 task ms/frame', 'S1', 'task_ms_per_frame'], ['S1 frames over 50 ms', 'S1', 'frames_over_50ms'],
  ['S2 switch to first frame', 'S2', 'floor_switch_to_first_frame_ms'], ['S2 frames over 50 ms', 'S2', 'frames_over_50ms'], ['S2 task ms/frame', 'S2', 'task_ms_per_frame'], ['S2 choice to route visible', 'S2', 'choice_to_route_visible_ms'],
  ['S3 first switch to first frame', 'S34', 'first.floor_change_to_first_frame_ms'], ['S4 revisit first frame', 'S34', 'revisit.floor_change_to_first_frame_ms'],
  ['S7 Go here to route visible (same floor)', 'S7', 'tap_to_route_visible_ms'], ['S7 longest task within 1.5 s after selecting', 'S7', 'select_longtask_max_ms'],
  ['S8 longest task within 1.5 s after selecting (goal <=50)', 'S8', 'select_longtask_max_ms'], ['S8 Go here to dialog (goal <=100)', 'S8', 'go_to_dialog_ms'],
  ['S8 choice to route visible, dwell (goal <=100)', 'S8', 'choice_to_route_visible_ms'], ['S8 Go here to route visible', 'S8', 'tap_to_route_visible_ms'],
  ['S8 longest long task while dialog open (goal 0)', 'S8', 'dialog_longtask_max_ms'],
];
const L = [`# ${A} (before) vs ${B} (after): 3x CPU, real GTX 1660 Ti, 1080p, production builds, no-scroll harness. median (min-max) n`, ''];
const sets = [['cold', 'cold', 0], ['warm', 'warm', 1]];
for (const [title, dir, drop] of sets) {
  const get = lbl => { const r = load(`runs/${lbl}-${dir}/baseline.json`); return drop ? r.filter(x => x.run > 1) : r; };
  const a = get(A), b = get(B);
  L.push(`## ${title}${drop ? ' (persistent profile, run 1 dropped)' : ' (fresh profile per run)'}`, '', `| Metric | ${A} | ${B} |`, '|---|---|---|');
  for (const [n, s, k] of rows) L.push(`| ${n} | ${cell(a, s, k)} | ${cell(b, s, k)} |`);
  L.push('');
  const d0 = lbl => { const r = load(`runs/${lbl}-${dir}-s8-d0/baseline.json`); return drop ? r.filter(x => x.run > 1) : r; };
  L.push(`S8 with no dwell on the dialog (choice tapped at once):`, '', `| Metric | ${A} | ${B} |`, '|---|---|---|');
  for (const [n, s, k] of rows.filter(r => r[1] === 'S8' && /choice|dialog open/.test(r[0]))) L.push(`| ${n} | ${cell(d0(A), s, k)} | ${cell(d0(B), s, k)} |`);
  L.push('');
}
const s34 = lbl => load(`runs/${lbl}-cold-s34/baseline.json`);
L.push('## S3/S4, 10 runs, cold', '', `| Metric | ${A} | ${B} |`, '|---|---|---|');
for (const [n, s, k] of rows.filter(r => r[1] === 'S34')) L.push(`| ${n} | ${cell(s34(A), s, k)} | ${cell(s34(B), s, k)} |`);
fs.writeFileSync('compare.md', L.join('\n') + '\n'); console.log(L.join('\n'));
