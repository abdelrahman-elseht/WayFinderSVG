// @vitest-environment jsdom
import { useEffect, useMemo, useRef } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import type { Room, RoomContent } from '@wayfinding/map-engine';
import { MapLabelLayer } from '../../apps/web/components/map-render/MapLabelLayer';
import { MapLabelProjector } from '../../apps/web/components/map-render/MapLabelProjector';
import { LabelRegistry } from '../../apps/web/components/map-render/labelModel';
import ground from '../../data/buildings/B03/GF.json';
import first from '../../data/buildings/B03/01.json';

const frames = vi.hoisted(() => new Set<() => void>());
const camera = new THREE.OrthographicCamera(-400, 400, 300, -300, .1, 150);
camera.zoom = 25;
camera.position.set(5, 30, 22);
camera.lookAt(0, 0, 0);
camera.updateProjectionMatrix();
camera.updateMatrixWorld();
vi.mock('@react-three/fiber', () => ({
  useThree: () => ({ camera, size: { width: 800, height: 600 }, invalidate: () => {} }),
  useFrame: (callback: () => void) => useEffect(() => { frames.add(callback); return () => { frames.delete(callback); }; }, [callback]),
}));
afterEach(() => { cleanup(); frames.clear(); });

function Labels({ rooms, contents, language, selectedId, onSelect }: { rooms: Room[]; contents?: RoomContent[]; language: 'en' | 'ar'; selectedId: string | null; onSelect: (id: string) => void }) {
  const registry = useMemo(() => new LabelRegistry(), []);
  const visible = useRef<ReadonlySet<string>>(new Set());
  return <>
    <MapLabelProjector rooms={rooms} contents={contents} language={language} selectedId={selectedId} center={[0, 0]} registry={registry} visibleRef={visible} />
    <MapLabelLayer rooms={rooms} contents={contents} language={language} selectedId={selectedId} onSelect={onSelect} registry={registry} visibleRef={visible} host={document.body} />
  </>;
}

describe('single-layer map labels', () => {
  it.each(['en', 'ar'] as const)('omits all ten corridor labels, even when selected, but retains other labels in %s', language => {
    const rooms = [...ground.rooms, ...first.rooms] as Room[];
    const corridors = ['B03-GF-G-02', 'B03-GF-G-03', 'B03-GF-G-04', 'B03-01-F-01', 'B03-01-F-02', 'B03-01-F-03', 'B03-01-F-04', 'B03-01-F-05', 'B03-01-F-06', 'B03-01-F-49'];
    const original = rooms.map(room => room.id);
    const { rerender } = render(<Labels rooms={rooms} language={language} selectedId={null} onSelect={vi.fn()} />);
    for (const id of corridors) {
      expect(rooms.some(room => room.id === id)).toBe(true);
      rerender(<Labels rooms={rooms} language={language} selectedId={id} onSelect={vi.fn()} />);
      expect(screen.queryByRole('button', { name: `${rooms.find(room => room.id === id)!.name[language]}, ${rooms.find(room => room.id === id)!.code}`, hidden: true })).toBeNull();
    }
    expect(document.querySelectorAll('[data-map-label-layer] button')).toHaveLength(rooms.length - 10);
    for (const room of rooms.filter(room => !corridors.includes(room.id))) expect(screen.getByRole('button', { name: `${room.name[language]}, ${room.code}`, hidden: true })).toBeTruthy();
    expect(rooms.map(room => room.id)).toEqual(original);
  });

  it('positions labels from the frame loop and toggles compact markers without React state', () => {
    const source = ground.rooms.find(room => room.id === 'B03-GF-G-02') as Room;
    const near = { ...source, id: 'near-a', code: 'A', centroid: [0, 0] as [number, number] };
    const overlapping = { ...near, id: 'near-b', code: 'B' };
    const far = { ...near, id: 'far', code: 'C', centroid: [900, 900] as [number, number] };
    render(<Labels rooms={[near, overlapping, far]} language="en" selectedId={null} onSelect={vi.fn()} />);
    act(() => [...frames].forEach(callback => callback()));
    const wrapper = screen.getByRole('button', { name: `${near.name.en}, A` }).parentElement!.parentElement as HTMLElement;
    expect(wrapper.style.transform).toMatch(/^translate3d\(.*px,.*px,0\)$/);
    expect(wrapper.style.display).toBe('');
    expect(screen.getByRole('button', { name: `${near.name.en}, A` }).className).not.toContain('compact-marker');
    expect(screen.getByRole('button', { name: `${near.name.en}, B` }).className).toContain('compact-marker');
  });

  it('excludes selected corridors before collision priority while preserving CMS labels and selection', () => {
    const source = ground.rooms.find(room => room.id === 'B03-GF-G-02') as Room;
    const corridor = { ...source, centroid: [0, 0] as [number, number] };
    const other = { ...corridor, id: 'custom-non-corridor', contentRef: 'cms-label', code: 'ROOM' };
    const content = { id: 'cms-label', presentation: { stickerLabel: { en: 'CMS display name', ar: 'CMS Arabic' } } } as RoomContent;
    const onSelect = vi.fn();
    render(<Labels rooms={[corridor, other]} contents={[content]} language="en" selectedId={corridor.id} onSelect={onSelect} />);
    act(() => [...frames].forEach(callback => callback()));
    const button = screen.getByRole('button', { name: 'CMS display name, ROOM' });
    expect(button.className).not.toContain('compact-marker');
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(button.getAttribute('tabindex')).toBe('-1');
    fireEvent.click(button);
    expect(onSelect).toHaveBeenCalledWith(other.id);
  });
});
