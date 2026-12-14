'use client';
// Owns: the per-frame half of the room pop-up (D034, D035): projects the selected block with the camera that is drawn, places the card
// (popupModel.ts) and writes position, scale and opacity straight to the pop-up's elements' style (transform and opacity only, no React
// state, no layout properties, no raycast). In Follow view it also grows the label pill into the full card from the remaining route length.
// Mounted inside the map's Scene when a bridge is passed; FollowCamera calls `driveRoomPopup` itself with its own camera while it is mounted.
// Does not own: the DOM (../room-popup/RoomPopup.tsx), the maths (../room-popup/popupModel.ts), the shared object (../room-popup/popupBridge.ts).
import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { Point, Room } from '@wayfinding/map-engine';
import type { MapBlock } from '../mapBlocks';
import type { PopupBridge, PopupTarget } from '../room-popup/popupBridge';
import { POPUP, approachGrowth, damperSettled, lerp, placeCard, popupLook, smoothDamp, smoothstep, type Extents } from '../room-popup/popupModel';
import { BLOCK_BASE_Y } from './blockBatchModel';

const SCALE = 100;
const point = new THREE.Vector3();
const extents: Extents = { minX: 0, maxX: 0, minY: 0, maxY: 0 };

/** Footprints by room id from the floor's blocks; a room without a block (marker only) falls back to its centroid. */
export function popupResolver(blocks: readonly MapBlock[], rooms: readonly Room[], center: Point) {
  const cache = new Map<string, PopupTarget | null>();
  return (id: string): PopupTarget | null => {
    if (cache.has(id)) return cache.get(id) ?? null;
    let target: PopupTarget | null = null;
    const block = blocks.find(item => item.id === id);
    if (block) {
      const ring = new Float32Array(block.polygon.length * 2);
      block.polygon.forEach(([x, y], index) => { ring[index * 2] = (x - center[0]) / SCALE; ring[index * 2 + 1] = (y - center[1]) / SCALE; });
      target = { id, ring, roofY: BLOCK_BASE_Y + block.height, baseY: BLOCK_BASE_Y };
    } else {
      const room = rooms.find(item => item.id === id);
      if (room) target = { id, ring: new Float32Array([(room.centroid[0] - center[0]) / SCALE, (room.centroid[1] - center[1]) / SCALE]), roofY: .12, baseY: .12 };
    }
    cache.set(id, target);
    return target;
  };
}

/** Projects the target's roof and base outline to workspace pixels. False when the whole block is behind the camera. */
function project(target: PopupTarget, camera: THREE.Camera, width: number, height: number, offsetX: number, offsetY: number, out: Extents) {
  const perspective = (camera as THREE.PerspectiveCamera).isPerspectiveCamera === true;
  const near = (camera as THREE.PerspectiveCamera).near ?? 0;
  let minX = Infinity; let maxX = -Infinity; let minY = Infinity; let maxY = -Infinity;
  const { ring } = target;
  for (let pass = 0; pass < 2; pass++) {
    const y = pass === 0 ? target.roofY : target.baseY;
    for (let index = 0; index < ring.length; index += 2) {
      point.set(ring[index], y, ring[index + 1]).applyMatrix4(camera.matrixWorldInverse);
      if (perspective && point.z > -near - .01) continue; // behind the lens
      point.applyMatrix4(camera.projectionMatrix);
      const sx = (point.x * .5 + .5) * width + offsetX; const sy = (-point.y * .5 + .5) * height + offsetY;
      if (sx < minX) minX = sx; if (sx > maxX) maxX = sx; if (sy < minY) minY = sy; if (sy > maxY) maxY = sy;
    }
  }
  if (minX === Infinity) return false;
  out.minX = minX; out.maxX = maxX; out.minY = minY; out.maxY = maxY;
  return true;
}

const px = (value: number) => Math.round(value * 100) / 100;
function hide(bridge: PopupBridge) {
  const { state } = bridge;
  if (bridge.shell && state.cardVisible) { bridge.shell.style.visibility = 'hidden'; state.cardVisible = false; state.live = false; bridge.shell.removeAttribute('data-live'); bridge.shell.removeAttribute('data-pop'); }
  if (bridge.labelShell && state.labelVisible) { bridge.labelShell.style.visibility = 'hidden'; bridge.labelShell.style.opacity = '0'; state.labelVisible = false; }
}

export type FollowInput = { /** Chase blend 0 (overview) .. 1 (behind the arrow). */ k: number; /** Route length still to travel, plan units. */ remaining: number; routeLength: number; dt: number };

const OUTPUTS = ['ax', 'ay', 'ox', 'oy', 'lx', 'ly'] as const;
const round3 = (value: number) => String(Math.round(value * 1000) / 1000);

/**
 * One frame of the pop-up. `follow` is given only by FollowCamera; without it the card hugs the block exactly (no smoothing, full card).
 * Returns true while it is still moving (smoothing not settled), so a demand loop knows to ask for another frame.
 */
export function driveRoomPopup(bridge: PopupBridge, camera: THREE.Camera, size: { width: number; height: number }, follow?: FollowInput): boolean {
  const shell = bridge.shell;
  const id = bridge.targetId;
  const target = shell && id && bridge.resolve ? bridge.resolve(id) : null;
  if (!shell || !bridge.card || !target) { hide(bridge); return false; }
  if (bridge.measurePending) return false; // RoomPopup asked for a layout measurement and will invalidate the canvas when it has it
  camera.updateMatrixWorld();
  if (!project(target, camera, size.width, size.height, bridge.canvasLeft, bridge.canvasTop, extents)) { hide(bridge); return false; }
  const { state } = bridge;
  const box = { w: bridge.cardW, h: bridge.cardH };

  // Growth: 1 (full card) unless Follow view is heading for this room; the chase blend fades the effect in with the camera.
  let growth = 1;
  if (follow && id === bridge.growthId) growth = lerp(1, approachGrowth(follow.remaining, follow.routeLength), smoothstep(0, 1, follow.k));
  else if (bridge.minimized) growth = 0; // normal view (or Follow view parked) during a route: the chip, not the card (D039)
  const look = popupLook(growth, bridge.reducedMotion);

  // Where the card goes, always decided at full size, so the side never changes just because the card is still small. While it grows
  // it scales about its tail tip on the block, so it grows out of the block edge; the compact label sits above the block and dissolves.
  const full = placeCard(extents, box, bridge.bounds, { rtl: bridge.rtl, unit: bridge.unit, previous: state.fullSide });
  const { ax, ay, ox, oy, side } = full;
  const lx = Math.min(Math.max((extents.minX + extents.maxX) / 2, bridge.bounds.left + 90), bridge.bounds.right - 90);
  const ly = Math.max(extents.minY, bridge.bounds.top + 56);

  // Smoothing: Follow view only. A new target, the first frame or a big jump snaps; otherwise each output follows a critically damped spring.
  const goal = { ax, ay, ox, oy, lx, ly };
  const jump = state.seeded ? Math.max(Math.abs(state.ax.value - ax), Math.abs(state.ay.value - ay)) : Infinity;
  let moving = false;
  if (follow && state.seeded && state.targetId === id && jump < POPUP.snapDistance) {
    for (const key of OUTPUTS) { smoothDamp(state[key], goal[key], POPUP.smoothTime, follow.dt); if (!damperSettled(state[key], goal[key])) moving = true; }
  } else {
    for (const key of OUTPUTS) { state[key].value = goal[key]; state[key].velocity = 0; }
  }
  state.seeded = true; state.targetId = id; state.fits = full.fits;

  if (shell.hasAttribute('data-docked')) shell.removeAttribute('data-docked');
  if (side !== state.side) { shell.dataset.side = side; state.side = side; }
  state.fullSide = full.side;
  if (full.fits === shell.hasAttribute('data-pinned')) shell.toggleAttribute('data-pinned', !full.fits);
  shell.style.transform = `translate3d(${px(state.ax.value)}px,${px(state.ay.value)}px,0) scale(${round3(look.scale)})`;
  bridge.card.style.transform = `translate(${px(state.ox.value)}px,${px(state.oy.value)}px)`;
  const cardShown = look.plateOpacity > .002;
  if (cardShown !== state.cardVisible) {
    shell.style.visibility = cardShown ? 'visible' : 'hidden'; state.cardVisible = cardShown;
    // A card that appears already whole (normal view) gets the quick open animation of room-popup.css; one that grows in (Follow view) does not.
    if (cardShown && look.plateOpacity > .99) shell.setAttribute('data-pop', ''); else shell.removeAttribute('data-pop');
    // A card that shrinks back into the label while a control in it has focus hands focus to the route scrubber instead of dropping it.
    if (!cardShown && shell.contains(document.activeElement)) document.querySelector<HTMLElement>('[data-testid="route-scrubber-slider"]')?.focus({ preventScroll: true });
  }
  const plate = round3(look.plateOpacity);
  if (bridge.plate) bridge.plate.style.opacity = plate;
  if (bridge.tail) bridge.tail.style.opacity = plate;
  if (bridge.content) { bridge.content.style.opacity = round3(look.contentOpacity); bridge.content.style.transform = look.rise > .01 ? `translate3d(0,${px(look.rise)}px,0)` : ''; }
  const live = look.contentOpacity > .6;
  if (live !== state.live) { state.live = live; if (live) shell.setAttribute('data-live', ''); else shell.removeAttribute('data-live'); }

  const label = bridge.labelShell;
  if (label) {
    const labelShown = look.labelOpacity > .002;
    label.style.transform = `translate3d(${px(state.lx.value)}px,${px(state.ly.value)}px,0) scale(${round3(look.labelScale)})`;
    if (labelShown !== state.labelVisible) { label.style.visibility = labelShown ? 'visible' : 'hidden'; state.labelVisible = labelShown; }
    label.style.opacity = round3(look.labelOpacity);
  }
  return moving;
}

export function RoomPopupDriver({ bridge, rooms, blocks, center }: { bridge: PopupBridge; rooms: readonly Room[]; blocks: readonly MapBlock[]; center: Point }) {
  const invalidate = useThree(state => state.invalidate);
  const resolver = useMemo(() => popupResolver(blocks, rooms, center), [blocks, rooms, center]);
  useEffect(() => {
    bridge.resolve = resolver; bridge.invalidate = invalidate;
    bridge.state.seeded = false; invalidate();
    return () => { bridge.resolve = null; bridge.invalidate = null; };
  }, [bridge, resolver, invalidate]);
  useFrame(({ camera, size }) => { if (!bridge.followMounted) driveRoomPopup(bridge, camera, size); });
  return null;
}
