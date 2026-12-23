// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import type { Floor, Point, Room, RoomContent } from '@wayfinding/map-engine';
import * as THREE from 'three';
import { VisitorPreview } from '../../apps/web/components/admin/studio/VisitorPreview';
import RoomBlockPreview, { roomPreviewFrame } from '../../apps/web/components/RoomBlockPreview';
import { CAMERA_OFFSET } from '../../apps/web/components/FloorMap';
import { roomBlock, roomFootprint } from '../../apps/web/components/mapBlocks';
import floor from '../../data/buildings/B03/GF.json';
import { mapRasterFor } from '../../apps/web/lib/map-raster';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const room = floor.rooms.find(item => item.polygon || item.displayFootprint) as Room;
const content: RoomContent = {
  id: room.contentRef, description: { en: 'Live room description', ar: 'وصف الغرفة' },
  placeholder: false, image: null, imageAlt: { en: 'Room photo', ar: 'صورة الغرفة' },
  signLanguageVideo: { url: '/media/room.webm', transcript: { en: 'Supplied recording', ar: 'تسجيل مقدم' } },
};

describe('the visitor card as the staff preview and the room block preview', () => {
  it('shows the unsaved photo and Arabic text on the visitor card, and nothing in it can be pressed', () => {
    render(<VisitorPreview room={room} content={{ ...content, image: '/media/draft.webp' }} floor={floor.floor as Floor} language="ar" />);
    const preview = screen.getByTestId('visitor-preview');
    expect(preview.querySelector('[dir=rtl]')).toBeTruthy();
    expect(preview.querySelector('img')!.getAttribute('src')).toBe('/media/draft.webp');
    expect(preview.textContent).toContain(content.description.ar);
    expect(preview.querySelector('h2')!.textContent).toBe(room.name.ar);
    expect(preview.hasAttribute('inert') || !!preview.querySelector('[inert]')).toBe(true);
  });

  it('uses truthful drawing fallbacks for missing footprints and unavailable WebGL', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const missing = { ...room, polygon: null, displayFootprint: undefined };
    const { rerender } = render(<RoomBlockPreview room={missing} content={content} colorGroups={[]} floor={floor.floor as Floor} language="en" />);
    expect(screen.getByText(/No source-derived footprint/)).toBeTruthy();
    expect(screen.getByRole('region').querySelector('canvas')).toBeNull();
    rerender(<RoomBlockPreview room={room} content={content} colorGroups={[]} floor={floor.floor as Floor} language="en" />);
    expect(screen.getByText(/3D preview unavailable without WebGL/)).toBeTruthy();
    expect(screen.getByRole('region').querySelector('svg image')?.getAttribute('href')).toBe(mapRasterFor(floor.floor.mapAsset)?.url ?? floor.floor.mapAsset);
  });

  it('fits every supplied room extrusion within the compact projected viewport', () => {
    const [x, z, width, depth] = floor.floor.viewBox;
    const center: Point = [x + width / 2, z + depth / 2];
    for (const sourceRoom of floor.rooms) {
      const block = roomBlock(sourceRoom as Room);
      if (!block) continue;
      const frame = roomPreviewFrame(block, center);
      const camera = new THREE.OrthographicCamera(-160, 160, 95, -95, .1, 150);
      camera.position.copy(CAMERA_OFFSET).add(frame.target);
      camera.lookAt(frame.target);
      camera.zoom = Math.min(320 / Math.max(frame.width * 1.25, .5), 190 / Math.max(frame.height * 1.45, .5));
      camera.updateProjectionMatrix(); camera.updateMatrixWorld();
      for (const [px, pz] of block.polygon) for (const height of [0, block.height + .027]) {
        const projected = new THREE.Vector3((px - center[0]) / 100, height, (pz - center[1]) / 100).project(camera);
        expect(Math.abs(projected.x), sourceRoom.code).toBeLessThan(.9);
        expect(Math.abs(projected.y), sourceRoom.code).toBeLessThan(.9);
      }
    }
  });

  it('frames source-backed G-07 geometry with finite positive dimensions', () => {
    const vipSalon = floor.rooms.find(item => item.code === 'G-07') as Room;
    const block = roomBlock(vipSalon);
    expect(block).not.toBeNull();
    // 57 source vertices; the door notch adds a few more.
    expect(roomFootprint(vipSalon)).toHaveLength(57);
    expect(block!.polygon.length).toBeGreaterThan(57);
    expect(block?.height).toBeGreaterThan(0);
    const [x, z, width, depth] = floor.floor.viewBox;
    const frame = roomPreviewFrame(block!, [x + width / 2, z + depth / 2]);
    expect(Number.isFinite(frame.width) && frame.width > 0).toBe(true);
    expect(Number.isFinite(frame.height) && frame.height > 0).toBe(true);
    expect(frame.target.toArray().every(Number.isFinite)).toBe(true);
  });
});
