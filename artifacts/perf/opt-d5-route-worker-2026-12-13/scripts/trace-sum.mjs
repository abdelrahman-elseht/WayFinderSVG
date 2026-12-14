// Summarise a Chrome trace: renderer main thread RunTask over MIN ms and its heaviest descendant events. node trace-sum.mjs trace.json [MIN]
import fs from 'node:fs';
const t = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')); const MIN = Number(process.argv[3] ?? 40) * 1000;
const events = (t.traceEvents ?? t).filter(e => e.ph === 'X' && e.dur !== undefined);
const click = (t.traceEvents ?? t).find(e => e.name === 'EventDispatch' && e.args?.data?.type === 'click');
const main = events.filter(e => e.name === 'RunTask');
// main thread = the tid with the EventDispatch click
const tid = click?.tid; const pid = click?.pid;
const tasks = main.filter(e => e.tid === tid && e.pid === pid && e.dur >= MIN).sort((a, b) => a.ts - b.ts);
const t0 = click?.ts ?? tasks[0]?.ts;
for (const task of tasks) {
  const kids = events.filter(e => e.tid === tid && e.pid === pid && e.ts >= task.ts && e.ts + e.dur <= task.ts + task.dur && e !== task);
  const by = new Map();
  for (const k of kids) { const key = k.name + (k.args?.data?.functionName ? ':' + k.args.data.functionName : ''); by.set(key, (by.get(key) ?? 0) + k.dur); }
  console.log(`\n== task +${((task.ts - t0) / 1000).toFixed(0)} ms dur ${(task.dur / 1000).toFixed(0)} ms`);
  // self-ish: only report names, with total dur (nested events overlap)
  [...by].sort((a, b) => b[1] - a[1]).slice(0, 14).forEach(([k, v]) => console.log((v / 1000).toFixed(0).padStart(6), k));
}
