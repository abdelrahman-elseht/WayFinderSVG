import fs from 'node:fs';
const E = 'artifacts/perf/door-notches-2026-12-13';
const lines = ['# Pipeline diff', '', 'Method: `scripts/semantic-map/apply_door_openings.py` rewrote data/buildings/B03/{GF,01,02}.json in place (round trip proven byte-identical without the field). Compared with the pre-change copies in `before/` (taken from the clean working tree).', ''];
const counts = {};
for (const f of ['GF', '01', '02']) {
  const before = JSON.parse(fs.readFileSync(`${E}/before/${f}.json`, 'utf8'));
  const afterRaw = fs.readFileSync(`data/buildings/B03/${f}.json`, 'utf8');
  const after = JSON.parse(afterRaw);
  const withOpening = after.rooms.filter(r => r.doorOpening);
  for (const r of after.rooms) delete r.doorOpening;
  const same = JSON.stringify(before) === JSON.stringify(after);
  const graphSame = fs.readFileSync(`${E}/before/${f}.graph.json`).equals(fs.readFileSync(`data/buildings/B03/${f}.graph.json`));
  const reviewSame = fs.readFileSync(`${E}/before/${f}.review.json`).equals(fs.readFileSync(`data/buildings/B03/${f}.review.json`));
  counts[f] = withOpening.length;
  lines.push(`- ${f}: rooms with doorOpening ${withOpening.length}; everything else identical to before: ${same}; ${f}.graph.json byte-identical: ${graphSame}; ${f}.review.json byte-identical: ${reviewSame}`);
}
lines.push('', 'Note: a full `npm run pipeline` / `npm run semantic` was started for GF and rewrote committed data (graph +64k lines, content/B03/GF.json lost authored signLanguageVideo entries): the generators are stale relative to committed authoring data. That output was discarded (restored from the pre-run copies / git blob) and the floor 01 and 02 runs were stopped before writing. generate.py and floor_01.py still call attach_door_openings so a future regeneration emits the field.');
fs.writeFileSync(`${E}/pipeline-diff.md`, lines.join('\n') + '\n');
console.log(lines.join('\n'));
