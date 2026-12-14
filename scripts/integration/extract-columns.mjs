// Reproduces the reviewed freestanding column outlines from the canonical floor SVGs.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const reviews = {
  GF: {
    sha256: '96108092be9fe309a5ee2a049fbcbb9709f9b040398d6d00a3cc88e0ecec34ae',
    // The AV Studio post and three main hall posts. Other matching rectangles
    // meet partitions, slab edges, or escalator edges. Façade repeats are nested.
    ids: ['0001-path-01776', '0002-path-03404', '0002-path-03405', '0002-path-03406'],
  },
  '01': {
    sha256: 'e21e531eaa0226e881ac29a53ff1f881ce63c13299775032e9b1ec362f3fd0e0',
    // The matching outlines in the GF hall's footprint are part of a wall/void perimeter here.
    ids: [],
  },
  '02': {
    sha256: '98457a99676e68fe1a7bfb90c522f89593f648db0102ba08c5c2802f39c59f60',
    // The clipped Part 02 plan shows wall-integrated rectangles.
    ids: [],
  },
};

const rounded = value => Number(value.toFixed(4));
const vector = ([ax, ay], [bx, by]) => [bx - ax, by - ay];

function columnFromPath(floorId, sourcePathId, sourcePathIndex, path) {
  if (!/^M[-\d.,]+L[-\d., ]+Z$/.test(path)) throw new Error(`Expected a closed outline: ${sourcePathId}`);
  const points = path.match(/-?\d+(?:\.\d+)?/g).map(Number);
  if (points.length !== 8) throw new Error(`Expected four corners: ${sourcePathId}`);
  // GF sheet 0002 is translated into the master viewBox. There are no retained upper-floor outlines.
  const [dx, dy] = sourcePathId.startsWith('0002') ? [1033.29, -28.35] : [0, 0];
  const corners = Array.from({ length: 4 }, (_, i) => [points[2 * i] + dx, points[2 * i + 1] + dy]);
  const sides = corners.map((p, i) => vector(p, corners[(i + 1) % 4]));
  const lengths = sides.map(side => Math.hypot(...side));
  const [width, depth] = [Math.max(...lengths), Math.min(...lengths)];
  const [a, b] = sides;
  if (Math.abs(width - 22.7) > .3 || Math.abs(depth - 14.2) > .3
      || Math.abs(a[0] * b[0] + a[1] * b[1]) / (width * depth) > .01) {
    throw new Error(`Outline no longer matches the reviewed GF column profile: ${sourcePathId}`);
  }
  const centre = [0, 1].map(axis => rounded(corners.reduce((sum, corner) => sum + corner[axis], 0) / 4));
  const [x, y] = sides[lengths.indexOf(width)];
  const rotation = rounded(((Math.atan2(y, x) * 180 / Math.PI + 270) % 180) - 90);
  // Average opposing lengths to avoid bias from rounded SVG points.
  const index = lengths.indexOf(width);
  const size = [index, (index + 1) % 4].map(i => rounded((lengths[i] + lengths[(i + 2) % 4]) / 2));
  return { floorId, centre, size, rotation, sourcePathId, sourcePathIndex };
}

for (const floorId of ['GF', '01', '02']) {
  const { sha256, ids } = reviews[floorId];
  const master = `apps/web/public/maps/B03/${floorId}/master.svg`;
  const svg = readFileSync(new URL(`../../${master}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  if (createHash('sha256').update(svg).digest('hex') !== sha256) throw new Error(`Review column evidence again: ${master} changed`);
  const paths = [...svg.matchAll(/<path id="([^"]+)" data-layer="([^"]+)" d="([^"]+)"/g)];
  const columns = ids.map(id => {
    const index = paths.findIndex(([, sourceId, layer]) => sourceId === id && layer === 'A-CONC');
    if (index < 0) throw new Error(`Missing reviewed concrete outline: ${id}`);
    return columnFromPath(floorId, id, index, paths[index][3]);
  });
  const output = new URL(`../../data/buildings/B03/${floorId}.columns.json`, import.meta.url);
  const json = `${JSON.stringify({ schemaVersion: 1, floorId, source: { master, sha256 }, columns }, null, 2)}\n`;
  if (process.argv.includes('--check')) {
    if (readFileSync(output, 'utf8').replace(/\r\n/g, '\n') !== json) throw new Error(`${floorId} column review is out of date`);
  } else {
    writeFileSync(output, json);
  }
  console.log(`${floorId}: ${columns.length} reviewed freestanding columns`);
}
