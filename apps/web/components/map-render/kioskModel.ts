// Builds the shared kiosk mesh in drawing units. Local +Z is the screen side. Decoration only: it owns no route, node or origin.
import { BoxGeometry, Color, Float32BufferAttribute, InstancedMesh, MeshStandardMaterial, Object3D } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Point } from '@wayfinding/map-engine';
import placement from '@data/buildings/B03/GF.kiosk.json';

let shared: ReturnType<typeof buildModel> | undefined;

// Part sizes are the original 1x model. The footprint is scaled 2x (WIDE) to match the 40 x 24 placement; height is
// scaled less (TALL) so the top (about 0.59) stays below the 0.65 column height.
const WIDE = 2, TALL = 1.2;
const base = [
  { size: [placement.width / 100 / WIDE, .02, placement.depth / 100 / WIDE], at: [0, .01, 0], tilt: 0, colour: '#7C8B96' },
  { size: [.076, .25, .048], at: [0, .145, -.009], tilt: 0, colour: '#A8B5BE' },
  { size: [.16, .25, .026], at: [0, .365, 0], tilt: -.32, colour: '#AAB9C3' },
  { size: [.142, .224, .004], at: [0, .370, .014], tilt: -.32, colour: '#172739' },
] as const;
const parts = base.map(({ size, at, ...rest }) => ({
  ...rest,
  size: [size[0] * WIDE, size[1] * TALL, size[2] * WIDE],
  at: [at[0] * WIDE, at[1] * TALL, at[2] * WIDE],
}));

function buildModel() {
  const boxes = parts.map(({ size, at, colour, tilt }) => {
    const box = new BoxGeometry(size[0], size[1], size[2]);
    box.rotateX(tilt);
    box.translate(at[0], at[1], at[2]);
    const { r, g, b } = new Color(colour);
    box.setAttribute('color', new Float32BufferAttribute(
      Array.from({ length: box.attributes.position.count }, () => [r, g, b]).flat(), 3,
    ));
    return box;
  });
  const geometry = mergeGeometries(boxes)!;
  boxes.forEach(box => box.dispose());
  return { geometry, material: new MeshStandardMaterial({ vertexColors: true, roughness: .67 }) };
}

export function createKioskMesh(centre: Point) {
  const { geometry, material } = shared ??= buildModel();
  const mesh = new InstancedMesh(geometry, material, 1);
  mesh.name = 'gf-wayfinding-kiosk';
  const instance = new Object3D();
  instance.position.set((placement.centre[0] - centre[0]) / 100, .02, (placement.centre[1] - centre[1]) / 100);
  instance.rotation.y = -placement.rotation * Math.PI / 180;
  instance.updateMatrix();
  mesh.setMatrixAt(0, instance.matrix);
  return mesh;
}

export function setKioskContrast(mesh: InstancedMesh, frame?: string, screen?: string) {
  const colors = mesh.geometry.attributes.color;
  const verticesPerPart = colors.count / parts.length;
  parts.forEach(({ colour }, i) => {
    const { r, g, b } = new Color((i === parts.length - 1 ? screen : frame) ?? colour);
    for (let vertex = i * verticesPerPart; vertex < (i + 1) * verticesPerPart; vertex++) {
      colors.setXYZ(vertex, r, g, b);
    }
  });
  colors.needsUpdate = true;
}
