// @vitest-environment jsdom
// Owns: roof-name wiring: which blocks get a name (corridor policy, CMS sticker labels, language), the RoofNames mesh
// (never raycast, hidden in forced-colors, ink follows selection, GPU resources disposed on unmount). Text fitting itself is
// covered in tests/unit/roof-text-layout.test.ts; the real canvas atlas needs a browser (artifacts/perf/roof-names-2026-12-13).
import { act } from 'react';
import { createRequire } from 'node:module';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot, extend, type Catalogue, type RootState, type RootStore } from '@react-three/fiber';
import * as THREE from 'three';
import type { Room, RoomContent } from '@wayfinding/map-engine';
import { roofNameBlocks, stickerLabelsFor } from '../../apps/web/components/map-render/labelModel';
import { roomBlock } from '../../apps/web/components/mapBlocks';
import ground from '../../data/buildings/B03/GF.json';
import first from '../../data/buildings/B03/01.json';

const built = vi.hoisted(() => ({ calls: [] as { texts: string[]; tiers: number }[], models: [] as { setInk: ReturnType<typeof vi.fn>; dispose: ReturnType<typeof vi.fn>; geometry: unknown }[] }));
vi.mock('../../apps/web/components/map-render/roofNamesModel', async () => {
  const THREE = await import('three');
  return {
    createCanvasMeasure: () => ({ measure: (text: string) => ({ width: text.length * .55, ascent: .72, descent: .2 }), context: {} }),
    buildRoofNamesModel: (tiers: { lines: { text: string }[] }[][]) => {
      built.calls.push({ texts: tiers[0].flatMap(layout => layout.lines.map(line => line.text)), tiers: tiers.length });
      const model = { geometry: new THREE.BufferGeometry(), material: new THREE.MeshBasicMaterial(), texture: new THREE.Texture(), tierRanges: tiers.map(() => ({ start: 0, count: 6 })), setInk: vi.fn(), turn: vi.fn(() => false), dispose: vi.fn(), stats: { quads: 0, atlasWidth: 0, atlasHeight: 0, atlasBytes: 0, strings: 0 } };
      built.models.push(model); return model;
    },
  };
});
import { RoofNames } from '../../apps/web/components/map-render/RoofNames';
import { roomName } from '../../apps/web/lib/display-name';

const corridors = ['B03-GF-G-02', 'B03-GF-G-03', 'B03-GF-G-04', 'B03-01-F-01', 'B03-01-F-02', 'B03-01-F-03', 'B03-01-F-04', 'B03-01-F-05', 'B03-01-F-06', 'B03-01-F-49'];
const rooms = [...ground.rooms, ...first.rooms] as unknown as Room[];
const blocksOf = (list: Room[]) => list.flatMap(room => { const block = roomBlock(room); return block ? [block] : []; });

describe('roof name blocks', () => {
  it.each(['en', 'ar'] as const)('carry every footprint block except the ten corridors, in %s', language => {
    const blocks = blocksOf(rooms); const named = roofNameBlocks(blocks, rooms, stickerLabelsFor(), language);
    expect(named.some(block => corridors.includes(block.id))).toBe(false);
    expect(named.length).toBe(blocks.filter(block => !corridors.includes(block.id)).length);
    for (const block of named) { const room = rooms.find(item => item.id === block.id)!; expect(block.name).toBe(roomName(room, language)); expect(block.code).toBe(room.code); expect(block.dir).toBe(language === 'ar' ? 'rtl' : 'ltr'); }
  });
  it('writes every room name through the one formatter (D061): VIP, IT, AV, Stairs N, Title Case', () => {
    const blocks = blocksOf(rooms); const named = roofNameBlocks(blocks, rooms, stickerLabelsFor(), 'en');
    const nameOf = (code: string) => named.find(block => block.code === code)?.name;
    expect(nameOf('G-07')).toBe('VIP Salon'); expect(nameOf('G-44')).toBe('AV Control Room'); expect(nameOf('G-49')).toBe('HVAC Cabinet');
    expect(nameOf('G-51')).toBe('IT Room'); expect(nameOf('F-56')).toBe('IT Room'); expect(nameOf('F-17')).toBe('Stairs 3'); expect(nameOf('G-23')).toBe('Stairs 2');
    expect(nameOf('G-45')).toBe('Physical Disability'); expect(nameOf('F-11')).toBe('Bionics and Rehabilitation Lab'); expect(nameOf('F-31')).toBe('Library');
    expect(named.some(block => /^[A-Z ]+$/.test(block.name) && block.name.length > 3 && !['VIP', 'IT'].includes(block.name))).toBe(false);
    const arabic = roofNameBlocks(blocks, rooms, stickerLabelsFor(), 'ar'); expect(arabic.find(block => block.code === 'G-07')?.name).toBe(rooms.find(room => room.code === 'G-07')!.name.ar);
  });
  it('shows a sticker label typed in the CMS exactly as typed', () => {
    const room = rooms.find(item => roomBlock(item) && !corridors.includes(item.id))! as Room;
    const content = { id: room.contentRef, presentation: { stickerLabel: { en: 'sTAIRS vip', ar: '' } } } as RoomContent;
    expect(roofNameBlocks([roomBlock(room, content)!], [room], stickerLabelsFor([content]), 'en')[0].name).toBe('sTAIRS vip');
  });
  it('prefers a CMS sticker label and keeps the roof colour', () => {
    const room = rooms.find(item => roomBlock(item) && !corridors.includes(item.id))! as Room;
    const content = { id: room.contentRef, presentation: { stickerLabel: { en: ' CMS display name ', ar: 'اسم' }, blockColor: '#123456' } } as RoomContent;
    const [named] = roofNameBlocks([roomBlock(room, content)!], [room], stickerLabelsFor([content]), 'en');
    expect(named.name).toBe('CMS display name'); expect(named.color).toBe('#123456');
  });
});

extend(createRequire(import.meta.url)('three') as Catalogue);
let root: ReturnType<typeof createRoot>; let store: RootStore;
beforeEach(async () => {
  built.calls.length = 0; built.models.length = 0;
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  root = createRoot(document.createElement('canvas'));
  await root.configure({ frameloop: 'never', orthographic: true, size: { width: 1496, height: 733, top: 0, left: 0 }, camera: { position: [5, 30, 22], zoom: 37.5 }, gl: { render: vi.fn(), setSize: vi.fn(), setPixelRatio: vi.fn(), domElement: document.createElement('canvas') } as unknown as THREE.WebGLRenderer });
});
afterEach(async () => { await act(async () => root.unmount()); vi.unstubAllGlobals(); });

const gfBlocks = (language: 'en' | 'ar') => roofNameBlocks(blocksOf(ground.rooms as unknown as Room[]), ground.rooms as unknown as Room[], stickerLabelsFor(), language);
const center: [number, number] = [2200, 1275];
const mount = async (props: Partial<Parameters<typeof RoofNames>[0]> = {}) => {
  const hover = { current: { set: () => {} } };
  const element = (extra: Partial<Parameters<typeof RoofNames>[0]>) => <RoofNames blocks={gfBlocks('en')} floorId="GF" language="en" center={center} selectedId={null} forcedColors={false} refPx={37.5} hover={hover} {...props} {...extra} />;
  await act(async () => { store = root.render(element({})); });
  return { rerender: (extra: Partial<Parameters<typeof RoofNames>[0]>) => act(async () => { store = root.render(element(extra)); }), state: () => (store as RootStore).getState() as RootState };
};
const roofMesh = (scene: THREE.Scene) => scene.children.find(child => (child as THREE.Mesh).isMesh && (child as THREE.Mesh).renderOrder === 6) as THREE.Mesh | undefined;

describe('RoofNames', () => {
  it('adds one merged mesh that is never raycast', async () => {
    const view = await mount();
    const mesh = roofMesh(view.state().scene)!;
    expect(mesh).toBeTruthy();
    const hits: THREE.Intersection[] = [];
    mesh.raycast(new THREE.Raycaster(), hits);
    expect(hits).toHaveLength(0);
    expect(built.calls[0].tiers).toBe(1);
  });

  it('draws nothing in forced-colors mode', async () => {
    const view = await mount({ forcedColors: true });
    expect(roofMesh(view.state().scene)).toBeUndefined();
    expect(built.calls).toHaveLength(0);
  });

  it('rebuilds with Arabic text on language change and disposes the previous model', async () => {
    const view = await mount();
    const english = built.models[0];
    await view.rerender({ language: 'ar', blocks: gfBlocks('ar') });
    expect(built.calls.at(-1)!.texts.some(text => /[\u0600-\u06FF]/.test(text))).toBe(true);
    expect(english.dispose).toHaveBeenCalled();
  });

  it('switches the selected roof to light ink and releases GPU resources on unmount', async () => {
    const view = await mount({ selectedId: 'B03-GF-G-05' });
    const model = built.models.at(-1)!;
    expect(model.setInk).toHaveBeenCalledWith('B03-GF-G-05', '#FFFFFF');
    await act(async () => root.unmount());
    expect(model.dispose).toHaveBeenCalled();
    void view;
  });
});
