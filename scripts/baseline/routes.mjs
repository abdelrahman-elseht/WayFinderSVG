// Baseline of the routes a visitor gets today (U001): for every ordered pair of public places, per way of changing floor, whether a route
// exists, its length, bends and wall contacts. It runs the app's own loading, routing and line-drawing code, so it needs no copy of any rule.
// Usage: node scripts/baseline/routes.mjs <output folder>   (BASELINE_WORKERS sets the number of processes, default: one per processor)
// Writes places.csv, routes.csv and summary.json. The same code and data give byte-identical files.
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { ROOT } from './ts-hooks.mjs';

const out = process.argv[2];
if (!out) { console.error('Usage: node scripts/baseline/routes.mjs <output folder>'); process.exit(1); }
const outDir = path.resolve(out);
mkdirSync(outDir, { recursive: true });
// The app reads .data/ from the folder it is started in, and settings can point elsewhere: measure the repository's own state.
process.chdir(ROOT);
for (const name of Object.keys(process.env)) if (name.startsWith('WAYFINDING_')) delete process.env[name];

const app = file => import(path.join(ROOT, 'apps/web/lib', file));
const { publishedFloorBundles } = await app('published-floors.ts');
const { publicNavigationBundle } = await app('public-navigation-bundle.ts');
const { isListedDestination } = await app('listing-visibility.ts');
const { journeyOf } = await app('journey.ts');
const { routeOfWay } = await app('route-prep.ts');
const { routeSmootherFor } = await app('route-smoother-cache.ts');
const { routePlaybackPlan } = await import(path.join(ROOT, 'apps/web/components/routePlayback.ts'));
const { routeProtectedPoints } = await import(path.join(ROOT, 'packages/routing/src/visual-route.ts'));

/** A corner counts as a bend from this many degrees, after wiggles smaller than BEND_TOLERANCE drawing units are removed. */
const BEND_DEGREES = 20, BEND_TOLERANCE = 5;

const length = points => points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - points[i][0], p[1] - points[i][1]), 0);

function simplify(points, tolerance) {
  if (points.length < 3) return points;
  const [a, b] = [points[0], points.at(-1)];
  const dx = b[0] - a[0], dy = b[1] - a[1], span = dx * dx + dy * dy;
  let worst = 0, at = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const t = span ? Math.max(0, Math.min(1, ((points[i][0] - a[0]) * dx + (points[i][1] - a[1]) * dy) / span)) : 0;
    const off = Math.hypot(points[i][0] - a[0] - t * dx, points[i][1] - a[1] - t * dy);
    if (off > worst) { worst = off; at = i; }
  }
  if (worst <= tolerance) return [a, b];
  return [...simplify(points.slice(0, at + 1), tolerance).slice(0, -1), ...simplify(points.slice(at), tolerance)];
}
function bends(points) {
  const line = simplify(points, BEND_TOLERANCE);
  let count = 0;
  for (let i = 1; i < line.length - 1; i++) {
    const ax = line[i][0] - line[i - 1][0], ay = line[i][1] - line[i - 1][1], bx = line[i + 1][0] - line[i][0], by = line[i + 1][1] - line[i][1];
    if (Math.abs(Math.atan2(ax * by - ay * bx, ax * bx + ay * by)) * 180 / Math.PI >= BEND_DEGREES) count++;
  }
  return count;
}

/** True when segments ab and cd cross or touch. */
function meets(a, b, c, d) {
  const e = 1e-7;
  const side = (p, q, r) => { const v = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); const n = Math.hypot(q[0] - p[0], q[1] - p[1]); return Math.abs(v) <= e * n ? 0 : Math.sign(v); };
  const inBox = (p, q, r) => r[0] >= Math.min(p[0], q[0]) - e && r[0] <= Math.max(p[0], q[0]) + e && r[1] >= Math.min(p[1], q[1]) - e && r[1] <= Math.max(p[1], q[1]) + e;
  const s1 = side(a, b, c), s2 = side(a, b, d), s3 = side(c, d, a), s4 = side(c, d, b);
  if (s1 * s2 < 0 && s3 * s4 < 0) return true;
  return (!s1 && inBox(a, b, c)) || (!s2 && inBox(a, b, d)) || (!s3 && inBox(c, d, a)) || (!s4 && inBox(c, d, b));
}
const wallBoxes = new WeakMap();
/** How many wall segments of the floor the drawn line crosses or touches. */
function wallContacts(walls, points) {
  let boxes = wallBoxes.get(walls);
  if (!boxes) { boxes = walls.map(([c, d]) => [Math.min(c[0], d[0]), Math.min(c[1], d[1]), Math.max(c[0], d[0]), Math.max(c[1], d[1])]); wallBoxes.set(walls, boxes); }
  const hit = new Set();
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    const x0 = Math.min(a[0], b[0]) - 1e-6, x1 = Math.max(a[0], b[0]) + 1e-6, y0 = Math.min(a[1], b[1]) - 1e-6, y1 = Math.max(a[1], b[1]) + 1e-6;
    boxes.forEach((box, w) => { if (!hit.has(w) && box[0] <= x1 && box[2] >= x0 && box[1] <= y1 && box[3] >= y0 && meets(a, b, walls[w][0], walls[w][1])) hit.add(w); });
  }
  return hit.size;
}
/** True when the point is inside, or on the edge of, one of the polygons. */
function insideAny(areas, x, y) {
  for (const { ring, box } of areas) {
    if (x < box[0] || x > box[2] || y < box[1] || y > box[3]) continue;
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const ax = ring[j][0], ay = ring[j][1], bx = ring[i][0], by = ring[i][1];
      const dx = bx - ax, dy = by - ay, cross = dx * (y - ay) - dy * (x - ax);
      if (cross * cross <= 1e-12 * (dx * dx + dy * dy) && x >= Math.min(ax, bx) - 1e-6 && x <= Math.max(ax, bx) + 1e-6 && y >= Math.min(ay, by) - 1e-6 && y <= Math.max(ay, by) + 1e-6) return true;
      if ((by > y) !== (ay > y) && x < ((ax - bx) * (y - by)) / (ay - by) + bx) inside = !inside;
    }
    if (inside) return true;
  }
  return false;
}
const walkable = new WeakMap();
/** False when the drawn line leaves the floor's walkable areas, sampled at least every drawing unit. Walls are counted separately. */
function staysWalkable(graph, points) {
  let areas = walkable.get(graph);
  if (!areas) {
    areas = graph.navigableAreas.map(ring => ({ ring, box: [Math.min(...ring.map(p => p[0])) - 1e-6, Math.min(...ring.map(p => p[1])) - 1e-6, Math.max(...ring.map(p => p[0])) + 1e-6, Math.max(...ring.map(p => p[1])) + 1e-6] }));
    walkable.set(graph, areas);
  }
  for (let i = 0; i < points.length; i++) {
    const [ax, ay] = points[i], [bx, by] = points[Math.min(i + 1, points.length - 1)];
    const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay)));
    for (let s = 0; s < steps; s++) if (!insideAny(areas, ax + (bx - ax) * s / steps, ay + (by - ay) * s / steps)) return false;
  }
  return true;
}

// The same line the page draws for a part (route-prep.ts), measured once: many pairs share a part, for example the walk to the same lift.
const measured = new Map();
function measurePart(bundle, part, route) {
  const protectedPoints = routeProtectedPoints(bundle.graph, route);
  const key = JSON.stringify([part.floorId, part.points, protectedPoints]);
  let value = measured.get(key);
  if (!value) {
    const line = routeSmootherFor(bundle.graph, part.floorId)(part.points, { protectedPoints }).points;
    value = { drawn: length(line), bends: bends(line), contacts: wallContacts(bundle.graph.walls, line), off: staysWalkable(bundle.graph, line) ? 0 : 1 };
    measured.set(key, value);
  }
  return value;
}

// The same bundles the page receives (walls rounded as in the public app). No venue file is committed, so there are no points, shops or closures.
const bundles = (await publishedFloorBundles()).map(publicNavigationBundle);
const places = bundles.flatMap(bundle => bundle.floorData.rooms.filter(room => room.public).map(room => ({ ...room, floorId: bundle.floorData.floor.id })))
  .sort((a, b) => (a.id < b.id ? -1 : 1));

function rowsFrom(from) {
  const rows = [];
  for (const to of places) {
    if (from === to) continue;
    const journey = journeyOf({ bundles, startFloorId: from.floorId, destinationFloorId: to.floorId, startNode: from.doorNodeId, destinationNode: to.doorNodeId });
    for (const way of journey.ways) {
      const route = routeOfWay(journey, way, false);
      const step = routeOfWay(journey, way, true).status;
      const row = { from: from.id, to: to.id, way: way.transitionId ?? (from.floorId === to.floorId ? 'same-floor' : 'none'), status: route.status, accessibleStatus: step,
        routeLength: '', drawnLength: '', bends: '', spokenTurns: '', wallContacts: '', offWalkable: '' };
      if (route.status === 'ok') {
        let drawn = 0, turns = 0, contacts = 0, off = 0;
        for (const part of routePlaybackPlan(way.graph, route)) {
          if (part.kind !== 'floor') continue;
          const value = measurePart(bundles.find(item => item.floorData.floor.id === part.floorId), part, route);
          drawn += value.drawn; turns += value.bends; contacts += value.contacts; off += value.off;
        }
        Object.assign(row, { routeLength: route.distance.toFixed(2), drawnLength: drawn.toFixed(2), bends: turns,
          spokenTurns: route.instructions.filter(item => /left|right/.test(item.type) && !item.type.startsWith('destination')).length,
          wallContacts: contacts, offWalkable: off });
      }
      rows.push(row);
    }
  }
  return rows;
}

// A worker takes every n-th place, so all of them have about the same amount of work.
const shard = process.env.BASELINE_SHARD;
if (shard) {
  const [index, count] = shard.split('/').map(Number);
  const found = [];
  for (let i = index; i < places.length; i += count) {
    found.push([i, rowsFrom(places[i])]);
    if (found.length % 5 === 0) console.error(`worker ${index}: ${found.length}/${Math.ceil((places.length - index) / count)} places`);
  }
  writeFileSync(path.join(outDir, `shard-${index}.json`), JSON.stringify(found));
  process.exit(0);
}

const workers = Number(process.env.BASELINE_WORKERS) || availableParallelism();
const scratch = mkdtempSync(path.join(tmpdir(), 'baseline-'));
await Promise.all(Array.from({ length: workers }, (_, index) => new Promise((resolve, reject) => {
  spawn(process.execPath, [fileURLToPath(import.meta.url), scratch], { stdio: 'inherit', env: { ...process.env, BASELINE_SHARD: `${index}/${workers}` } })
    .on('exit', code => (code === 0 ? resolve() : reject(new Error(`worker ${index} stopped with code ${code}`))));
})));
const rows = Array.from({ length: workers }, (_, index) => JSON.parse(readFileSync(path.join(scratch, `shard-${index}.json`), 'utf8'))).flat()
  .sort(([a], [b]) => a - b).flatMap(([, items]) => items);
rmSync(scratch, { recursive: true });

const floorOf = new Map(places.map(room => [room.id, room.floorId]));
const totals = {};
for (const row of rows) {
  const total = totals[`${floorOf.get(row.from)}>${floorOf.get(row.to)}/${row.way}`] ??= { pairs: 0, ok: 0, withWallContact: 0, offWalkable: 0 };
  total.pairs++;
  if (row.status === 'ok') { total.ok++; if (row.wallContacts) total.withWallContact++; if (row.offWalkable) total.offWalkable++; }
}

const csv = (items, columns) => [columns.join(','), ...items.map(item => columns.map(column => {
  const value = String(item[column] ?? '');
  return /[",\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}).join(','))].join('\n') + '\n';
const placeRows = places.map(room => ({ id: room.id, floor: room.floorId, code: room.code, name: room.name.en, category: room.category, door: room.doorNodeId ? 'yes' : 'no', listed: isListedDestination(room) ? 'yes' : 'no' }));
const placesText = csv(placeRows, ['id', 'floor', 'code', 'name', 'category', 'door', 'listed']);
const routesText = csv(rows, ['from', 'to', 'way', 'status', 'accessibleStatus', 'routeLength', 'drawnLength', 'bends', 'spokenTurns', 'wallContacts', 'offWalkable']);
const sha = text => createHash('sha256').update(text).digest('hex');
const overrides = dir => existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).flatMap(entry => entry.isDirectory()
  ? overrides(path.join(dir, entry.name)) : [[path.join(dir, entry.name), sha(readFileSync(path.join(dir, entry.name)))]]) : [];
const summary = {
  places: { total: places.length, withoutDoor: placeRows.filter(item => item.door === 'no').map(item => item.id), listed: placeRows.filter(item => item.listed === 'yes').length },
  rules: { bendDegrees: BEND_DEGREES, bendTolerance: BEND_TOLERANCE, lengthUnit: 'drawing units of each floor' },
  routes: { rows: rows.length, ok: rows.filter(row => row.status === 'ok').length, withWallContact: rows.filter(row => row.wallContacts > 0).length,
    offWalkable: rows.filter(row => row.offWalkable > 0).length, accessibleOk: rows.filter(row => row.accessibleStatus === 'ok').length },
  byFloorsAndWay: Object.fromEntries(Object.entries(totals).sort(([a], [b]) => (a < b ? -1 : 1))),
  localData: Object.fromEntries(overrides('.data').sort(([a], [b]) => (a < b ? -1 : 1))),
  sha256: { places: sha(placesText), routes: sha(routesText) },
};
writeFileSync(path.join(outDir, 'places.csv'), placesText);
writeFileSync(path.join(outDir, 'routes.csv'), routesText);
writeFileSync(path.join(outDir, 'summary.json'), JSON.stringify(summary, null, 2) + '\n');
console.log(JSON.stringify(summary.routes), summary.places.total, 'places');
