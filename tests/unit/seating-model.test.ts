// Verifies the shared model budget and the dimensions and orientation of the rendered instances.
import { describe, expect, it } from 'vitest';
import { Matrix4, Vector3 } from 'three';
import { createSofaInstances, sofaModel } from '../../apps/web/components/map-render/seatingModel';

describe('GF sofa model', () => {
  it('shares one geometry and one material across meshes within the triangle budget', () => {
    const a = createSofaInstances([{ centre: [0, 0], rotation: 0 }], [0, 0]);
    const b = createSofaInstances([{ centre: [1, 1], rotation: 0 }, { centre: [2, 2], rotation: 180 }], [0, 0]);
    expect(a.geometry).toBe(b.geometry);
    expect(a.geometry).toBe(sofaModel().geometry);
    expect(a.material).toBe(b.material);
    expect(a.count).toBe(1);
    expect(b.count).toBe(2);
    const triangles = a.geometry.getAttribute('position').count / 3;
    expect(triangles).toBeGreaterThan(0);
    expect(triangles).toBeLessThanOrEqual(300);
    expect(sofaModel().material.map).toBeNull();
    a.dispose();
    b.dispose();
  });

  it('centres the 40 × 18 footprint and rotates the front east and west for a pair', () => {
    const mesh = createSofaInstances([{ centre: [2410, 1110], rotation: -90 }, { centre: [2435, 1124], rotation: 90 }], [2200, 1275]);
    const matrix = new Matrix4();
    mesh.getMatrixAt(0, matrix);
    const centre = new Vector3().setFromMatrixPosition(matrix);
    const front = new Vector3(0, 0, .5).applyMatrix4(matrix);
    const side = new Vector3(.5, 0, 0).applyMatrix4(matrix);
    expect(centre.x).toBeCloseTo(2.10);
    expect(centre.z).toBeCloseTo(-1.65);
    expect(front.x - centre.x).toBeCloseTo(.09);
    expect(side.z - centre.z).toBeCloseTo(-.20);
    mesh.getMatrixAt(1, matrix);
    expect(new Vector3(0, 0, 1).transformDirection(matrix).x).toBeCloseTo(-1);
    mesh.dispose();
  });
});
