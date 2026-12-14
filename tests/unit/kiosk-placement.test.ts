// Checks the decorative GF kiosk (D047): placement clear of rooms, walls, columns, sofas and lifts, off every
// route edge, no start node, and a small shared model. Owns nothing about routing.
import { expect, it } from 'vitest';
import type { MapFeature, NavigationGraph, Point, Room } from '@wayfinding/map-engine';
import { pointInPolygon } from '../../packages/map-engine/src/geometry';
import floor from '../../data/buildings/B03/GF.json';
import graphData from '../../data/buildings/B03/GF.graph.json';
import seating from '../../data/buildings/B03/GF.seating.json';
import placement from '../../data/buildings/B03/GF.kiosk.json';
import { columns } from '../../data/buildings/B03/GF.columns.json';
import { BLOCK_HEIGHT } from '../../apps/web/components/blockFootprint';
import { createKioskMesh } from '../../apps/web/components/map-render/kioskModel';
import { SOFA_DEPTH, SOFA_WIDTH } from '../../apps/web/components/map-render/seatingModel';

type Segment = [Point, Point];
const graph = graphData as unknown as NavigationGraph;
const sides = (ring: Point[]): Segment[] => ring.map((a, i) => [a, ring[(i + 1) % ring.length]]);

function pointDistance([x, y]: Point, [[ax, ay], [bx, by]]: Segment) {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
}
const cross = ([x, y]: Point, [u, v]: Point, [a, b]: Point) => (u - x) * (b - y) - (v - y) * (a - x);
function segmentDistance(ab: Segment, cd: Segment) {
  const [a, b] = ab, [c, d] = cd;
  if (cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0) return 0;
  return Math.min(pointDistance(a, cd), pointDistance(b, cd), pointDistance(c, ab), pointDistance(d, ab));
}
/** Distance between a ring and a polyline set; 0 when they touch or one contains the other. */
function ringToSegments(ring: Point[], segments: Segment[]) {
  const own = sides(ring);
  let best = Infinity;
  for (const segment of segments) {
    if (segment.some(point => pointInPolygon(point, ring))) return 0;
    for (const side of own) best = Math.min(best, segmentDistance(side, segment));
  }
  return best;
}
function ringToRing(a: Point[], b: Point[]) {
  if (pointInPolygon(a[0], b) || pointInPolygon(b[0], a)) return 0;
  return ringToSegments(a, sides(b));
}
function rectangle([x, y]: readonly number[], rotation: number, [width, depth]: readonly number[]): Point[] {
  const angle = rotation * Math.PI / 180;
  const at = (u: number, v: number): Point => [x + u * Math.cos(angle) - v * Math.sin(angle), y + u * Math.sin(angle) + v * Math.cos(angle)];
  const w = width / 2, d = depth / 2;
  return [at(-w, -d), at(w, -d), at(w, d), at(-w, d)];
}

const footprint = rectangle(placement.centre, placement.rotation, [placement.width, placement.depth]);
const features = floor.mapFeatures as unknown as MapFeature[];
const liftsAndEscalators = features.filter(feature => feature.kind === 'escalator' || feature.kind === 'elevator');

it('is decoration only: no node, start or origin field and no graph node', () => {
  expect(Object.keys(placement).sort()).toEqual(['centre', 'depth', 'floorId', 'id', 'note', 'rotation', 'source', 'width']);
  expect(graph.nodes.some(node => /kiosk/i.test(node.id))).toBe(false);
});

it('is at least twice the old 20 x 12 footprint and larger than a sofa', () => {
  expect(placement.width).toBeGreaterThanOrEqual(40);
  expect(placement.depth).toBeGreaterThanOrEqual(24);
  expect(placement.width * placement.depth).toBeGreaterThan(SOFA_WIDTH * SOFA_DEPTH);
});

it('keeps its footprint clear of rooms, walls, columns, sofas, lifts and escalators', () => {
  const rooms = floor.rooms as Room[];
  const roomRings = rooms.flatMap(room => [room.polygon, room.displayFootprint?.polygon].filter((p): p is Point[] => !!p));
  for (const ring of roomRings) expect(ringToRing(footprint, ring), 'room').toBeGreaterThan(0);
  expect(ringToSegments(footprint, graph.walls as Segment[]), 'wall').toBeGreaterThan(0);
  for (const post of columns) expect(ringToRing(footprint, rectangle(post.centre, post.rotation, post.size)), 'column').toBeGreaterThan(0);
  for (const sofa of seating.placements) expect(ringToRing(footprint, rectangle(sofa.centre, sofa.rotation, [SOFA_WIDTH, SOFA_DEPTH])), sofa.id).toBeGreaterThan(0);
  expect(liftsAndEscalators.length).toBeGreaterThan(0);
  for (const feature of liftsAndEscalators) expect(ringToRing(footprint, feature.polygon as Point[]), feature.id).toBeGreaterThan(0);
});

it('stays at least 4 drawing units from every graph edge', () => {
  const nodes = new Map(graph.nodes.map(node => [node.id, node.point]));
  const segments = graph.edges.flatMap(edge => {
    const line = edge.geometry ?? [nodes.get(edge.from)!, nodes.get(edge.to)!];
    return line.slice(1).map((point, i): Segment => [line[i], point]);
  });
  expect(ringToSegments(footprint, segments)).toBeGreaterThanOrEqual(4);
});

it('faces the sofas and sits between the escalator and them', () => {
  const escalator = features.filter(feature => feature.kind === 'escalator').flatMap(feature => feature.polygon as Point[]);
  const east = Math.max(...escalator.map(([x]) => x));
  const sofaX = Math.min(...seating.placements.map(({ centre }) => centre[0]));
  expect(placement.rotation).toBe(-90); // screen (local +Z) points to plan +x
  expect(placement.centre[0]).toBeGreaterThan(east);
  expect(placement.centre[0]).toBeLessThan(sofaX);
});

it('uses one shared geometry and material, at most 200 triangles, and stays below the columns', () => {
  const a = createKioskMesh([0, 0]), b = createKioskMesh([0, 0]);
  expect(a.geometry).toBe(b.geometry);
  expect(a.material).toBe(b.material);
  const triangles = (a.geometry.index?.count ?? a.geometry.attributes.position.count) / 3;
  expect(triangles).toBeLessThanOrEqual(200);
  a.geometry.computeBoundingBox();
  expect(a.geometry.boundingBox!.max.y + .02).toBeLessThan(BLOCK_HEIGHT);
});
