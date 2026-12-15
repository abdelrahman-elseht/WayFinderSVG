// Checks source edge coverage, floor transforms, and the open atrium ends in the decorative geometry.
import { expect, it } from 'vitest';
import type { BufferGeometry } from 'three';
import firstFloor from '../../data/buildings/B03/01.void.json';
import { buildVoidRailingGeometry } from '../../apps/web/components/map-render/voidRailingModel';

const centre: [number, number] = [100, 200];
const expectedXZ = ([x, y]: readonly number[]) => [(x - centre[0]) / 100, (y - centre[1]) / 100];

function expectPanels(geometry: BufferGeometry, edges: [readonly number[], readonly number[]][]) {
  const position = geometry.getAttribute('position');
  expect(geometry.index!.count / 3).toBe(edges.length * 2);
  expect(position.count).toBe(edges.length * 4);
  edges.forEach(([a, b], i) => {
    [a, b, b, a].forEach((point, j) => {
      const [x, z] = expectedXZ(point);
      expect(position.getX(i * 4 + j)).toBeCloseTo(x, 5);
      expect(position.getY(i * 4 + j)).toBeCloseTo(j < 2 ? 0 : .11, 5);
      expect(position.getZ(i * 4 + j)).toBeCloseTo(z, 5);
    });
  });
}

function metalCenters(geometry: BufferGeometry) {
  const position = geometry.getAttribute('position');
  // Each merged box has 24 vertices, symmetric about its centre.
  return Array.from({ length: position.count / 24 }, (_, box) => {
    let x = 0, y = 0, z = 0;
    for (let i = box * 24; i < (box + 1) * 24; i++) {
      x += position.getX(i) / 24;
      y += position.getY(i) / 24;
      z += position.getZ(i) / 24;
    }
    return { x, y, z };
  });
}

function expectPost(geometry: BufferGeometry, point: readonly number[]) {
  const [x, z] = expectedXZ(point);
  expect(metalCenters(geometry).some(post => post.y < .08 &&
    Math.hypot(post.x - x, post.z - z) < .00001)).toBe(true);
}

it('closes a normal polygon and places constant-height panels and evenly spaced posts', () => {
  const polygon = [[100, 200], [156, 200], [156, 228], [100, 228]];
  const result = buildVoidRailingGeometry({ floorId: '02', voids: [{ id: 'square', polygon }] }, centre)!;
  expectPanels(result.glass, polygon.map((point, i) => [point, polygon[(i + 1) % polygon.length]]));
  for (const point of [...polygon, [128, 200], [128, 228]]) expectPost(result.metal, point);
  expect(result.metal.index!.count / 3).toBe(120);
});

it('omits the two source-data openings from both batches and keeps the run ends', () => {
  const { polygon, openEdges } = firstFloor.voids[0];
  expect(polygon).toHaveLength(56);
  expect(openEdges).toEqual([0, 8]);
  const edges = polygon.map((point, i): [number[], number[]] => [point, polygon[(i + 1) % polygon.length]]);
  const closed = edges.filter((_, i) => !openEdges.includes(i));
  const result = buildVoidRailingGeometry(firstFloor, centre)!;
  expectPanels(result.glass, closed);
  const rails = metalCenters(result.metal).filter(part => part.y > .08);
  expect(rails).toHaveLength(closed.length);
  closed.forEach(([a, b], i) => {
    const [x, z] = expectedXZ([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
    expect(rails[i].x).toBeCloseTo(x, 5);
    expect(rails[i].z).toBeCloseTo(z, 5);
  });
  for (const i of openEdges) for (const point of edges[i]) expectPost(result.metal, point);
  expect(result.glass.index!.count / 3 + result.metal.index!.count / 3).toBeLessThan(1700);
});

it('ignores invalid indices and does not place posts inside adjacent openings', () => {
  const polygon = [[100, 200], [128, 200], [128, 228], [100, 228]];
  const result = buildVoidRailingGeometry({
    floorId: '02', voids: [{ id: 'square', polygon, openEdges: [-1, 0, 1, 1, 1.5, 4] }],
  }, centre)!;
  expectPanels(result.glass, [[polygon[2], polygon[3]], [polygon[3], polygon[0]]]);
  expectPost(result.metal, polygon[0]);
  expectPost(result.metal, polygon[2]);
  expect(result.metal.index!.count / 3).toBe(60);
});

it('produces no geometry for a file with no voids', () => {
  expect(buildVoidRailingGeometry({ floorId: '01', voids: [] }, centre)).toBeNull();
});
