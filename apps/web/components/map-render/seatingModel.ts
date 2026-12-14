// Owns the shared sofa geometry and the plan-to-scene transform for its instances.
import { BufferGeometry, Float32BufferAttribute, InstancedMesh, MeshStandardMaterial, Object3D } from 'three';
import type { Point } from '@wayfinding/map-engine';

// GF has no surveyed scale. Nearby door leaves are 14–18 drawing units wide.
export const SOFA_WIDTH = 40;
export const SOFA_DEPTH = 18;
export const SOFA_ROUTE_CLEARANCE = 4;

export type SofaPlacement = { centre: readonly number[]; rotation: number };
type Vertex = [number, number, number];
let shared: { geometry: BufferGeometry; material: MeshStandardMaterial } | undefined;

export function sofaModel() {
  if (shared) return shared;
  const positions: number[] = [];
  const colours: number[] = [];
  const triangle = (a: Vertex, b: Vertex, c: Vertex, shade: number) => {
    positions.push(...a, ...b, ...c);
    for (let i = 0; i < 9; i++) colours.push(shade);
  };
  // Three octagonal rings make a flat base and bevelled top with 44 triangles per part.
  function upholstery(x: number, z: number, width: number, depth: number, bottom: number, top: number, shade: number) {
    const ring = (y: number, inset: number): Vertex[] => {
      const a = width / 2 - inset, b = depth / 2 - inset, corner = Math.min(a, b, .047);
      return [[-a, -b + corner], [-a + corner, -b], [a - corner, -b], [a, -b + corner],
        [a, b - corner], [a - corner, b], [-a + corner, b], [-a, b - corner]]
        .map(([px, pz]) => [x + px, y, z + pz]);
    };
    const rings = [ring(bottom, 0), ring(top - .018, 0), ring(top, .018)];
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8;
      for (let r = 0; r < 2; r++) {
        const [low, high] = [rings[r], rings[r + 1]];
        triangle(low[i], high[i], low[j], shade);
        triangle(low[j], high[i], high[j], shade);
      }
    }
    for (let i = 1; i < 7; i++) {
      triangle(rings[0][0], rings[0][i], rings[0][i + 1], shade);
      triangle(rings[2][0], rings[2][i + 1], rings[2][i], shade);
    }
  }

  // Local +Z is the front. The six parts share vertex shading and a single material.
  upholstery(0, 0, .97, .95, 0, .18, .70);
  upholstery(0, -.36, 1, .28, .13, .43, .84);
  for (const side of [-1, 1]) {
    upholstery(side * .41, .08, .18, .84, .13, .33, .90);
    upholstery(side * .157, .08, .306, .57, .168, .235, 1);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colours, 3));
  geometry.computeVertexNormals();
  shared = { geometry, material: new MeshStandardMaterial({ vertexColors: true, roughness: .95 }) };
  return shared;
}

export function createSofaInstances(placements: readonly SofaPlacement[], centre: Point) {
  const { geometry, material } = sofaModel();
  const mesh = new InstancedMesh(geometry, material, placements.length);
  mesh.name = 'gf-decorative-sofas';
  const instance = new Object3D();
  instance.scale.set(SOFA_WIDTH / 100, SOFA_WIDTH / 100, SOFA_DEPTH / 100);
  placements.forEach(({ centre: [x, y], rotation }, i) => {
    instance.position.set((x - centre[0]) / 100, .02, (y - centre[1]) / 100);
    instance.rotation.y = -rotation * Math.PI / 180;
    instance.updateMatrix();
    mesh.setMatrixAt(i, instance.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  return mesh;
}
