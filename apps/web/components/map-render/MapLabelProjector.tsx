'use client';
// Owns: per-frame projection of map labels onto the DOM layer (transform, z-index) and the throttled overlap pass that
// toggles the compact-marker class. It writes DOM directly; React state is never touched per frame.
// Does not own: label markup (MapLabelLayer.tsx) or label eligibility (../map-label-policy.ts).
import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { Language, Point, Room, RoomContent } from '@wayfinding/map-engine';
import type { PlaybackPhase } from '../routePlayback';
import { shouldDisplayMapLabel } from '../map-label-policy';
import { LABEL_SCALE, labelAnchorY, roomLabelText, stickerLabelsFor, type LabelRegistry } from './labelModel';

const SELECTED_Z: [number, number] = [30, 20];
const DEFAULT_Z: [number, number] = [10, 0];

export function MapLabelProjector({ rooms, contents, language, selectedId, center, playbackPhase, registry, visibleRef }: {
  rooms: Room[]; contents?: RoomContent[]; language: Language; selectedId: string | null; center: Point; playbackPhase?: PlaybackPhase;
  registry: LabelRegistry; visibleRef: MutableRefObject<ReadonlySet<string>>;
}) {
  const { camera, size, invalidate } = useThree();
  const labelRooms = useMemo(() => rooms.filter(room => shouldDisplayMapLabel(room.id)), [rooms]);
  const rig = useMemo(() => {
    const count = labelRooms.length;
    return {
      world: new Float32Array(count * 3), screenX: new Float32Array(count), screenY: new Float32Array(count), widths: new Float32Array(count),
      order: new Int32Array(count), shown: new Uint8Array(count), applied: new Uint8Array(count).fill(2), transforms: new Array<string>(count).fill(''), zIndexes: new Array<string>(count).fill(''),
      occX: new Float32Array(count), occY: new Float32Array(count), occW: new Float32Array(count), positioned: new WeakSet<HTMLElement>(),
      camera: new Float64Array(11).fill(Number.NaN), registryVersion: -1, dirty: true, layoutAt: Number.NEGATIVE_INFINITY, vector: new THREE.Vector3(), cameraPosition: new THREE.Vector3(),
    };
  }, [labelRooms]);
  const stickers = useMemo(() => stickerLabelsFor(contents), [contents]);
  useMemo(() => {
    labelRooms.forEach((room, index) => {
      rig.world[index * 3] = (room.centroid[0] - center[0]) / LABEL_SCALE; rig.world[index * 3 + 1] = labelAnchorY(room); rig.world[index * 3 + 2] = (room.centroid[1] - center[1]) / LABEL_SCALE;
      rig.widths[index] = room.id === selectedId ? 210 : Math.max(52, roomLabelText(room, stickers, language).length * 7 + room.code.length * 7 + 38);
    });
    // Selected label first, so it wins overlaps; otherwise source order.
    let at = 0;
    labelRooms.forEach((room, index) => { if (room.id === selectedId) rig.order[at++] = index; });
    labelRooms.forEach((room, index) => { if (room.id !== selectedId) rig.order[at++] = index; });
    rig.registryVersion = -1; rig.dirty = true; rig.camera.fill(Number.NaN); rig.applied.fill(2);
  }, [rig, labelRooms, center, stickers, language, selectedId]);
  const sizeRef = useRef(size); sizeRef.current = size;
  useEffect(() => { rig.camera.fill(Number.NaN); rig.dirty = true; invalidate(); }, [rig, size.width, size.height, invalidate]);

  useFrame(() => {
    const ortho = camera as THREE.OrthographicCamera;
    const { width, height } = sizeRef.current;
    const q = camera.quaternion; const p = camera.position;
    const c = rig.camera;
    const moved = c[0] !== p.x || c[1] !== p.y || c[2] !== p.z || c[3] !== q.x || c[4] !== q.y || c[5] !== q.z || c[6] !== q.w || c[7] !== ortho.zoom || c[8] !== width || c[9] !== height;
    const mounted = rig.registryVersion !== registry.version;
    if (moved || mounted) {
      c[0] = p.x; c[1] = p.y; c[2] = p.z; c[3] = q.x; c[4] = q.y; c[5] = q.z; c[6] = q.w; c[7] = ortho.zoom; c[8] = width; c[9] = height;
      rig.registryVersion = registry.version; rig.dirty = true;
      camera.updateMatrixWorld();
      const far = ortho.far; const near = ortho.near;
      const halfW = width / 2; const halfH = height / 2;
      labelRooms.forEach((room, index) => {
        rig.vector.set(rig.world[index * 3], rig.world[index * 3 + 1], rig.world[index * 3 + 2]);
        rig.cameraPosition.copy(rig.vector).sub(camera.position);
        const distance = rig.cameraPosition.length();
        rig.vector.project(camera);
        const x = rig.vector.x * halfW + halfW; const y = -(rig.vector.y * halfH) + halfH;
        rig.screenX[index] = x; rig.screenY[index] = y;
        const entry = registry.entries.get(room.id);
        if (!entry) return;
        const transform = `translate3d(${x}px,${y}px,0)`;
        const style = entry.wrapper.style;
        if (rig.transforms[index] !== transform || !rig.positioned.has(entry.wrapper)) { rig.transforms[index] = transform; style.transform = transform; }
        const range = room.id === selectedId ? SELECTED_Z : DEFAULT_Z;
        const slope = (range[1] - range[0]) / (far - near);
        const z = `${Math.round(slope * distance + (range[1] - slope * far))}`;
        if (rig.zIndexes[index] !== z || !rig.positioned.has(entry.wrapper)) { rig.zIndexes[index] = z; style.zIndex = z; }
        if (!rig.positioned.has(entry.wrapper)) { rig.positioned.add(entry.wrapper); style.display = ''; }
      });
    }
    if (!rig.dirty) return;
    const interval = playbackPhase === 'playing' ? .2 : .12;
    const now = performance.now() / 1000;
    if (now - rig.layoutAt < interval) { invalidate(); return; }
    rig.layoutAt = now; rig.dirty = false;
    let occupied = 0;
    rig.shown.fill(0);
    for (let k = 0; k < rig.order.length; k++) {
      const index = rig.order[k]; const x = rig.screenX[index]; const y = rig.screenY[index]; const labelWidth = rig.widths[index];
      if (x < -labelWidth || x > width + labelWidth || y < -30 || y > height + 30) continue;
      let clear = true;
      for (let o = 0; o < occupied; o++) {
        if (Math.abs(rig.occX[o] - x) < (rig.occW[o] + labelWidth) / 2 + 5 && Math.abs(rig.occY[o] - y) < 32) { clear = false; break; }
      }
      if (clear) { rig.occX[occupied] = x; rig.occY[occupied] = y; rig.occW[occupied] = labelWidth; occupied++; rig.shown[index] = 1; }
    }
    let changed = false;
    const visible = new Set<string>();
    labelRooms.forEach((room, index) => {
      if (rig.shown[index]) visible.add(room.id);
      if (rig.applied[index] === rig.shown[index]) return;
      rig.applied[index] = rig.shown[index]; changed = true;
      registry.entries.get(room.id)?.button?.classList.toggle('compact-marker', !rig.shown[index]);
    });
    if (changed) visibleRef.current = visible;
  });
  return null;
}
