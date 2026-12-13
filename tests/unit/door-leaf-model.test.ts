// Covers apps/web/components/map-render/doorLeafModel.ts: hinge rule, leaf width = cut span, swing fallback, instance matrices, all floors.
import { describe, expect, it } from 'vitest';
import type { MapFeature, Point, Room } from '@wayfinding/map-engine';
import { DOOR_LEAF_HEIGHT_RATIO, DOOR_SWING_DEGREES, buildDoorLeaves, doorHingeIndex, leafMatrices, leafQuad, overlapArea } from '../../apps/web/components/map-render/doorLeafModel';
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

describe('doorHingeIndex', () => {
  it('puts the hinge on the left when facing into the block (y down plan)', () => {
    // Facing north (inward = (0,-1)): left is west, so the smaller-x end is the hinge.
    expect(doorHingeIndex([30, 60], [60, 60], [0, -1])).toBe(0);
    expect(doorHingeIndex([60, 60], [30, 60], [0, -1])).toBe(1);
    // Facing south (inward = (0,1)): left is east.
    expect(doorHingeIndex([30, 0], [60, 0], [0, 1])).toBe(1);
  });
});

describe('buildDoorLeaves', () => {
  it('makes one leaf as wide as the cut span, swung outward 30 degrees into a free corridor', () => {
    const leaves = buildDoorLeaves([room('A', box, south)]);
    expect(leaves).toHaveLength(1);
    const [leaf] = leaves;
    expect(leaf.swing).toBe('outward');
    expect(leaf.angle).toBe(DOOR_SWING_DEGREES);
    expect(leaf.width).toBeCloseTo(30, 9);
    expect(leaf.height).toBeCloseTo(BLOCK_HEIGHT * DOOR_LEAF_HEIGHT_RATIO, 9);
    expect(leaf.hinge[0]).toBeCloseTo(30, 9);                    // facing north, left = west end
    expect(leaf.free[1]).toBeGreaterThan(leaf.hinge[1]);          // free end is out in the corridor (y > 60)
    expect(Math.hypot(leaf.free[0] - leaf.hinge[0], leaf.free[1] - leaf.hinge[1])).toBeCloseTo(30, 9);
  });

  it('uses the clamped span the notch actually cut, not the raw opening length', () => {
    const wide: [Point, Point] = [[-20, 60], [60, 60]]; // runs past the corner; the notch is clamped to the edge
    const [leaf] = buildDoorLeaves([room('A', box, wide)]);
    const notch = roomDoorNotch(room('A', box, wide))!;
    expect(leaf.width).toBeCloseTo(Math.hypot(notch.p2[0] - notch.p1[0], notch.p2[1] - notch.p1[1]), 9);
    expect(leaf.width).toBeCloseTo(60, 9);
  });

  it('swings inward when a block stands in the corridor, and closes when both sides collide', () => {
    const neighbour = room('N', [[0, 61], [100, 61], [100, 90], [0, 90]]);
    const inward = buildDoorLeaves([room('A', box, [[30, 60], [34, 60]]), neighbour]);
    expect(inward[0].swing).toBe('inward');                       // narrow door: the inward free end stays inside the 10 deep notch
    const closed = buildDoorLeaves([room('A', box, south), neighbour]);
    expect(closed[0].swing).toBe('closed');                       // 30 wide: inward free end would be 15 deep, past the notch
    expect(closed[0].angle).toBe(0);
    expect(closed[0].corners.every(([, y]) => y >= 60 - 1e-9 && y <= 60 + 1.75 + 1e-9)).toBe(true);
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
    expect(Math.hypot(m[0], m[2])).toBeCloseTo(leaf.width / 100, 6);
    expect(m[5]).toBeCloseTo(leaf.height, 6);
    expect(m[13]).toBeCloseTo(.02 + leaf.height / 2, 6);
    expect(m[12]).toBeCloseTo((leaf.hinge[0] + leaf.free[0]) / 2 / 100, 6);
  });
});

describe('real floors', () => {
  it.each([['GF', gf, 36], ['01', f1, 39], ['02', f2, 17]] as const)('floor %s: one leaf per notch, none colliding', (_id, data, count) => {
    const rooms = data.rooms as unknown as Room[];
    const leaves = buildDoorLeaves(rooms, ((data as unknown as { mapFeatures?: MapFeature[] }).mapFeatures ?? []));
    expect(leaves).toHaveLength(count);
    expect(leaves.map(l => l.id).sort()).toEqual(rooms.filter(r => roomDoorNotch(r)).map(r => r.id).sort());
  });
});
