// B03 instance coverage, containment, door orientation and GPU resource sharing across real floors.
import { describe, expect, it } from 'vitest';
import { Group, InstancedMesh, Matrix4, Vector3 } from 'three';
import type { FloorData, Point } from '@wayfinding/map-engine';
import { pointInPolygon } from '../../packages/map-engine/src/geometry';
import gf from '../../data/buildings/B03/GF.json';
import first from '../../data/buildings/B03/01.json';
import second from '../../data/buildings/B03/02.json';
import { installLandmarks } from '../../apps/web/components/map-render/landmarkInstances';
import { landmarkModels } from '../../apps/web/components/map-render/landmarkModels';
import { equipmentMatrix, restroomMatrix } from '../../apps/web/components/map-render/landmarkPlacement';
import { blockBatchLayoutFor } from '../../apps/web/components/map-render/blockBatchModel';
import { equipmentBlocksFor, roomBlocksFor } from '../../apps/web/components/map-render/sceneModel';
import { mapPalette } from '../../apps/web/components/palette';

const center: Point = [0,0];
const theme = { key: 'default', color: (s: string) => s, palette: mapPalette, inkInvert: false };
const plan = (matrix: Matrix4, x: number, z: number): Point => {
  const v = new Vector3(x,0,z).applyMatrix4(matrix);
  return [v.x*100,v.z*100];
};

// Floor 01: 4 toilets; the two changing rooms (F-12, F-13) carry no toilet icon (D056).
describe.each([[gf,4,5,2],[first,4,5,2],[second,2,2,0]] as const)('B03 landmark set %#', (raw, toilets, lifts, escalators) => {
  const data = raw as unknown as FloorData;
  const blocks = roomBlocksFor(data.rooms,undefined);
  it('reuses module geometry and materials and releases only the floor instances', () => {
    const parent = new Group();
    const dispose = installLandmarks(parent, { input: { ...data, language:'en' }, blocks, center, roofBlocks:[], refPx:50, forcedColors:true }, theme, () => {});
    const counts = { restroom:toilets, elevator:lifts, escalator:escalators };
    expect(parent.children).toHaveLength(escalators ? 3 : 2);
    for (const child of parent.children) {
      const mesh = child as InstancedMesh;
      const kind = mesh.name as keyof typeof counts;
      expect(mesh.isInstancedMesh).toBe(true);
      expect(mesh.count).toBe(counts[kind]);
      expect(mesh.geometry).toBe(landmarkModels[kind].geometry);
      expect(mesh.material).toBe(landmarkModels[kind].material);
      expect(mesh.geometry.index!.count/3).toBeLessThanOrEqual({restroom:64,elevator:400,escalator:800}[kind]);
      if (kind === 'restroom') expect(mesh.geometry.index!.count/3).toBe(38);
    }
    dispose();
    expect(parent.children).toHaveLength(0);
  });
  it('keeps the full insignia inside every notched or display-only roof', () => {
    const roofs = blocks.filter(b=>b.category==='restroom');
    expect(roofs).toHaveLength(toilets);
    for (const {polygon} of roofs) {
      const matrix = restroomMatrix(polygon,center,[]);
      expect(matrix.elements[0]).toBeGreaterThan(.1);
      for (let i=0; i<64; i++) {
        const t = i*Math.PI/32;
        expect(pointInPolygon(plan(matrix,.5*Math.cos(t),.5*Math.sin(t)),polygon)).toBe(true);
      }
    }
  });
  it('fits equipment inside its casing and removes plain raised boxes', () => {
    const features = data.mapFeatures!;
    const batch = blockBatchLayoutFor(equipmentBlocksFor(features),center);
    for (let i=1; i<batch.positions.length; i+=3) expect(batch.positions[i]).toBeLessThan(.05);
    for (const f of features) {
      const matrix = equipmentMatrix(f,center);
      for (const x of [-.5,.5]) for (const z of [-.5,.5]) expect(pointInPolygon(plan(matrix,x,z),f.polygon),f.id).toBe(true);
      if (f.kind==='escalator') expect(matrix.elements[10]).toBeGreaterThan(3.9);
      else {
        const door = plan(matrix,0,.5), rear = plan(matrix,0,-.5);
        // Source lobby/landing, including the east bank's graph approach on floor 01.
        const approaches = { GF:['G-31','G-53','G-53','G-09','G-09'], '01':['F-37','F-58','F-58'], '02':['S-04','S-04'] };
        const code = approaches[data.floor.id as keyof typeof approaches][Number(f.id.slice(-1))-1];
        const [x,y] = data.rooms.find(r=>r.code===code)?.centroid ?? [2511.093,1311.259];
        expect(Math.hypot(door[0]-x,door[1]-y)).toBeLessThan(Math.hypot(rear[0]-x,rear[1]-y));
      }
    }
  });
});

it('avoids a centered roof name', () => {
  const matrix = restroomMatrix([[0,0],[160,0],[160,80],[0,80]],center,[[[48,10],[112,10],[112,70],[48,70]]]);
  const [x] = plan(matrix,0,0);
  expect(Math.abs(x-80)).toBeGreaterThan(32+matrix.elements[0]*50);
});

it('spins each toilet picture about its own centre when the map is turned, and puts it back (D-academy-5)', () => {
  const data = gf as unknown as FloorData; const parent = new Group();
  const dispose = installLandmarks(parent, { input: { ...data, language:'en' }, blocks: roomBlocksFor(data.rooms,undefined), center, roofBlocks:[], refPx:50, forcedColors:true }, theme, () => {});
  const mesh = parent.children.find(child => child.name === 'restroom') as InstancedMesh;
  const before = new Matrix4(); const after = new Matrix4(); mesh.getMatrixAt(0, before);
  mesh.userData.turn(Math.PI / 2); mesh.getMatrixAt(0, after);
  expect(plan(after,0,0)[0]).toBeCloseTo(plan(before,0,0)[0], 3); expect(plan(after,0,0)[1]).toBeCloseTo(plan(before,0,0)[1], 3);
  // A quarter turn takes the picture's top (-z) to -x, the top of a screen seen from +x.
  expect(plan(after,0,-.5)[0]).toBeCloseTo(plan(before,-.5,0)[0], 3); expect(plan(after,0,-.5)[1]).toBeCloseTo(plan(before,-.5,0)[1], 3);
  mesh.userData.turn(0); mesh.getMatrixAt(0, after);
  after.elements.forEach((value, i) => expect(value).toBeCloseTo(before.elements[i], 5));
  dispose();
});
