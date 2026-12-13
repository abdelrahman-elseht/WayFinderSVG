// Ownership: audit-only. Renders the five example routes (en and ar) from ../examples.json into ../examples-section.md.
import { readFileSync, writeFileSync } from 'node:fs';
const here = new URL('../', import.meta.url);
const e = JSON.parse(readFileSync(new URL('examples.json', here), 'utf8'));
const labels = {
  'GF-median-instructions': 'Example 1: GF, median instruction count (10)',
  'GF-max-instructions': 'Example 2: GF, most instructions (20)',
  '01-reversal-spur': 'Example 3: floor 01, U-turn at a spur (21)',
  '02-median-instructions': 'Example 4: floor 02, median (9)',
  'cross-GF-01-median-instructions': 'Example 5: GF to 01, cross-floor, median (25)',
};
const out = [];
for (const [key, title] of Object.entries(labels)) {
  const r = e[key];
  out.push(`### ${title}`, '', `Route \`${r.key}\`. ${r.nInstr} instructions, ${r.routeDistanceMapUnits} map units (distance unit: ${r.distanceUnit}; metres not shown).`, '',
    '| # | Type | Leg after (map units) | English | Arabic |', '|---:|---|---:|---|---|');
  r.instructions.forEach((i, n) => out.push(`| ${n + 1} | ${i.type} | ${i.legMapUnits ?? '-'} | ${i.en} | ${i.ar} |`));
  out.push('');
}
writeFileSync(new URL('examples-section.md', here), out.join('\n'));
console.log('ok', out.length);
