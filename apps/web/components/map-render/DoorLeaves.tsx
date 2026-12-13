'use client';
// Owns: the door leaves of one floor as a single InstancedMesh (one draw call): instance matrices cached per floor content,
// click-to-select, forced-colors colour and GPU cleanup. No per-frame work and no invalidate calls.
// Does not own: leaf placement and swing (doorLeafModel.ts), the notch (../blockFootprint.ts), the colour token (../palette.ts).
import { useEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { MapFeature, Point, Room } from '@wayfinding/map-engine';
import { highContrastMapPalette, mapPalette } from '../palette';
import { buildDoorLeaves, leafMatrices, type DoorLeaf } from './doorLeafModel';

const BASE_Y = .02; // block base height in FloorMap
const SHARED_BOX = new THREE.BoxGeometry(1, 1, 1);
const matrixCache = new Map<string, Float32Array>();
const MAX_CACHED_FLOORS = 12;

function matricesFor(leaves: DoorLeaf[], center: Point): Float32Array {
  const key = `${center.join(',')}|${leaves.map(l => `${l.id}:${l.corners.flat().map(v => v.toFixed(2)).join(',')}`).join(';')}`;
  const hit = matrixCache.get(key);
  if (hit) return hit;
  const built = leafMatrices(leaves, center, BASE_Y);
  matrixCache.set(key, built);
  if (matrixCache.size > MAX_CACHED_FLOORS) matrixCache.delete(matrixCache.keys().next().value as string);
  return built;
}

export function DoorLeaves({ rooms, features, center, forcedColors, onSelect }: { rooms: Room[]; features?: MapFeature[]; center: Point; forcedColors: boolean; onSelect: (id: string) => void }) {
  const { invalidate, gl, scene, camera } = useThree();
  const leaves = useMemo(() => buildDoorLeaves(rooms, features), [rooms, features]);
  const mesh = useMemo(() => {
    if (!leaves.length) return null;
    const material = new THREE.MeshStandardMaterial({ color: mapPalette.door, roughness: .9, depthWrite: false });
    const instanced = new THREE.InstancedMesh(SHARED_BOX, material, leaves.length);
    instanced.instanceMatrix = new THREE.InstancedBufferAttribute(matricesFor(leaves, center), 16);
    instanced.name = 'door-leaves';
    instanced.renderOrder = 4; // after the blocks, before the route (20); no depth write so the route line always draws over a leaf
    instanced.frustumCulled = false;
    return instanced;
  }, [leaves, center]);
  useEffect(() => {
    if (!mesh) return;
    (mesh.material as THREE.MeshStandardMaterial).color.set(forcedColors ? highContrastMapPalette.door : mapPalette.door);
    invalidate();
  }, [mesh, forcedColors, invalidate]);
  useEffect(() => () => { if (mesh) { (mesh.material as THREE.Material).dispose(); mesh.dispose(); } }, [mesh]);
  // Dev/test only: lets browser checks read leaves and draw calls. Ships nothing in production.
  useEffect(() => {
    if (!mesh || typeof window === 'undefined' || process.env.NODE_ENV === 'production') return;
    const drawCalls = () => {
      const render = () => { gl.render(scene, camera); return gl.info.render.calls; };
      mesh.visible = true; const withDoors = render(); mesh.visible = false; const without = render(); mesh.visible = true; invalidate();
      return { withDoors, without, doorCalls: withDoors - without };
    };
    (window as unknown as { __doorLeaves?: unknown }).__doorLeaves = { leaves, count: leaves.length, drawCalls, renderFrames: () => gl.info.render.frame };
  }, [mesh, leaves, gl, scene, camera, invalidate]);
  if (!mesh) return null;
  return <primitive object={mesh} onClick={(event: { stopPropagation: () => void; instanceId?: number }) => {
    const leaf = event.instanceId === undefined ? undefined : leaves[event.instanceId];
    if (!leaf) return;
    event.stopPropagation();
    onSelect(leaf.id);
  }} />;
}
