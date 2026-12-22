// Owns: DEMO numbers for the Reports tab, so it can be seen before real visitors exist. Run by hand only: `npm run demo:analytics`.
// Writes into .data/analytics-demo (or the folder given as the first argument), never into the real counts, and marks every file `demo: true`
// so the CMS and the CSV say DEMO. To view: start the app with WAYFINDING_ANALYTICS_STORE set to that folder.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const target = path.resolve(process.argv[2] ?? path.join(root, '.data', 'analytics-demo'));
const real = [path.join(root, '.data', 'analytics')];
if (real.includes(target)) {
  console.error(`Refused: ${target} holds real counts. DEMO numbers go in a folder of their own.`);
  process.exit(1);
}

// The same numbers on every run for the same day.
let seed = 7;
const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const rooms = ['GF', '01', '02'].flatMap(floor => JSON.parse(readFileSync(path.join(root, 'data', 'buildings', 'B03', `${floor}.json`), 'utf8')).rooms)
  // Places a visitor would really ask for.
  .filter(room => room.public && /lab\b|studio|training|auditorium|cafeteria|library|clinic|prayer|lounge|reception|exhibition|incubator|salon/i.test(room.name.en));
const popular = rooms.map(room => ({ id: room.id, rank: random() })).sort((a, b) => a.rank - b.rank).slice(0, 25).map(room => room.id);
/** Earlier in the list, much more often. */
const pick = () => popular[Math.floor(popular.length * random() ** 2.2)];

const months = new Map();
const add = (at, type, item, source) => {
  const iso = at.toISOString(); const month = iso.slice(0, 7); const hour = iso.slice(0, 13); const key = `${type}|${item}|${source}`;
  const file = months.get(month) ?? months.set(month, { schemaVersion: 1, demo: true, dropped: 0, hours: {} }).get(month);
  const counts = file.hours[hour] ??= {};
  counts[key] = (counts[key] ?? 0) + 1;
};
const now = new Date();
for (let back = 90 * 24; back >= 0; back--) {
  const at = new Date(now.getTime() - back * 3_600_000);
  // Cairo is UTC+2 or +3: close enough for a made-up day shape.
  const hour = (at.getUTCHours() + 2) % 24; const day = at.getUTCDay();
  if (hour < 8 || hour > 19) continue;
  const busy = (day === 5 ? .15 : day === 6 ? .5 : 1) * (1 + 2.2 * Math.exp(-((hour - 12) ** 2) / 4) + 1.2 * Math.exp(-((hour - 16) ** 2) / 3));
  for (let visit = Math.round(busy * (1 + random() * 4)); visit > 0; visit--) {
    const source = random() < .7 ? 'screen' : 'phone';
    add(at, 'session', '', source);
    if (random() < .45) add(at, 'place-from-search', pick(), source);
    if (random() < .6) add(at, 'route-start', pick(), source);
  }
}

mkdirSync(target, { recursive: true });
// Every file is looked at first, so a refusal writes nothing.
for (const month of months.keys()) {
  const file = path.join(target, `${month}.json`);
  try {
    if (!JSON.parse(readFileSync(file, 'utf8')).demo) { console.error(`Refused: ${file} holds real counts.`); process.exit(1); }
  } catch (error) { if (error.code !== 'ENOENT') throw error; }
}
for (const [month, data] of months) writeFileSync(path.join(target, `${month}.json`), JSON.stringify(data));
console.log(`DEMO counts written to ${target} (${[...months.keys()].join(', ')}). Start the app with WAYFINDING_ANALYTICS_STORE=${target}`);
