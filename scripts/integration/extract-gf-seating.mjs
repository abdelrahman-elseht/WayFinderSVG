// Reproduces the GF seating evidence review from the canonical drawing. It never changes source or routing data.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const master = 'apps/web/public/maps/B03/GF/master.svg';
const svg = readFileSync(new URL(`../../${master}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const sha256 = createHash('sha256').update(svg).digest('hex');
if (sha256 !== '96108092be9fe309a5ee2a049fbcbb9709f9b040398d6d00a3cc88e0ecec34ae') {
  throw new Error('GF master changed. Review the drawing and its seating exclusions before regenerating.');
}

const paths = new Map(Array.from(svg.matchAll(/<path id="([^"]+)" data-layer="([^"]+)" d="([^"]+)"/g), ([, id, layer, d]) => {
  const sheet = id.slice(0, 4);
  const [dx, dy] = sheet === '0001' ? [0, 0] : [1033.29, -28.35];
  const coordinates = d.match(/-?\d+(?:\.\d+)?/g).map(Number);
  const xs = coordinates.filter((_, i) => i % 2 === 0).map(x => x + dx);
  const ys = coordinates.filter((_, i) => i % 2 === 1).map(y => y + dy);
  // Control-point bounds are sufficient for checking seam visibility and reviewing exclusions.
  return [id, { layer, d, bounds: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] }];
}));

const range = (sheet, first, last = first) => Array.from(
  { length: last - first + 1 }, (_, i) => `${sheet}-path-${String(first + i).padStart(5, '0')}`,
);
const reviewed = [];
const reject = (reason, ...groups) => reviewed.push(...groups.map(sourcePathIds => ({ reason, sourcePathIds })));
const west = (first, last) => range('0001', first, last);
const east = (first, last) => range('0002', first, last);

// Complete inventory of visible A-FURN-FIXD clusters, matched against the two original sheets.
reject('lift-cabin', west(9671, 9704), west(9705, 9738), west(9739, 9772), east(10431, 10462), east(10463, 10494));
reject('toilet-area-fixture-or-marking', west(11223, 11279), west(11280, 11336), west(11337), west(11338), west(11339, 11340), west(11341, 11342));
reject('exterior-structure-edge', west(11343), west(11344));
reject('wall-or-opening-detail', west(10830, 10832), west(11027), [west(11474)[0], west(11476)[0]], [west(11475)[0], west(11477)[0]], west(12014), west(12024), west(12025, 12026), west(12028), west(12067), west(12068), east(11949));

const visibleFurniture = [...paths].filter(([id, { layer, bounds }]) => layer.endsWith('$A-FURN-FIXD')
  && (id.startsWith('0001') ? bounds[0] < 2300 : bounds[2] > 2300));
const covered = new Set(reviewed.flatMap(group => group.sourcePathIds));
if (covered.size !== visibleFurniture.length || visibleFurniture.some(([id]) => !covered.has(id))) {
  throw new Error('Reviewed exclusions must cover every visible fixed-furniture path.');
}

// Repeated paired arcs at the north and south entrances and the auditorium wall.
reject('door-swing', east(7831, 7832), east(7766, 7767), east(7814, 7815), east(7887, 7888), east(7870, 7871),
  east(8120).concat(east(8124)), east(8103).concat(east(8107)), east(7914, 7915));
for (const { reason, sourcePathIds } of reviewed) {
  for (const id of sourcePathIds) {
    const path = paths.get(id);
    if (!path || (reason === 'door-swing' && (!/(?:^A-DOOR$|^A-GLAZING-DOOR-7000$)/.test(path.layer) || !path.d.includes('C')))) {
      throw new Error(`Unexpected source path ${id} for ${reason}`);
    }
  }
}

const data = {
  schemaVersion: 1,
  floorId: 'GF',
  source: { master, sha256 },
  items: [],
  rejected: reviewed,
};
const output = new URL('../../data/buildings/B03/GF.seating.json', import.meta.url);
// Manual decoration is independent of the source audit and must survive regeneration.
let existing;
try {
  existing = JSON.parse(readFileSync(output, 'utf8'));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
if (process.argv.includes('--check')) {
  const { placements, blockedGroups, ...audit } = existing ?? {};
  if (JSON.stringify(audit) !== JSON.stringify(data)) throw new Error('GF seating review is out of date.');
} else {
  writeFileSync(output, `${JSON.stringify({ ...data, placements: existing?.placements ?? [], blockedGroups: existing?.blockedGroups ?? [] }, null, 2)}\n`);
}
console.log(`GF seating: ${data.items.length} supported, ${reviewed.length} exclusions (${visibleFurniture.length} visible fixed-furniture paths).`);
