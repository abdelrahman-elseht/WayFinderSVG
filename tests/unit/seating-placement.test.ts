// Validates the complete sofa footprints against the canonical GF circulation and scene geometry.
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import type { MapFeature, NavigationGraph, Point, Room } from '@wayfinding/map-engine';
import { pointInPolygon } from '../../packages/map-engine/src/geometry';
import floor from '../../data/buildings/B03/GF.json';
import graphData from '../../data/buildings/B03/GF.graph.json';
import seating from '../../data/buildings/B03/GF.seating.json';
import { columns } from '../../data/buildings/B03/GF.columns.json';
import { buildDoorLeaves, overlapArea } from '../../apps/web/components/map-render/doorLeafModel';
import { SOFA_DEPTH, SOFA_ROUTE_CLEARANCE, SOFA_WIDTH } from '../../apps/web/components/map-render/seatingModel';

type Segment = [Point, Point];
const graph = graphData as unknown as NavigationGraph;
const sides = (points: Point[]): Segment[] => points.map((a, i) => [a, points[(i + 1) % points.length]]);
const cross = ([x, y]: Point, [u, v]: Point, [a, b]: Point) => (u - x) * (b - y) - (v - y) * (a - x);
const segmentClearance = (subject: Point[], segments: Segment[]) => Math.min(...segments.map(segment =>
  segment.some(point => pointInPolygon(point, subject)) ? 0
    : Math.min(...sides(subject).map(side => segmentDistance(side, segment)))));
const polygonClearance = (subject: Point[], obstacles: Point[][]) => Math.min(...obstacles.map(obstacle =>
  pointInPolygon(subject[0], obstacle) ? 0 : segmentClearance(subject, sides(obstacle))));

function pointDistance([x, y]: Point, [[ax, ay], [bx, by]]: Segment) {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
}

function segmentDistance(ab: Segment, cd: Segment) {
  const [a, b] = ab, [c, d] = cd;
  if (cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0) return 0;
  return Math.min(pointDistance(a, cd), pointDistance(b, cd), pointDistance(c, ab), pointDistance(d, ab));
}

function rectangle([x, y]: readonly number[], rotation: number, [width, depth]: readonly number[]) {
  const angle = rotation * Math.PI / 180;
  const at = (u: number, v: number): Point => [x + u * Math.cos(angle) - v * Math.sin(angle), y + u * Math.sin(angle) + v * Math.cos(angle)];
  const w = width / 2, d = depth / 2;
  return [at(-w, -d), at(w, -d), at(w, d), at(-w, d)];
}

function sourceDoorBounds(): Point[][] {
  const svg = readFileSync(seating.source.master, 'utf8');
  const paths = [...svg.matchAll(/<path id="([^"]+)" data-layer="(?:A-DOOR|A-GLAZING-DOOR-7000)" d="([^"]+)"/g)];
  expect(paths.length).toBeGreaterThan(0);
  return paths.flatMap(([, id, path]) => {
    // The master uses absolute move, line and cubic commands, and a 1.2-unit stroke.
    // Bounds around the control points conservatively include the full door drawing.
    expect(path.replace(/[MLCZ0-9.,\s-]/g, ''), id).toBe('');
    const [dx, dy] = id.startsWith('0001-') ? [0, 0] : [1033.29, -28.35];
    return path.split('M').slice(1).map((subpath): Point[] => {
      const xy = (subpath.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
      const xs = xy.filter((_, i) => i % 2 === 0);
      const ys = xy.filter((_, i) => i % 2 === 1);
      const left = Math.min(...xs) + dx - .6, right = Math.max(...xs) + dx + .6;
      const top = Math.min(...ys) + dy - .6, bottom = Math.max(...ys) + dy + .6;
      return [[left, top], [right, top], [right, bottom], [left, bottom]];
    });
  });
}

it('keeps all eight sketch footprints clear of routes, rooms, doors, walls and columns', () => {
  expect(seating.floorId).toBe('GF');
  expect(seating.items).toHaveLength(0);
  expect(seating.placements).toHaveLength(8);
  const nodes = new Map(graph.nodes.map(node => [node.id, node.point]));
  const routeSegments = graph.edges.flatMap(edge => {
    const line = edge.geometry ?? [nodes.get(edge.from)!, nodes.get(edge.to)!];
    return line.slice(1).map((point, i): Segment => [line[i], point]);
  });
  const rooms = floor.rooms as Room[];
  const features = floor.mapFeatures as unknown as MapFeature[];
  const roomPolygons = rooms.flatMap(room =>
    [room.polygon, room.displayFootprint?.polygon].filter((polygon): polygon is Point[] => !!polygon));
  const leaves = buildDoorLeaves(rooms, features).map(leaf => leaf.corners);
  const doorBounds = sourceDoorBounds();
  const posts = columns.map(post => rectangle(post.centre, post.rotation, post.size));
  for (const placement of seating.placements) {
    const { centre, rotation, id } = placement;
    const ring = rectangle(centre, rotation, [SOFA_WIDTH, SOFA_DEPTH]);
    expect(placement.source).toBe('user-placed-2026-12-14');
    const distances = {
      routeEdge: segmentClearance(ring, routeSegments),
      room: polygonClearance(ring, roomPolygons),
      doorDrawing: polygonClearance(ring, doorBounds),
      doorLeaf: polygonClearance(ring, leaves),
      wall: segmentClearance(ring, graph.walls as Segment[]),
      column: polygonClearance(ring, posts),
    };
    expect(distances.routeEdge, `${id} route edge`).toBeGreaterThanOrEqual(SOFA_ROUTE_CLEARANCE);
    expect(distances.column, `${id} column`).toBeGreaterThanOrEqual(2);
    for (const key of ['room', 'doorDrawing', 'doorLeaf', 'wall'] as const) {
      expect(distances[key], `${id} ${key}`).toBeGreaterThan(0);
    }
    if (process.env.SEATING_CLEARANCE_REPORT) {
      const rounded = Object.fromEntries(Object.entries(distances).map(([key, value]) => [key, +value.toFixed(2)]));
      console.log(JSON.stringify({ id, centre, rotation, ...rounded }));
    }
  }
});

it('forms four perpendicular pairs that meet at the corner', () => {
  for (const group of ['top-7', 'middle-v', 'middle-7', 'bottom-v']) {
    const pair = seating.placements.filter(({ id }) => id.startsWith(`gf-hall-sofa-${group}-`));
    expect(pair, group).toHaveLength(2);
    expect(Math.abs(pair[0].rotation - pair[1].rotation), group).toBeCloseTo(90);
    const [a, b] = pair.map(({ centre, rotation }) => rectangle(centre, rotation, [SOFA_WIDTH, SOFA_DEPTH]));
    expect(polygonClearance(a, [b]), group).toBeLessThanOrEqual(.5);
    expect(overlapArea(a, b), group).toBeLessThan(1e-6);
  }
});
