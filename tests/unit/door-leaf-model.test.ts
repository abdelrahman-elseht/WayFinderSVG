// Covers apps/web/components/map-render/doorLeafModel.ts: double doors (two half-span leaves, symmetric outer hinges), swing fallback, instance matrices, all floors.
import { describe, expect, it } from 'vitest';
import type { MapFeature, Point, Room } from '@wayfinding/map-engine';
import { DOOR_LEAF_HEIGHT_RATIO, DOOR_SWING_DEGREES, buildDoorLeaves, leafMatrices, leafQuad, overlapArea } from '../../apps/web/components/map-render/doorLeafModel';
import { BLOCK_HEIGHT, roomDoorNotch } from '../../apps/web/components/blockFootprint';
import gf from '../../data/buildings/B03/GF.json';
import f1 from '../../data/buildings/B03/01.json';
import f2 from '../../data/buildings/B03/02.json';

const room = (id: string, polygon: Point[], opening?: [Point, Point]): Room => ({
  id, code: id, name: { en: id, ar: id }, category: 'office', polygon, geometryStatus: 'candidate', centroid: [0, 0],
  ...(opening ? { doorOpening: { segment: opening, geometryStatus: 'candidate', provenance: [] } } : {}),
}) as unknown as Room;
// Block with its door on the bottom (south, y = 60) edge of the plan; corridor lies below.
const box: Point[] = [[0, 0], [100, 0], [100, 60], [0, 60]];
const south: [Point, Point] = [[30, 60], [60, 60]];

describe('buildDoorLeaves', () => {
  it('makes a double door: two half-span leaves hinged at the outer ends, swung outward 30 degrees symmetrically', () => {
    const leaves = buildDoorLeaves([room('A', box, south)]);
    expect(leaves).toHaveLength(2);
    expect(leaves.map(l => l.side)).toEqual([0, 1]);
    const [a, b] = [...leaves].sort((l, r) => l.hinge[0] - r.hinge[0]); // west leaf, east leaf (which one is side 0 follows the notch order)
    expect(leaves.every(l => l.id === 'A' && l.swing === 'outward' && l.angle === DOOR_SWING_DEGREES)).toBe(true);
    expect(a.width + b.width).toBeCloseTo(30, 9);                 // half widths sum to the cut span
    expect(a.width).toBeCloseTo(15, 9); expect(b.width).toBeCloseTo(15, 9);
    expect(a.height).toBeCloseTo(BLOCK_HEIGHT * DOOR_LEAF_HEIGHT_RATIO, 9);
    expect(a.hinge[0]).toBeCloseTo(30, 9); expect(b.hinge[0]).toBeCloseTo(60, 9); // outer ends of the opening
    expect(a.hinge[1]).toBeCloseTo(b.hinge[1], 9);
    // mirror symmetry about the opening centre x = 45
    expect(45 - a.free[0]).toBeCloseTo(b.free[0] - 45, 9);
    expect(a.free[1]).toBeCloseTo(b.free[1], 9);
    for (const l of leaves) {
      expect(l.free[1]).toBeGreaterThan(l.hinge[1]);               // free end is out in the corridor (y > 60)
      expect(Math.hypot(l.free[0] - l.hinge[0], l.free[1] - l.hinge[1])).toBeCloseTo(15, 9);
      expect(Math.atan2(l.free[1] - l.hinge[1], Math.abs(l.free[0] - l.hinge[0])) * 180 / Math.PI).toBeCloseTo(DOOR_SWING_DEGREES, 6);
    }
  });

  it('uses the clamped span the notch actually cut, not the raw opening length', () => {
    const wide: [Point, Point] = [[-20, 60], [60, 60]]; // runs past the corner; the notch is clamped to the edge
    const leaves = buildDoorLeaves([room('A', box, wide)]);
    const notch = roomDoorNotch(room('A', box, wide))!;
    expect(leaves[0].width + leaves[1].width).toBeCloseTo(Math.hypot(notch.p2[0] - notch.p1[0], notch.p2[1] - notch.p1[1]), 9);
    expect(leaves[0].width + leaves[1].width).toBeCloseTo(60, 9);
  });

  it('swings both leaves inward when a block stands in the corridor, and closes both when inward collides too', () => {
    const neighbour = room('N', [[0, 61], [100, 61], [100, 90], [0, 90]]);
    const inward = buildDoorLeaves([room('A', box, [[30, 60], [34, 60]]), neighbour]).filter(l => l.id === 'A');
    expect(inward.map(l => l.swing)).toEqual(['inward', 'inward']); // narrow door: each inward free end stays inside the 10 deep notch
    const wideSpan: [Point, Point] = [[20, 60], [70, 60]]; // 50 wide: each 25 long leaf swung inward reaches 12.5 deep, past the 10 deep notch
    const closed = buildDoorLeaves([room('A', box, wideSpan), neighbour]).filter(l => l.id === 'A');
    expect(closed.map(l => l.swing)).toEqual(['closed', 'closed']);
    expect(closed.map(l => l.angle)).toEqual([0, 0]);
    expect(closed[0].width + closed[1].width).toBeCloseTo(50, 9);
    expect(closed.every(l => l.corners.every(([, y]) => y >= 60 - 1e-9 && y <= 60 + 1.75 + 1e-9))).toBe(true);
  });

  it('makes no leaf for rooms without a notch', () => {
    expect(buildDoorLeaves([room('A', box)])).toHaveLength(0);
    expect(buildDoorLeaves([room('A', box, [[30, 20], [60, 20]])])).toHaveLength(0); // opening not on an edge
  });
});

describe('geometry helpers', () => {
  it('overlapArea measures the shared area and is 0 for disjoint or touching shapes', () => {
    expect(overlapArea(box, leafQuad([10, 50], [1, 0], 20, 4))).toBeCloseTo(80, 9);
    expect(overlapArea(box, leafQuad([10, 70], [1, 0], 20, 4))).toBe(0);
    expect(overlapArea(box, leafQuad([10, 62], [1, 0], 20, 4))).toBe(0);
  });

  it('leafMatrices scales a unit box to leaf size and orients it along the leaf', () => {
    const [leaf] = buildDoorLeaves([room('A', box, south)]);
    const m = leafMatrices([leaf], [0, 0], .02, 100);
    expect(leafMatrices(buildDoorLeaves([room('A', box, south)]), [0, 0], .02, 100)).toHaveLength(32);
    expect(Math.hypot(m[0], m[2])).toBeCloseTo(leaf.width / 100, 6);
    expect(m[5]).toBeCloseTo(leaf.height, 6);
    expect(m[13]).toBeCloseTo(.02 + leaf.height / 2, 6);
    expect(m[12]).toBeCloseTo((leaf.hinge[0] + leaf.free[0]) / 2 / 100, 6);
  });
});

describe('real floors', () => {
  it.each([['GF', gf, 36], ['01', f1, 39], ['02', f2, 17]] as const)('floor %s: one double door (2 leaves) per notch', (_id, data, count) => {
    const rooms = data.rooms as unknown as Room[];
    const leaves = buildDoorLeaves(rooms, ((data as unknown as { mapFeatures?: MapFeature[] }).mapFeatures ?? []));
    expect(leaves).toHaveLength(count * 2);
    expect(leaves.map(l => l.id).sort()).toEqual(rooms.filter(r => roomDoorNotch(r)).flatMap(r => [r.id, r.id]).sort());
  });
});
