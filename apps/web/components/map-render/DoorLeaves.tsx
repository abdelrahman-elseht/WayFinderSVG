'use client';
// Owns: the double-door leaves (2 per door) of one floor as a single InstancedMesh (one draw call): instance matrices cached per floor content,
// click-to-select, forced-colors colour, the lighter per-instance shade on the selected room's leaves and GPU cleanup. No per-frame work and no invalidate calls.
// Does not own: leaf placement and swing (doorLeafModel.ts), the notch (../blockFootprint.ts), the colour token (../palette.ts).
import { useEffect, useMemo, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { MapFeature, Point, Room } from '@wayfinding/map-engine';
import { highContrastMapPalette } from '../palette';
import { useMapTheme } from '../a11y/a11y-store';
import { buildDoorLeaves, leafMatrices, type DoorLeaf } from './doorLeafModel';
import { registerFadeTarget } from './followFade';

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

export function DoorLeaves({ rooms, features, center, forcedColors, selectedId = null, onSelect, active = true }: { rooms: readonly Room[]; features?: readonly MapFeature[]; center: Point; forcedColors: boolean; selectedId?: string | null; onSelect: (id: string) => void; /** False while the floor is hidden: the leaves are not pickable and publish no dev hooks. */ active?: boolean }) {
  const { invalidate, gl, scene, camera } = useThree();
  const activeRef = useRef(active); activeRef.current = active;
  const theme = useMapTheme();
  const leaves = useMemo(() => buildDoorLeaves(rooms, features), [rooms, features]);
  const mesh = useMemo(() => {
    if (!leaves.length) return null;
    const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .9, depthWrite: false, transparent: true }); // the colour lives in instanceColor
    // Per-leaf opacity for Follow view (leaves fade with their block); 1 everywhere otherwise.
    material.onBeforeCompile = shader => {
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float aFade; varying float vFade;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFade = aFade;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFade;').replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a *= vFade;');
    };
    material.customProgramCacheKey = () => 'door-leaf-fade';
    const instanced = new THREE.InstancedMesh(SHARED_BOX, material, leaves.length);
    instanced.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(leaves.length * 3), 3);
    instanced.instanceMatrix = new THREE.InstancedBufferAttribute(matricesFor(leaves, center), 16);
    const fade = new Float32Array(leaves.length).fill(1);
    const fadeAttribute = new THREE.InstancedBufferAttribute(fade, 1);
    instanced.geometry = SHARED_BOX.clone(); instanced.geometry.setAttribute('aFade', fadeAttribute);
    const ids = new Map<string, number[]>();
    leaves.forEach((leaf, i) => ids.set(leaf.id, [...(ids.get(leaf.id) ?? []), i]));
    instanced.userData.setFade = (roomId: string, value: number) => { for (const i of ids.get(roomId) ?? []) fade[i] = value; fadeAttribute.needsUpdate = true; };
    const pick = instanced.raycast.bind(instanced);
    instanced.raycast = (raycaster, intersects) => { if (activeRef.current) pick(raycaster, intersects); }; // a hidden floor's doors never steal a click
    instanced.name = 'door-leaves';
    instanced.renderOrder = 4; // after the blocks, before the route (20); no depth write so the route line always draws over a leaf
    instanced.frustumCulled = false;
    return instanced;
  }, [leaves, center]);
  useEffect(() => {
    if (!mesh) return;
    const base = new THREE.Color(forcedColors ? highContrastMapPalette.door : theme.palette.door), selected = new THREE.Color(theme.palette.doorSelected);
    leaves.forEach((leaf, i) => mesh.setColorAt(i, !forcedColors && leaf.id === selectedId ? selected : base));
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    invalidate();
  }, [mesh, leaves, forcedColors, selectedId, invalidate, theme]);
  useEffect(() => { if (!mesh) return; return registerFadeTarget((id, opacity) => { (mesh.userData.setFade as (roomId: string, value: number) => void)(id, opacity); invalidate(); }); }, [mesh, invalidate]);
  useEffect(() => () => { if (mesh) { (mesh.material as THREE.Material).dispose(); mesh.geometry.dispose(); mesh.dispose(); } }, [mesh]);
  // Dev/test only: lets browser checks read leaves and draw calls. Ships nothing in production.
  useEffect(() => {
    if (!active || !mesh || typeof window === 'undefined' || process.env.NODE_ENV === 'production') return;
    const drawCalls = () => {
      const render = () => { gl.render(scene, camera); return gl.info.render.calls; };
      mesh.visible = true; const withDoors = render(); mesh.visible = false; const without = render(); mesh.visible = true; invalidate();
      return { withDoors, without, doorCalls: withDoors - without };
    };
    (window as unknown as { __doorLeaves?: unknown }).__doorLeaves = { leaves, count: leaves.length, drawCalls, renderFrames: () => gl.info.render.frame };
  }, [active, mesh, leaves, gl, scene, camera, invalidate]);
  if (!mesh) return null;
  return <primitive object={mesh} onClick={(event: { stopPropagation: () => void; instanceId?: number }) => {
    const leaf = event.instanceId === undefined ? undefined : leaves[event.instanceId];
    if (!leaf) return;
    event.stopPropagation();
    onSelect(leaf.id);
  }} />;
}
