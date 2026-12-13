// Covers apps/web/components/blockFootprint.ts: notchFootprint geometry and the raised-only roomBlockFootprint rule.
import { describe, expect, it } from 'vitest';
import type { Point, Room } from '@wayfinding/map-engine';
import { BLOCK_HEIGHT, DOOR_NOTCH_DEPTH, notchFootprint, roomBlockFootprint, roomFootprint } from '../../apps/web/components/blockFootprint';

const area = (ring: Point[]) => ring.reduce((sum, p, i) => { const q = ring[(i + 1) % ring.length]; return sum + (p[0] * q[1] - q[0] * p[1]) / 2; }, 0);
const cross = (o: Point, a: Point, b: Point) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
function isSimple(ring: Point[]) {
  const n = ring.length;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const a = ring[i], b = ring[(i + 1) % n], c = ring[j], d = ring[(j + 1) % n];
    if (a === c || a === d || b === c || b === d || j === i + 1 || (i === 0 && j === n - 1)) continue;
    if (cross(c, d, a) * cross(c, d, b) < -1e-9 && cross(a, b, c) * cross(a, b, d) < -1e-9) return false;
  }
  return true;
}
// Clockwise on screen (y down): positive shoelace sum, like the source footprints.
const box: Point[] = [[0, 0], [100, 0], [100, 60], [0, 60]];
const flipped = [...box].reverse();

describe('notchFootprint', () => {
  it('cuts width x depth from the top edge, inward, adding four vertices', () => {
    const out = notchFootprint(box, [[30, 0], [50, 0]], 10);
    expect(out).toHaveLength(box.length + 4);
    expect(out).toEqual([[0, 0], [30, 0], [30, 10], [50, 10], [50, 0], [100, 0], [100, 60], [0, 60]]);
    expect(Math.abs(area(out))).toBeCloseTo(Math.abs(area(box)) - 20 * 10, 9);
    expect(isSimple(out)).toBe(true);
  });

  it('points the notch inward on every edge and for either winding', () => {
    for (const ring of [box, flipped]) {
      for (const [opening, inward] of [
        [[[30, 0], [50, 0]], [0, 1]], [[[100, 20], [100, 40]], [-1, 0]], [[[40, 60], [60, 60]], [0, -1]], [[[0, 20], [0, 40]], [1, 0]],
      ] as const) {
        const out = notchFootprint(ring, opening as unknown as [Point, Point], 10);
        const [a, b] = opening as unknown as [Point, Point];
        const mid: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        const deep = out.filter(p => Math.abs((p[0] - mid[0]) * inward[0] + (p[1] - mid[1]) * inward[1] - 10) < 1e-9);
        expect(deep, JSON.stringify(opening)).toHaveLength(2);
        expect(Math.abs(area(out))).toBeCloseTo(6000 - 200, 9);
        expect(isSimple(out)).toBe(true);
      }
    }
  });

  it('projects a slightly off-edge opening onto the edge and keeps the width', () => {
    const out = notchFootprint(box, [[30, 0.4], [50, -0.4]], 10);
    expect(Math.abs(area(out))).toBeCloseTo(6000 - 200, 9);
    expect(out.slice(1, 5)).toEqual([[30, 0], [30, 10], [50, 10], [50, 0]]);
  });

  it('clamps endpoints to the edge ends without duplicate vertices', () => {
    const wide = notchFootprint(box, [[-20, 0], [40, 0]], 10);
    expect(Math.abs(area(wide))).toBeCloseTo(6000 - 40 * 10, 9);
    expect(isSimple(wide)).toBe(true);
    expect(wide).toEqual([[0, 0], [0, 10], [40, 10], [40, 0], [100, 0], [100, 60], [0, 60]]);
    const whole = notchFootprint(box, [[-5, 0], [105, 0]], 10);
    expect(whole).toEqual([[0, 0], [0, 10], [100, 10], [100, 0], [100, 60], [0, 60]]);
  });

  it('keeps the L-shape simple and uses the nearest edge', () => {
    const ell: Point[] = [[0, 0], [100, 0], [100, 30], [40, 30], [40, 80], [0, 80]];
    const out = notchFootprint(ell, [[60, 30], [80, 30]], 10);
    expect(isSimple(out)).toBe(true);
    expect(out).toHaveLength(ell.length + 4);
    expect(Math.abs(area(out))).toBeCloseTo(Math.abs(area(ell)) - 200, 9);
  });

  it('pulls the span past door-frame jogs and thin slits so the result stays simple', () => {
    // A jog just inside the right end of the opening (like the frame details in the source contours).
    const jog: Point[] = [[0, 0], [40, 0], [41, 3], [43, 3], [43, 0], [100, 0], [100, 60], [0, 60]];
    const jogged = notchFootprint(jog, [[20, 0], [60, 0]], 10);
    expect(jogged).not.toBe(jog);
    expect(isSimple(jogged)).toBe(true);
    expect(jogged.every(p => p[1] >= 0)).toBe(true);
    // A thin slit rising from the far wall at x=51.5 reaches into the span: the longer side is kept.
    const slit: Point[] = [[0, 0], [100, 0], [100, 60], [52, 60], [51.5, 5], [51, 60], [0, 60]];
    const out = notchFootprint(slit, [[10, 0], [70, 0]], 10);
    expect(out).not.toBe(slit);
    expect(isSimple(out)).toBe(true);
    const cutXs = out.filter(p => p[1] === 10).map(p => p[0]);
    expect(cutXs).toHaveLength(2);
    expect(Math.max(...cutXs)).toBeLessThan(51.5);
  });

  it('returns the same polygon when nothing can be cut', () => {
    expect(notchFootprint(box, [[30, 20], [50, 20]], 10)).toBe(box);
    expect(notchFootprint(box, [[50, 0], [50, 0]], 10)).toBe(box);
    expect(notchFootprint(box, [[30, 0], [50, 0]], 0)).toBe(box);
    // A block thinner than the notch depth would self-intersect.
    const thin: Point[] = [[0, 0], [100, 0], [100, 6], [0, 6]];
    expect(notchFootprint(thin, [[30, 0], [50, 0]], 10)).toBe(thin);
  });
});

describe('roomBlockFootprint', () => {
  const room = (over: Partial<Room>) => ({ category: 'office', name: { en: 'Office', ar: '' }, polygon: box, doorOpening: { segment: [[30, 0], [50, 0]], geometryStatus: 'candidate', provenance: [] }, ...over }) as unknown as Room;
  it('notches raised rooms and stair rooms, not flat circulation or rooms without an opening', () => {
    expect(roomBlockFootprint(room({}))).toHaveLength(box.length + 4);
    expect(roomBlockFootprint(room({ category: 'circulation', name: { en: 'Stairs 4', ar: '' } }))).toHaveLength(box.length + 4);
    const flat = room({ category: 'circulation', name: { en: 'Corridor', ar: '' } });
    expect(roomBlockFootprint(flat)).toBe(box);
    const plain = room({ doorOpening: undefined });
    expect(roomBlockFootprint(plain)).toBe(roomFootprint(plain));
  });

  it('keeps the notch depth a single named design value', () => {
    expect(DOOR_NOTCH_DEPTH).toBe(10);
    expect(BLOCK_HEIGHT).toBe(.65);
  });
});
