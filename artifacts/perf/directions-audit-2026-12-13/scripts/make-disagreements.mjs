// Ownership: audit-only. Builds ../disagreements.md from ../disagreements-raw.json and ../correctness.json.
import { readFileSync, writeFileSync } from 'node:fs';
const here = new URL('../', import.meta.url);
const raw = JSON.parse(readFileSync(new URL('disagreements-raw.json', here), 'utf8'));
const c = JSON.parse(readFileSync(new URL('correctness.json', here), 'utf8'));
const dest = raw.filter(x => x.kind === 'destination-side-mismatch');
const worst = [...dest].sort((a, b) => Math.abs(b.roomRelAngleDeg) - Math.abs(a.roomRelAngleDeg)).slice(0, 20);
const f = (p) => p ? `(${p[0]}, ${p[1]})` : '-';
const rows = worst.map((x, i) => `| ${i + 1} | ${x.from} | ${x.to} | ${x.node} | ${x.roomId} | ${x.roomRelAngleDeg} | ${x.roomSide} | ${x.instructed} | ${x.finalTurnDelta ?? '-'} | ${x.spikeAtFinalJunction ? 'yes' : 'no'} |`).join('\n');
const byRoom = {}; for (const x of dest) byRoom[x.roomId] = (byRoom[x.roomId] ?? 0) + 1;
const roomRows = Object.entries(byRoom).sort((a, b) => b[1] - a[1]).map(([r, n]) => `| ${r} | ${n} |`).join('\n');
const rev = c.reversalSites.top.slice(0, 10).map((s, i) => `| ${i + 1} | ${s.nodeIds[0]} | ${f(s.vertex)} | ${s.instructed} | ${s.routesAffected} | ${s.floors.join(', ')} |`).join('\n');
const md = `# Direction disagreements

Source: \`correctness.json\` and \`disagreements-raw.json\`, produced by \`scripts/correctness.mjs\` (all single-floor pairs on GF, 01, 02 and every cross-floor pair, accessible filter off, ${c.routesOk} routed cases of ${c.cases}).

## Turn direction (left, right, slight)

- Turns compared: ${c.total.turns}. Sign agreement: ${c.total.agree}. Sign or class disagreement: **${c.total.disagree}**.
- Turns within 14-16 or 44-46 degrees of a threshold (not judged): ${c.total.thresholdNear}.
- U-turn-like reversals (|delta| > 170 degrees, not judged as left or right): ${c.total.reversalTurns} occurrences at ${c.reversalSites.distinct} distinct sites. See the reversal table below.
- Instruction count mismatches against computed turns: ${c.total.countMismatchRoutes}.

## Destination side (room side vs instruction)

- Destination checks: ${c.total.destinations}. Agree: ${c.total.destAgree}. Ambiguous (room within 10 degrees of straight ahead, or behind): ${c.total.destAmbiguous}. Mismatch: **${c.total.destMismatch}**, of which ${c.total.destMismatchSpike} come from a spike at the final junction.
- Mismatches are concentrated in ${Object.keys(byRoom).length} destination rooms. In the nine rooms that have a candidate polygon, the door node lies outside that polygon, so the room centroid can sit on the opposite side of the corridor from the door that the route actually enters. The instruction follows the door node.

| Room | Mismatches |
|---|---:|
${roomRows}

## Worst 20 destination disagreements

Ranked by the absolute angle between the walking heading and the room centroid (larger = stronger conflict). Angle is in degrees; positive = room on the right, using the y-down convention in \`usefulness-timing\` and \`audit-lib.mjs\`.

| # | From | To | Node | Room | Room angle (deg) | Room side | Instruction | Final junction delta (deg) | Spike at junction |
|---|---|---|---|---|---:|---|---|---:|---|
${rows}

## Reversal sites (instruction says left or right for a near U-turn)

Top 10 of ${c.reversalSites.distinct} distinct sites, ${c.reversalSites.occurrences} route occurrences in total. Two rows at the same vertex mean the same spur is announced as a left in one travel direction and a right in the other.

| # | Node | Vertex | Instruction | Routes affected | Floors |
|---|---|---|---|---:|---|
${rev}
`;
writeFileSync(new URL('disagreements.md', here), md);
console.log('ok', worst.length, Object.keys(byRoom).length);
