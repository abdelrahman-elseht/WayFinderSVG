// @vitest-environment jsdom
// Owns: DoorLeaves checks without a GPU: one InstancedMesh with two instances (leaves) per notch, click selects the room, 0 invalidate() over 2 s idle, disposal.
import { act } from 'react';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot, extend, type Catalogue, type RootState, type RootStore } from '@react-three/fiber';
import * as THREE from 'three';
import { DoorLeaves } from '../../apps/web/components/map-render/DoorLeaves';
import { mapPalette, highContrastMapPalette } from '../../apps/web/components/palette';
import { roomDoorNotch } from '../../apps/web/components/blockFootprint';
import ground from '../../data/buildings/B03/GF.json';
import type { MapFeature, Room } from '@wayfinding/map-engine';

extend(createRequire(import.meta.url)('three') as Catalogue);
let root: ReturnType<typeof createRoot>; let store: RootStore; let state: RootState;
const rooms = ground.rooms as unknown as Room[]; const features = (ground as { mapFeatures?: unknown }).mapFeatures as MapFeature[];

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  root = createRoot(document.createElement('canvas'));
  await root.configure({ frameloop: 'never', orthographic: true, size: { width: 800, height: 600, top: 0, left: 0 }, camera: { position: [5, 30, 22], zoom: 35 },
    gl: { render: vi.fn(), setSize: vi.fn(), setPixelRatio: vi.fn() } as unknown as THREE.WebGLRenderer });
});
afterEach(async () => { await act(async () => root.unmount()); vi.unstubAllGlobals(); });
const frame = (delta: number) => act(() => state.internal.subscribers.forEach(s => s.ref.current(state, delta)));
const mount = async (onSelect = vi.fn(), forcedColors = false, selectedId: string | null = null) => {
  await act(async () => { store = root.render(null); });
  const invalidate = vi.fn<RootState['invalidate']>();
  await act(async () => { store.setState({ invalidate: invalidate as RootState['invalidate'], frameloop: 'demand' }); });
  await act(async () => { state = root.render(<DoorLeaves rooms={rooms} features={features} center={[2200, 1275]} forcedColors={forcedColors} selectedId={selectedId} onSelect={onSelect} />).getState(); });
  state = store.getState();
  return { invalidate, onSelect };
};
const doorMesh = () => state.scene.getObjectByName('door-leaves') as THREE.InstancedMesh;

describe('DoorLeaves', () => {
  const instanceHex = (i: number) => { const c = new THREE.Color().fromBufferAttribute(doorMesh().instanceColor!, i); return c.getHexString(); };
  it('is one InstancedMesh with 72 GF instances (36 double doors) in the door token colour', async () => {
    await mount();
    expect(doorMesh().isInstancedMesh).toBe(true);
    expect(doorMesh().count).toBe(72);
    expect(state.scene.children.filter(o => o.name === 'door-leaves')).toHaveLength(1);
    expect(instanceHex(0)).toBe(new THREE.Color(mapPalette.door).getHexString());
    expect(instanceHex(71)).toBe(new THREE.Color(mapPalette.door).getHexString());
  });
  it('uses the high-contrast door colour in forced-colors mode, even for the selected room', async () => {
    await mount(vi.fn(), true, rooms[0].id);
    expect(instanceHex(0)).toBe(new THREE.Color(highContrastMapPalette.door).getHexString());
  });
  it('lightens only the two leaves of the selected room, with no extra mesh', async () => {
    const id = rooms.find(r => roomDoorNotch(r))!.id;
    await mount(vi.fn(), false, id);
    const light = new THREE.Color(mapPalette.doorSelected).getHexString(), base = new THREE.Color(mapPalette.door).getHexString();
    const hexes = Array.from({ length: 72 }, (_, i) => instanceHex(i));
    expect(hexes.filter(h => h === light)).toHaveLength(2);
    expect(hexes.filter(h => h === base)).toHaveLength(70);
    expect(state.scene.children.filter(o => o.name === 'door-leaves')).toHaveLength(1);
  });
  it('selects the same room from either leaf of a door', async () => {
    const { onSelect } = await mount();
    const props = (doorMesh() as unknown as { __r3f: { props: { onClick: (e: unknown) => void } } }).__r3f.props;
    const stop = vi.fn();
    props.onClick({ instanceId: 0, stopPropagation: stop });
    props.onClick({ instanceId: 1, stopPropagation: stop });
    expect(onSelect).toHaveBeenCalledTimes(2);
    expect(rooms.some(r => r.id === onSelect.mock.calls[0][0])).toBe(true);
    expect(onSelect.mock.calls[1][0]).toBe(onSelect.mock.calls[0][0]);
    expect(stop).toHaveBeenCalledTimes(2);
  });
  it('makes 0 invalidate() calls over 2 s of idle (demand) frames', async () => {
    const { invalidate } = await mount();
    invalidate.mockClear();
    for (let i = 0; i < 120; i++) frame(1 / 60);
    if (process.env.DOOR_IDLE_OUT) fs.writeFileSync(process.env.DOOR_IDLE_OUT, JSON.stringify({ frames: 120, seconds: 2, frameloop: 'demand', invalidateCalls: invalidate.mock.calls.length }));
    expect(invalidate.mock.calls.length).toBe(0);
  });
  it('disposes the mesh material on unmount', async () => {
    await mount();
    const material = doorMesh().material as THREE.Material; const dispose = vi.spyOn(material, 'dispose');
    await act(async () => { root.render(null); });
    expect(dispose).toHaveBeenCalled();
  });
});
