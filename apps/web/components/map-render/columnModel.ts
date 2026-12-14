// Owns the shared concrete box and its instanced transforms in the floor scene.
import { BoxGeometry, InstancedMesh, MeshStandardMaterial, Object3D } from 'three';
import type { Point } from '@wayfinding/map-engine';
import { BLOCK_HEIGHT } from '../blockFootprint';

type Column = { centre: readonly number[]; size: readonly number[]; rotation: number };
let shared: { geometry: BoxGeometry; material: MeshStandardMaterial } | undefined;

export function createColumnInstances(columns: readonly Column[], centre: Point) {
  if (!columns.length) return null;
  shared ??= { geometry: new BoxGeometry(1, 1, 1), material: new MeshStandardMaterial({ roughness: .93 }) };
  const mesh = new InstancedMesh(shared.geometry, shared.material, columns.length);
  mesh.name = 'freestanding-columns';
  const instance = new Object3D();
  for (const [i, column] of columns.entries()) {
    const { centre: [x, y], size: [width, depth], rotation } = column;
    instance.position.set((x - centre[0]) / 100, BLOCK_HEIGHT / 2, (y - centre[1]) / 100);
    instance.scale.set(width / 100, BLOCK_HEIGHT, depth / 100);
    instance.rotation.y = -rotation * Math.PI / 180;
    instance.updateMatrix();
    mesh.setMatrixAt(i, instance.matrix);
  }
  mesh.computeBoundingSphere();
  return mesh;
}
