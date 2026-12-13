// Audit probe: are destination-side mismatches caused by candidate room polygons that do not contain their door node?
import { readFileSync } from 'node:fs';
const REPO = 'F:/projects/WaySvgOpt';
const J = (p) => JSON.parse(readFileSync(`${REPO}/${p}`, 'utf8'));
const floors = ['GF', '01', '02'].map(id => ({ id, data: J(`data/buildings/B03/${id === 'GF' ? 'GF' : id}.json`), graph: J(`data/buildings/B03/${id === 'GF' ? 'GF' : id}.graph.json`) }));
const rooms = new Map(); const nodes = new Map();
for (const f of floors) { for (const r of f.data.rooms) rooms.set(r.id, { ...r, floor: f.id }); for (const n of f.graph.nodes) nodes.set(n.id, n); }
const inside = (pt, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if (((yi > pt[1]) !== (yj > pt[1])) && (pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi)) c = !c; } return c; };
const ids = process.argv.slice(2);
const out = [];
for (const id of ids) {
  const r = rooms.get(id); const door = nodes.get(r.doorNodeId)?.point;
  const poly = Array.isArray(r.polygon) ? r.polygon : null;
  const pts = poly ? poly : [];
  const bb = poly ? [Math.min(...pts.map(p => p[0])), Math.min(...pts.map(p => p[1])), Math.max(...pts.map(p => p[0])), Math.max(...pts.map(p => p[1]))].map(v => Math.round(v)) : null;
  out.push({ room: id, floor: r.floor, polygonPoints: poly ? poly.length : 0, bbox: bb, door: door && door.map(v => Math.round(v)), doorInPolygon: poly && door ? inside(door, poly) : null,
    centroid: r.centroid.map(v => Math.round(v)), centroidInPolygon: poly ? inside(r.centroid, poly) : null, geometryStatus: r.geometryStatus });
}
console.log(JSON.stringify(out, null, 1));
process.exit(0);
