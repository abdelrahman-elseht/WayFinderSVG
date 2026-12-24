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
import { POPUP, approachGrowth, cardRect, damperSettled, growDown, lerp, placeCard, placeFree, popupLook, smoothDamp, smoothstep, type Extents, type Rect } from '../room-popup/popupModel';
import { BLOCK_BASE_Y } from './blockBatchModel';

const SCALE = 100;
const point = new THREE.Vector3();
const extents: Extents = { minX: 0, maxX: 0, minY: 0, maxY: 0 };
const otherExtents: Extents = { minX: 0, maxX: 0, minY: 0, maxY: 0 };
/** A card covering at least this share of another block's outline counts as covering that block. */
const COVER_SHARE = .1;
/** The search bar, the bottom row, the edge controls and the open panel are never worth covering: any overlap costs more than every block could,
 *  so a clear spot always wins; among spots that all overlap, the least overlap does (this many px squared per px squared). */
const AVOID_ANY = 1e10;
const AVOID_WEIGHT = 1e3;
/** Follow view keeps the previous candidate while it costs at most this many px squared more than the best (smoothing sees no jumps). */
const KEEP_TOLERANCE = 3000;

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

/** Screen rectangles of every block but the target, for the card's crowd cost. Projected with the camera that is drawn. */
function otherRects(bridge: PopupBridge, id: string, camera: THREE.Camera, size: { width: number; height: number }): Rect[] {
  const rects: Rect[] = [];
  for (const other of bridge.all?.() ?? []) {
    if (other.id === id || !project(other, camera, size.width, size.height, bridge.canvasLeft, bridge.canvasTop, otherExtents)) continue;
    rects.push({ left: otherExtents.minX, top: otherExtents.minY, right: otherExtents.maxX, bottom: otherExtents.maxY });
  }
  return rects;
}
const overlap = (a: Rect, b: Rect) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
/** Sum of a rectangle's overlap with the given rectangles, px squared. */
const overlapArea = (rect: Rect, list: readonly Rect[]) => { let sum = 0; for (const other of list) sum += overlap(rect, other); return sum; };
/** Blocks a card rectangle covers by at least COVER_SHARE of their outline (count), as the probe reports it. */
function coverCount(rect: Rect, others: readonly Rect[]) {
  let count = 0;
  for (const other of others) if (overlap(rect, other) >= COVER_SHARE * (other.right - other.left) * (other.bottom - other.top)) count++;
  return count;
}
/** Share of a rectangle's area that lies over any of the others (a 32 x 32 grid, so overlapping outlines count once). */
function coveredShare(rect: Rect, others: readonly Rect[]) {
  const n = 32; let hit = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const x = rect.left + (i + .5) / n * (rect.right - rect.left); const y = rect.top + (j + .5) / n * (rect.bottom - rect.top);
    for (const other of others) if (x >= other.left && x <= other.right && y >= other.top && y <= other.bottom) { hit++; break; }
  }
  return hit / (n * n);
}

const px = (value: number) => Math.round(value * 100) / 100;
function hide(bridge: PopupBridge) {
  const { state } = bridge;
  if (bridge.shell && state.cardVisible) { bridge.shell.style.visibility = 'hidden'; state.cardVisible = false; state.live = false; bridge.shell.removeAttribute('data-live'); bridge.shell.removeAttribute('data-pop'); }
  if (bridge.labelShell && state.labelVisible) { bridge.labelShell.style.visibility = 'hidden'; bridge.labelShell.style.opacity = '0'; state.labelVisible = false; }
}

/** D-academy-7: the sheet stands where CSS puts it; only the name pill follows the block, held between the search bar and the sheet. */
function placePill(bridge: PopupBridge) {
  const label = bridge.labelShell;
  if (!label) return;
  const { bounds, state } = bridge;
  const half = bridge.labelW / 2 + POPUP.margin / 2;
  const least = bounds.top + bridge.labelH + POPUP.margin / 2;
  let y = Math.max(Math.min(extents.minY, bounds.bottom), least);
  // Beside the controls that stand at the pill's height; with no width left between them, above them, or else cut short between them.
  const level = bridge.avoid.filter(r => r.top < y && r.bottom > y - bridge.labelH);
  const middle = (bounds.left + bounds.right) / 2;
  let from = Math.max(bounds.left, ...level.filter(r => r.left + r.right < 2 * middle).map(r => r.right));
  let to = Math.min(bounds.right, ...level.filter(r => r.left + r.right >= 2 * middle).map(r => r.left));
  let cap = 0;
  if (to - from < half * 2) {
    const above = Math.min(...level.map(r => r.top)) - POPUP.margin / 2;
    if (above >= least) { y = Math.min(y, above); from = bounds.left; to = bounds.right; }
    else cap = to - from - POPUP.margin;
  }
  const x = cap ? (from + to) / 2 : Math.max(Math.min((extents.minX + extents.maxX) / 2, to - half), from + half);
  label.style.setProperty('--sheet-pill', cap ? `${px(cap)}px` : '');
  const shown = bounds.bottom - bounds.top >= bridge.labelH + POPUP.margin;
  label.style.transform = `translate3d(${px(x)}px,${px(y)}px,0)`;
  // A pill held inside the screen keeps its point over the block.
  const reach = Math.max(0, (cap || bridge.labelW) / 2 - POPUP.margin * 2);
  label.style.setProperty('--sheet-point', `${px(Math.max(-reach, Math.min(reach, (extents.minX + extents.maxX) / 2 - x)))}px`);
  label.style.visibility = shown ? 'visible' : 'hidden'; label.style.opacity = shown ? '1' : '0';
  state.labelVisible = shown; state.seeded = true;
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
  if (bridge.sheet) { placePill(bridge); return false; }
  // The side and the shift are always decided with the card's closed height; an opened description only grows it downwards (growDown).
  const box = { w: bridge.cardW, h: bridge.baseH || bridge.cardH };

  // Growth: 1 (full card) unless Follow view is heading for this room; the chase blend fades the effect in with the camera.
  let growth = 1;
  let opening = false;
  if (bridge.tight) growth = 0; // no room for the whole card above the route card: the label only
  else if (follow && id === bridge.growthId) {
    growth = lerp(1, approachGrowth(follow.remaining, follow.routeLength), smoothstep(0, 1, follow.k));
    // Paused half way through the morph the card would be an empty plate: it goes on by itself to the full card, at the morph's own pace.
    if (bridge.paused && (state.held > 0 || popupLook(growth, bridge.reducedMotion).plateOpacity > .002)) {
      state.held = Math.min(1, Math.max(state.held, growth) + follow.dt / POPUP.openSeconds);
      opening = state.held < 1;
    }
    growth = Math.max(growth, state.held);
  } else if (bridge.minimized) growth = 0; // normal view (or Follow view parked) during a route: the chip, not the card (D039)
  const look = popupLook(growth, bridge.reducedMotion);

  // Where the card goes, always decided at full size, so the side never changes just because the card is still small. While it grows
  // it scales about its tail tip on the block, so it grows out of the block edge; the compact label sits above the block and dissolves.
  // D042: the card is searched over positions touching the block edge (placeFree); the cost is the overlap with the other blocks plus a heavy
  // charge for the edge controls, and a centred spot wins ties. When nothing fits the old side order places it clamped on screen.
  const others = otherRects(bridge, id!, camera, size);
  const cost = (rect: Rect) => { const over = overlapArea(rect, bridge.avoid); return overlapArea(rect, others) + (over && AVOID_ANY + AVOID_WEIGHT * over); };
  const unit = bridge.unit;
  const free = placeFree(extents, box, bridge.bounds, { rtl: bridge.rtl, unit, cost, previousKey: state.fullKey, keepTolerance: follow ? KEEP_TOLERANCE * unit * unit : 0 });
  let decided = bridge.probe?.useLegacy ? placeCard(extents, box, bridge.bounds, { rtl: bridge.rtl, unit }) : free ?? placeCard(extents, box, bridge.bounds, { rtl: bridge.rtl, unit, previous: state.fullSide, crowd: cost });
  // Nothing fits: clamp it clear of the controls (up and down only if the card can stand between the bar and the bottom row).
  let room = bridge.bounds;
  if (!decided.fits) {
    const { clear, bounds } = bridge; const tall = box.h + 2 * POPUP.margin <= clear.bottom - clear.top;
    room = tall ? clear : { ...clear, top: bounds.top, bottom: bounds.bottom };
    decided = placeCard(extents, box, room, { rtl: bridge.rtl, unit });
  }
  const now = { w: bridge.cardW, h: bridge.cardH };
  const { placement: full, tail } = growDown(decided, extents, now, box.h, room, unit);
  if (bridge.probe) {
    const legacy = placeCard(extents, box, bridge.bounds, { rtl: bridge.rtl, unit });
    const rect = cardRect(full, now); const legacyRect = cardRect(legacy, box);
    Object.assign(bridge.probe, { side: full.side, key: full.key ?? null, covered: coverCount(rect, others), legacySide: legacy.side, legacyCovered: coverCount(legacyRect, others), coveredShare: coveredShare(rect, others), legacyShare: coveredShare(legacyRect, others), others: others.length, rect, block: { left: extents.minX, top: extents.minY, right: extents.maxX, bottom: extents.maxY } });
  }
  const { ax, ay, ox, oy, side } = full;
  // The label sits above its anchor and is centred on it: the anchor is held so that the whole pill stays in the free part of the map, not under the header or the route card.
  const half = Math.max(90, bridge.labelW / 2 + POPUP.margin);
  const lx = Math.min(Math.max((extents.minX + extents.maxX) / 2, bridge.bounds.left + half), bridge.bounds.right - half);
  const ly = Math.max(Math.min(extents.minY, bridge.bounds.bottom), bridge.bounds.top + Math.max(56, bridge.labelH + POPUP.margin));

  // Smoothing: Follow view only. A new target, the first frame or a big jump snaps; otherwise each output follows a critically damped spring.
  const goal = { ax, ay, ox, oy, lx, ly };
  const jump = state.seeded ? Math.max(Math.abs(state.ax.value - ax), Math.abs(state.ay.value - ay)) : Infinity;
  let moving = opening;
  if (follow && state.seeded && state.targetId === id && jump < POPUP.snapDistance) {
    for (const key of OUTPUTS) { smoothDamp(state[key], goal[key], POPUP.smoothTime, follow.dt); if (!damperSettled(state[key], goal[key])) moving = true; }
  } else {
    for (const key of OUTPUTS) { state[key].value = goal[key]; state[key].velocity = 0; }
  }
  state.seeded = true; state.targetId = id; state.fits = full.fits;

  if (shell.hasAttribute('data-docked')) shell.removeAttribute('data-docked');
  if (side !== state.side) { shell.dataset.side = side; state.side = side; }
  state.fullSide = full.side; state.fullKey = full.key ?? null;
  if (full.fits === shell.hasAttribute('data-pinned')) shell.toggleAttribute('data-pinned', !full.fits);
  shell.style.transform = `translate3d(${px(state.ax.value)}px,${px(state.ay.value)}px,0) scale(${round3(look.scale)})`;
  bridge.card.style.transform = `translate(${px(state.ox.value)}px,${px(state.oy.value)}px)`;
  const cardShown = look.plateOpacity > .002;
  // Also when the loop's memory was cleared (a new layout) under a card still on screen: it must not stay there unseen and pressable.
  if (cardShown !== state.cardVisible || (!cardShown && shell.style.visibility !== 'hidden')) {
    shell.style.visibility = cardShown ? 'visible' : 'hidden'; state.cardVisible = cardShown;
    // A card that appears already whole (normal view) gets the quick open animation of room-popup.css; one that grows in (Follow view) does not.
    if (cardShown && look.plateOpacity > .99) shell.setAttribute('data-pop', ''); else shell.removeAttribute('data-pop');
    // A card that shrinks back into the label while a control in it has focus hands focus to the route scrubber instead of dropping it.
    if (!cardShown && shell.contains(document.activeElement)) document.querySelector<HTMLElement>('[data-testid="route-scrubber-slider"]')?.focus({ preventScroll: true });
  }
  const plate = round3(look.plateOpacity);
  if (bridge.plate) bridge.plate.style.opacity = plate;
  if (bridge.tail) bridge.tail.style.opacity = tail ? plate : '0';
  const content = bridge.content;
  // A shop card's header (logo and name, RoomPopupCard.tsx) stands outside the body's scroll: it fades and rises with the content.
  const head = content?.previousElementSibling?.classList.contains('rp-head') ? content.previousElementSibling as HTMLElement : null;
  for (const item of [content, head]) if (item) { item.style.opacity = round3(look.contentOpacity); item.style.transform = look.rise > .01 ? `translate3d(0,${px(look.rise)}px,0)` : ''; }
  const live = look.contentOpacity > .6;
  if (live !== state.live || (!live && shell.hasAttribute('data-live'))) { state.live = live; if (live) shell.setAttribute('data-live', ''); else shell.removeAttribute('data-live'); }

  const label = bridge.labelShell;
  if (label) {
    // Where not even the label fits between the header and the route card, it goes too: nothing half hidden.
    const labelShown = look.labelOpacity > .002 && (!bridge.tight || bridge.bounds.bottom - bridge.bounds.top >= bridge.labelH + POPUP.margin);
    label.style.transform = `translate3d(${px(state.lx.value)}px,${px(state.ly.value)}px,0) scale(${round3(look.labelScale)})`;
    if (labelShown !== state.labelVisible || (!labelShown && label.style.visibility !== 'hidden')) { label.style.visibility = labelShown ? 'visible' : 'hidden'; state.labelVisible = labelShown; }
    label.style.opacity = labelShown ? round3(look.labelOpacity) : '0';
  }
  return moving;
}

export function RoomPopupDriver({ bridge, rooms, blocks, center }: { bridge: PopupBridge; rooms: readonly Room[]; blocks: readonly MapBlock[]; center: Point }) {
  const invalidate = useThree(state => state.invalidate);
  const resolver = useMemo(() => popupResolver(blocks, rooms, center), [blocks, rooms, center]);
  const targets = useMemo(() => blocks.map(block => resolver(block.id)).filter((target): target is PopupTarget => !!target), [blocks, resolver]);
  useEffect(() => {
    bridge.resolve = resolver; bridge.invalidate = invalidate; bridge.all = () => targets;
    bridge.state.seeded = false; invalidate();
    return () => { bridge.resolve = null; bridge.all = null; bridge.invalidate = null; };
  }, [bridge, resolver, invalidate, targets]);
  useFrame(({ camera, size }) => { if (!bridge.followMounted) driveRoomPopup(bridge, camera, size); });
  return null;
}
