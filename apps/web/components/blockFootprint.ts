// Owns: which rooms/features become raised map blocks and their footprint polygons (plan coordinates).
// Shared by runtime (mapBlocks.ts) and the build-time raster generator (scripts/integration/map-raster.mjs), which transpiles
// this file directly, so it must stay free of runtime imports (type-only imports are fine).
// Also owns the door notch: a display-only cut into a raised block's footprint at its source door opening (Room.doorOpening, docs/DATA_CONTRACTS.md).
// Does not own: block colours, geometry status, or rendering (mapBlocks.ts, FloorMap.tsx).
import type { MapFeature, Point, Room } from '@wayfinding/map-engine';

// Display height is illustrative, never a surveyed architectural dimension.
export const BLOCK_HEIGHT = .65;
export const FLAT_BLOCK_HEIGHT = .045;
export const roomFootprint = (room: Room) => room.polygon ?? room.displayFootprint?.polygon ?? null;
/** Always from the drawing: a shop on the block changes its name and category, not its shape. */
export const roomBlockHeight = (room: Room) => { const { category, name } = room.place?.drawing ?? room; return category === 'circulation' && !/^stairs?\b/i.test(name.en) ? FLAT_BLOCK_HEIGHT : BLOCK_HEIGHT; };

// Footprints of the raised blocks: the area whose drawing is removed from the display raster.
// Flat circulation blocks (corridors, lobbies) are not raised and keep their drawing.
export function raisedBlockPolygons(rooms: readonly Room[], features: readonly MapFeature[] = []): Point[][] {
  const polygons: Point[][] = [];
  for (const room of rooms) {
    const polygon = roomFootprint(room);
    if (polygon && roomBlockHeight(room) === BLOCK_HEIGHT) polygons.push(polygon);
  }
  for (const feature of features) polygons.push(feature.polygon);
  return polygons;
}

// Door notch. Depth is a design value in drawing units: floor.metersPerUnit is null, so it is not a real door depth or width.
export const DOOR_NOTCH_DEPTH = 10;
// The opening midpoint must lie this close to the footprint edge it cuts (same tolerance as scripts/semantic-map/door_openings.py).
const NOTCH_EDGE_TOLERANCE = 1;
// A notch narrower than this share of the clamped opening (after avoiding frame jogs) is not cut.
const NOTCH_MIN_KEPT = .6;
const NOTCH_JOG_MARGIN = .25;
const EPS = 1e-6;

const cross = (o: Point, a: Point, b: Point) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
const properCross = (a: Point, b: Point, c: Point, d: Point) => cross(c, d, a) * cross(c, d, b) < -EPS && cross(a, b, c) * cross(a, b, d) < -EPS;

function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b[0] - a[0], dy = b[1] - a[1], length2 = dx * dx + dy * dy;
  const t = length2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / length2)) : 0;
  return Math.hypot(a[0] + t * dx - p[0], a[1] + t * dy - p[1]);
}

/**
 * Cuts a rectangular notch into `polygon` (simple ring, no holes) at a door opening: the footprint edge under the opening
 * midpoint is replaced by P1, P1+d*n, P2+d*n, P2 where P1/P2 are the opening ends projected onto that edge (clamped to it)
 * and n is the inward edge normal. Contour jogs inside the span shorten it. Returns the same array when there is nothing to cut: no edge within tolerance, a
 * zero-width span, or a notch that would reach another edge of the footprint (blocks thinner than the depth).
 */
/** A cut notch: the new footprint, the two mouth ends on the original edge (the span actually cut) and the unit inward normal. */
export interface DoorNotch { polygon: Point[]; p1: Point; p2: Point; inward: Point }

function cutNotch(polygon: Point[], opening: readonly [Point, Point], depth: number): DoorNotch | null {
  const count = polygon.length;
  if (count < 3 || depth <= 0) return null;
  const mid: Point = [(opening[0][0] + opening[1][0]) / 2, (opening[0][1] + opening[1][1]) / 2];
  let edge = -1, best = Infinity;
  for (let i = 0; i < count; i++) {
    const distance = distanceToSegment(mid, polygon[i], polygon[(i + 1) % count]);
    if (distance < best) { best = distance; edge = i; }
  }
  if (edge < 0 || best > NOTCH_EDGE_TOLERANCE) return null;
  const a = polygon[edge], b = polygon[(edge + 1) % count];
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (length < EPS) return null;
  const ux = (b[0] - a[0]) / length, uy = (b[1] - a[1]) / length;
  const along = (p: Point) => Math.max(0, Math.min(length, (p[0] - a[0]) * ux + (p[1] - a[1]) * uy));
  const t1 = Math.min(along(opening[0]), along(opening[1])), t2 = Math.max(along(opening[0]), along(opening[1]));
  if (t2 - t1 < EPS) return null;
  // Interior is on the left of travel for a positive shoelace sum and on the right otherwise, in any axis orientation.
  let area2 = 0;
  for (let i = 0; i < count; i++) { const p = polygon[i], q = polygon[(i + 1) % count]; area2 += p[0] * q[1] - q[0] * p[1]; }
  const side = area2 >= 0 ? 1 : -1;
  const nx = -uy * side * depth, ny = ux * side * depth;
  // The source contour has door-frame jogs and thin slits near openings. Wherever another edge enters the notch rectangle,
  // pull the span past it (keeping the longer side); give up when too little of the opening is left.
  const originalWidth = t2 - t1;
  let from = t1, to = t2;
  const sh = (p: Point): [number, number] => {
    const dx = p[0] - a[0], dy = p[1] - a[1];
    return [dx * ux + dy * uy, (-dx * uy + dy * ux) * side];
  };
  // Part of the segment c-d strictly inside the rectangle (s in (from, to), h in (0, depth)), as an s-range, or null.
  const inside = (c: Point, d: Point): [number, number] | null => {
    const [s0, h0] = sh(c), [s1, h1] = sh(d);
    let lo = 0, hi = 1;
    for (const [value, delta, min, max] of [[s0, s1 - s0, from + EPS, to - EPS], [h0, h1 - h0, EPS, depth - EPS]]) {
      if (Math.abs(delta) < 1e-12) { if (value < min || value > max) return null; continue; }
      const ta = (min - value) / delta, tb = (max - value) / delta;
      lo = Math.max(lo, Math.min(ta, tb)); hi = Math.min(hi, Math.max(ta, tb));
      if (lo >= hi - 1e-9) return null;
    }
    return [s0 + (s1 - s0) * lo, s0 + (s1 - s0) * hi].sort((x, y) => x - y) as [number, number];
  };
  for (let pass = 0; pass <= count * 4; pass++) {
    let conflict: [number, number] | null = null;
    for (let i = 0; i < count && !conflict; i++) if (i !== edge) conflict = inside(polygon[i], polygon[(i + 1) % count]);
    if (!conflict) break;
    const keepRight = to - (conflict[1] + NOTCH_JOG_MARGIN), keepLeft = (conflict[0] - NOTCH_JOG_MARGIN) - from;
    if (Math.max(keepRight, keepLeft) < originalWidth * NOTCH_MIN_KEPT) return null;
    if (keepRight >= keepLeft) from = conflict[1] + NOTCH_JOG_MARGIN; else to = conflict[0] - NOTCH_JOG_MARGIN;
    if (pass === count * 4) return null;
  }
  const p1: Point = [a[0] + ux * from, a[1] + uy * from], p2: Point = [a[0] + ux * to, a[1] + uy * to];
  const q1: Point = [p1[0] + nx, p1[1] + ny], q2: Point = [p2[0] + nx, p2[1] + ny];
  const near = (p: Point, q: Point) => Math.abs(p[0] - q[0]) < EPS && Math.abs(p[1] - q[1]) < EPS;
  const cut: Point[] = [p1, q1, q2, p2].filter((p, i, all) => !(i === 0 && near(p, a)) && !(i === 3 && near(p, b)) && (i === 0 || !near(p, all[i - 1])));
  return { polygon: [...polygon.slice(0, edge + 1), ...cut, ...polygon.slice(edge + 1)], p1, p2, inward: [nx / depth, ny / depth] };
}

/** Same cut as {@link cutNotch}, returning only the footprint (the input array itself when nothing is cut). */
export function notchFootprint(polygon: Point[], opening: readonly [Point, Point], depth: number = DOOR_NOTCH_DEPTH): Point[] {
  return cutNotch(polygon, opening, depth)?.polygon ?? polygon;
}

const notched = new WeakMap<Room, DoorNotch | null>();
function roomNotch(room: Room): DoorNotch | null {
  const footprint = roomFootprint(room);
  if (!footprint || !room.doorOpening || roomBlockHeight(room) !== BLOCK_HEIGHT) return null;
  let value = notched.get(room);
  if (value === undefined) { value = cutNotch(footprint, room.doorOpening.segment, DOOR_NOTCH_DEPTH); notched.set(room, value); }
  return value;
}
/** Footprint drawn for a block: raised rooms with a source door opening get the notch; everything else keeps roomFootprint. */
export function roomBlockFootprint(room: Room): Point[] | null {
  return roomNotch(room)?.polygon ?? roomFootprint(room);
}
/** The notch actually cut into a room's block (clamped/shortened span, inward normal), or null when the block has none. */
export function roomDoorNotch(room: Room): DoorNotch | null { return roomNotch(room); }
