// Verifies the reviewed floor counts, geometry sharing and plan dimensions of the rendered box.
import { expect, it } from 'vitest';
import { Matrix4, Vector3 } from 'three';
import { columns as gf } from '../../data/buildings/B03/GF.columns.json';
import { columns as first } from '../../data/buildings/B03/01.columns.json';
import { columns as second } from '../../data/buildings/B03/02.columns.json';
import { BLOCK_HEIGHT } from '../../apps/web/components/blockFootprint';
import { createColumnInstances } from '../../apps/web/components/map-render/columnModel';

it('instantiates all four reviewed GF columns and skips floors without qualifying symbols', () => {
  const batch = createColumnInstances(gf, [2200, 1275])!;
  expect(gf).toHaveLength(4);
  expect(batch.count).toBe(gf.length);
  expect(first).toHaveLength(0);
  expect(second).toHaveLength(0);
  expect(createColumnInstances(first, [0, 0])).toBeNull();
  expect(createColumnInstances(second, [0, 0])).toBeNull();
  batch.dispose();
});

it('reuses one 12-triangle box and material and preserves the source footprint', () => {
  const a = createColumnInstances(gf, [2200, 1275])!;
  const b = createColumnInstances(gf, [0, 0])!;
  expect(a.geometry).toBe(b.geometry);
  expect(a.material).toBe(b.material);
  expect(a.geometry.index!.count / 3).toBe(12);
  const matrix = new Matrix4();
  a.getMatrixAt(1, matrix);
  const origin = new Vector3(0, -.5, 0).applyMatrix4(matrix);
  const top = new Vector3(0, .5, 0).applyMatrix4(matrix);
  const edge = new Vector3(.5, -.5, 0).applyMatrix4(matrix);
  expect(origin.x).toBeCloseTo((gf[1].centre[0] - 2200) / 100);
  expect(origin.z).toBeCloseTo((gf[1].centre[1] - 1275) / 100);
  expect(origin.y).toBeCloseTo(0);
  expect(top.y).toBeCloseTo(BLOCK_HEIGHT);
  expect(edge.distanceTo(origin)).toBeCloseTo(gf[1].size[0] / 200);
  expect(Math.atan2(edge.z - origin.z, edge.x - origin.x) * 180 / Math.PI).toBeCloseTo(gf[1].rotation);
  a.dispose();
  b.dispose();
});
