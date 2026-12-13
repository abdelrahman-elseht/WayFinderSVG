// Owns: pure plan-coordinate model of the display double doors: two thin leaves per door notch (blockFootprint.ts roomDoorNotch),
// each half the cut span and hinged at one outer end, their shared swing (outward / inward / closed) and the collision check that picks it. Draws nothing.
// Does not own: the notch cut (../blockFootprint.ts), instancing and materials (DoorLeaves.tsx), the door colour (../palette.ts).
// Decision: docs/DECISIONS.md D023. Illustrative only: double-door form and swing are NOT source facts.
import type { MapFeature, Point, Room } from '@wayfinding/map-engine';
import { BLOCK_HEIGHT, roomBlockFootprint, roomBlockHeight, roomDoorNotch } from '../blockFootprint';

/** Drawing units, scaled like the blocks (block depth is 10 units for the notch). A design value, not a door thickness. */
export const DOOR_LEAF_THICKNESS = 1.75;
export const DOOR_SWING_DEGREES = 30;
/** Leaf height as a share of the block height. */
export const DOOR_LEAF_HEIGHT_RATIO = .9;
/** A leaf may overlap a block footprint by at most this area (drawing units squared, under 1% of a typical leaf) before it counts as a collision. */
export const DOOR_COLLISION_AREA = .3;

export type DoorSwing = 'outward' | 'inward' | 'closed';
export interface DoorLeaf {
  /** Room id of the block this leaf belongs to (click target). */
  id: string;
  /** 0 for the leaf hinged at the notch end p1, 1 for the leaf hinged at p2. */
  side: 0 | 1;
  swing: DoorSwing;
  /** Swing angle in degrees from the closed position (0 for closed). */
  angle: number;
  hinge: Point;
  /** Free end of the leaf centre line. */
  free: Point;
  /** Leaf length: half the notch span actually cut. */
  width: number;
  /** Footprint quad of the leaf (thickness included). */
  corners: [Point, Point, Point, Point];
  /** Leaf height in world units (same unit as block height). */
  height: number;
}

const rad = (degrees: number) => degrees * Math.PI / 180;

/** Leaf footprint quad: centre line pivot -> pivot + dir*width, thickness split evenly either side. */
export function leafQuad(pivot: Point, dir: Point, width: number, thickness = DOOR_LEAF_THICKNESS): [Point, Point, Point, Point] {
  const px = -dir[1] * thickness / 2, py = dir[0] * thickness / 2;
  const fx = pivot[0] + dir[0] * width, fy = pivot[1] + dir[1] * width;
  return [[pivot[0] + px, pivot[1] + py], [fx + px, fy + py], [fx - px, fy - py], [pivot[0] - px, pivot[1] - py]];
}

const signedArea = (ring: readonly Point[]) => ring.reduce((sum, p, i) => { const q = ring[(i + 1) % ring.length]; return sum + (p[0] * q[1] - q[0] * p[1]) / 2; }, 0);

/** Area of `subject` (any simple ring) inside the convex `clip` ring (Sutherland-Hodgman, subject clipped by each clip edge). */
export function overlapArea(subject: readonly Point[], clip: readonly Point[]): number {
  const sign = signedArea(clip) >= 0 ? 1 : -1;
  let output: Point[] = subject.slice();
  for (let i = 0; i < clip.length && output.length; i++) {
    const a = clip[i], b = clip[(i + 1) % clip.length];
    const side = (p: Point) => sign * ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]));
    const input = output; output = [];
    for (let j = 0; j < input.length; j++) {
      const p = input[j], q = input[(j + 1) % input.length];
      const sp = side(p), sq = side(q);
      if (sp >= 0) output.push(p);
      if ((sp >= 0) !== (sq >= 0)) { const t = sp / (sp - sq); output.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
    }
  }
  return output.length < 3 ? 0 : Math.abs(signedArea(output));
}

interface Solid { id: string; ring: Point[]; box: [number, number, number, number] }
const boxOf = (ring: readonly Point[]): [number, number, number, number] => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of ring) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return [x0, y0, x1, y1];
};

/** Raised block footprints (notched, as drawn) and equipment envelopes: the solids a leaf must not intersect. */
export function doorSolids(rooms: readonly Room[], features: readonly MapFeature[] = []): Solid[] {
  const solids: Solid[] = [];
  for (const room of rooms) {
    const ring = roomBlockFootprint(room);
    if (ring && roomBlockHeight(room) === BLOCK_HEIGHT) solids.push({ id: room.id, ring, box: boxOf(ring) });
  }
  for (const feature of features) solids.push({ id: feature.id, ring: feature.polygon, box: boxOf(feature.polygon) });
  return solids;
}

/** Largest overlap of the quad with any solid (drawing units squared) and the id of that solid. */
export function worstOverlap(quad: readonly Point[], solids: readonly Solid[]): { area: number; id: string | null } {
  const [x0, y0, x1, y1] = boxOf(quad);
  let area = 0, id: string | null = null;
  for (const solid of solids) {
    const b = solid.box;
    if (b[2] < x0 || b[0] > x1 || b[3] < y0 || b[1] > y1) continue;
    const value = overlapArea(solid.ring, quad);
    if (value > area) { area = value; id = solid.id; }
  }
  return { area, id };
}

/**
 * One double door (two leaves, ordered side 0 then 1) per raised block that got a door notch. Each leaf is half the cut span, hinged at an
 * outer end of the opening and swung symmetrically. Swing order for the pair: both outward by DOOR_SWING_DEGREES into the corridor, else both
 * inward by the same angle, else both closed in the notch mouth. A swing is accepted when neither leaf quad overlaps any block footprint
 * (own block included) by more than DOOR_COLLISION_AREA.
 */
export function buildDoorLeaves(rooms: readonly Room[], features: readonly MapFeature[] = []): DoorLeaf[] {
  const solids = doorSolids(rooms, features);
  const leaves: DoorLeaf[] = [];
  for (const room of rooms) {
    const notch = roomDoorNotch(room);
    if (!notch) continue;
    const { p1, p2, inward: n } = notch;
    const width = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    if (width <= 0) continue;
    const half = DOOR_LEAF_THICKNESS / 2, sin = Math.sin(rad(DOOR_SWING_DEGREES)), cos = Math.cos(rad(DOOR_SWING_DEGREES));
    const leafWidth = width / 2, height = BLOCK_HEIGHT * DOOR_LEAF_HEIGHT_RATIO;
    const d0: Point = [(p2[0] - p1[0]) / width, (p2[1] - p1[1]) / width]; // p1 -> p2
    const attempt = (swing: DoorSwing): { pair: DoorLeaf[]; overlap: number } => {
      const s = swing === 'inward' ? 1 : -1; // which side of the mouth line the leaves sit on
      const closed = swing === 'closed';
      const angle = closed ? 0 : DOOR_SWING_DEGREES;
      const lean = closed ? 0 : s * sin, along = closed ? 1 : cos;
      const pair = ([0, 1] as const).map((side): DoorLeaf => {
        const sign = side === 0 ? 1 : -1; // leaf 1 runs from p2 back toward p1
        const hinge = side === 0 ? p1 : p2;
        const dir: Point = [sign * d0[0] * along + n[0] * lean, sign * d0[1] * along + n[1] * lean];
        const pivot: Point = [hinge[0] + n[0] * s * half, hinge[1] + n[1] * s * half];
        return { id: room.id, side, swing, angle, hinge: pivot, free: [pivot[0] + dir[0] * leafWidth, pivot[1] + dir[1] * leafWidth], width: leafWidth, corners: leafQuad(pivot, dir, leafWidth), height };
      });
      return { pair, overlap: Math.max(...pair.map(l => worstOverlap(l.corners, solids).area)) };
    };
    let chosen = attempt('outward');
    if (chosen.overlap > DOOR_COLLISION_AREA) { const inward = attempt('inward'); chosen = inward.overlap <= DOOR_COLLISION_AREA ? inward : attempt('closed'); }
    leaves.push(...chosen.pair);
  }
  return leaves;
}

/** Instance transforms for the leaf mesh (unit box scaled to leaf size): 16 floats per leaf, column-major, world units (plan / 100 about `center`). */
export function leafMatrices(leaves: readonly DoorLeaf[], center: Point, baseY: number, scale = 100): Float32Array {
  const out = new Float32Array(leaves.length * 16);
  leaves.forEach((leaf, i) => {
    const dx = leaf.free[0] - leaf.hinge[0], dz = leaf.free[1] - leaf.hinge[1];
    const length = Math.hypot(dx, dz) || 1;
    const cx = (leaf.hinge[0] + dx / 2 - center[0]) / scale, cz = (leaf.hinge[1] + dz / 2 - center[1]) / scale;
    const ux = dx / length, uz = dz / length; // local x -> (ux, 0, uz); local z -> (-uz, 0, ux) keeps a right-handed frame (x cross y = z)
    const sx = leaf.width / scale, sy = leaf.height, sz = DOOR_LEAF_THICKNESS / scale;
    const o = i * 16;
    // Local y is world up; local z = x cross y = (ux,0,uz) x (0,1,0) = (-uz, 0, ux).
    out.set([ux * sx, 0, uz * sx, 0, 0, sy, 0, 0, -uz * sz, 0, ux * sz, 0, cx, baseY + sy / 2, cz, 1], o);
  });
  return out;
}
