// Audit probe: where do reversal (|delta|>170) turns occur, and what does the instruction say at them?
import { setup, buildCases, computedTurns, routeRuns } from './audit-lib.mjs';
const env = await setup();
const cases = buildCases(env, { accessibleOnly: [false], crossStride: 4 }).filter(c => c.kind === 'single');
const samples = []; const counts = { total: 0, atDestination: 0, midRoute: 0, atStart: 0, instrTypes: {}, boundary: 0, internalBend: 0 };
for (const c of cases) {
  const route = env.findRoute(c.graph, c.start, c.end, { accessibleOnly: false, unsafeGeometry: c.unsafeGeometry });
  if (route.status !== 'ok') continue;
  const comp = computedTurns(routeRuns(c.graph, route));
  const turnInstr = route.instructions.filter(i => ['left','right','slight-left','slight-right','destination-left','destination-right'].includes(i.type));
  comp.forEach((x, k) => {
    if (Math.abs(x.delta) <= 170) return;
    counts.total++;
    const isDest = k === comp.length - 1 && turnInstr.at(-1)?.type.startsWith('destination');
    if (isDest) counts.atDestination++; else counts.midRoute++;
    if (x.boundary) counts.boundary++; else counts.internalBend++;
    const ins = turnInstr[k]?.type ?? 'none'; counts.instrTypes[ins] = (counts.instrTypes[ins] ?? 0) + 1;
    if (samples.length < 12) samples.push({ key: c.key, delta: Number(x.delta.toFixed(2)), inc: x.incoming, out: x.outgoing, vertex: x.vertex, boundary: x.boundary, instr: ins, dest: isDest });
  });
}
console.log(JSON.stringify(counts, null, 1)); console.log(JSON.stringify(samples, null, 1));
process.exit(0);
