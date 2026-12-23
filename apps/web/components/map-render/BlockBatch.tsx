'use client';
// Owns: one floor's room and equipment blocks as ONE merged mesh (roof group + side group = 2 draw calls): per-vertex colour for
// selection, hover, colour theme and forced colours, per-vertex fade for Follow view (opaque pass discards faded blocks, a lazily
// shown ghost mesh draws them translucent), picking by triangle -> block lookup, and GPU cleanup.
// Does not own: the merged geometry (blockBatchModel.ts), colour rules (blockColours.ts), outlines (BlockOutlines.tsx), roof text, doors.
// Selection, hover, theme and fade are attribute writes (no rebuild, no React render per block). Picking only returns blocks
// the parent marked pickable, and only while the floor is shown, so a hidden floor never steals a click.
import { useEffect, useMemo, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { Point } from '@wayfinding/map-engine';
import type { MapTheme } from '../a11y/colour-modes';
import { useMapTheme } from '../a11y/a11y-store';
import type { MapBlock } from '../mapBlocks';
import { blockColours } from './blockColours';
import { blockBatchLayoutFor, type BlockBatchLayout } from './blockBatchModel';
import { onTransparentBlocksChange, registerFadeTarget } from './followFade';
import { PULSE_INTERVAL_MS, PULSE_TINT, selectionPulse } from './selectionPulse';

function batchMaterial(roughness: number, ghost: boolean) {
  const material = new THREE.MeshStandardMaterial({ roughness, vertexColors: true, ...(ghost ? { transparent: true, depthWrite: false } : {}) });
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float aFade; varying float vFade;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFade = aFade;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFade;')
      .replace('void main() {', `void main() {\n${ghost ? 'if (vFade >= .999) discard;' : 'if (vFade < .999) discard;'}`);
    if (ghost) shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a *= vFade;');
  };
  material.customProgramCacheKey = () => ghost ? 'block-batch-ghost' : 'block-batch';
  return material;
}
const noRaycast = () => {};
const scratch = new THREE.Color(); const WHITE = new THREE.Color(1, 1, 1);
/** A press that travelled further than this (CSS px) was a drag. */
const DRAG_SLOP = 10;
const pulseRoof = new THREE.Color(); const pulseSide = new THREE.Color();

export class BlockBatchMesh {
  readonly mesh: THREE.Mesh; readonly ghost: THREE.Mesh;
  /** Picking is off while the floor is hidden. */
  picking = true;
  private readonly geometry = new THREE.BufferGeometry();
  private readonly materials: THREE.Material[];
  private readonly colour: THREE.BufferAttribute; private readonly fade: THREE.BufferAttribute;
  private readonly pickable: Uint8Array;
  private readonly faded = new Set<number>();
  private selected = new Set<number>(); private hovered = -1; private pinned = -1;
  private forced = false; private theme: MapTheme | null = null;
  private ghostForced = false;
  /** Destination pulse (D050): the selected blocks are tinted toward white by `pulseAmount`; only their own vertex ranges are rewritten and uploaded. */
  private pulsing = false; private pulseAmount = 0; private fullUpload = false;

  constructor(readonly layout: BlockBatchLayout, private readonly blocks: readonly MapBlock[]) {
    const { geometry } = this;
    geometry.setAttribute('position', new THREE.BufferAttribute(layout.positions, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(layout.normals, 3));
    this.colour = new THREE.BufferAttribute(new Float32Array(layout.vertexCount * 3), 3); this.colour.setUsage(THREE.DynamicDrawUsage);
    this.fade = new THREE.BufferAttribute(new Float32Array(layout.vertexCount).fill(1), 1); this.fade.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('color', this.colour); geometry.setAttribute('aFade', this.fade);
    if (layout.capVertices > 0) geometry.addGroup(0, layout.capVertices, 0);
    if (layout.vertexCount > layout.capVertices) geometry.addGroup(layout.capVertices, layout.vertexCount - layout.capVertices, 1);
    geometry.computeBoundingSphere();
    this.pickable = new Uint8Array(blocks.length);
    const opaque = [batchMaterial(.95, false), batchMaterial(1, false)]; const ghost = [batchMaterial(.95, true), batchMaterial(1, true)];
    this.materials = [...opaque, ...ghost];
    this.mesh = new THREE.Mesh(geometry, opaque);
    this.mesh.name = 'map-blocks'; this.mesh.frustumCulled = false;
    this.mesh.userData = { mapBlock: true, blockBatch: this };
    this.mesh.raycast = (raycaster, intersects) => {
      if (!this.picking) return;
      const hits: THREE.Intersection[] = [];
      THREE.Mesh.prototype.raycast.call(this.mesh, raycaster, hits);
      let best: THREE.Intersection | null = null;
      for (const hit of hits) {
        const block = hit.faceIndex == null ? -1 : this.layout.faceBlock[hit.faceIndex] ?? -1;
        if (block >= 0 && this.pickable[block] && (!best || hit.distance < best.distance)) best = hit;
      }
      if (best) intersects.push(best);
    };
    this.ghost = new THREE.Mesh(geometry, ghost);
    this.ghost.name = 'map-blocks-ghost'; this.ghost.frustumCulled = false; this.ghost.visible = false; this.ghost.raycast = noRaycast;
    this.ghost.renderOrder = 1; // after the ink plane (0), before door leaves (4) and roof names (6), as the faded block meshes sorted
  }

  blockIdAtFace(faceIndex: number | null | undefined): string | null {
    const block = faceIndex == null ? -1 : this.layout.faceBlock[faceIndex] ?? -1;
    return block >= 0 ? this.layout.ids[block] : null;
  }
  /** Dev/test: the roof vertex colour currently written for a block (what the GPU draws before lighting). */
  roofColourOf(id: string): [number, number, number] | null {
    const index = this.layout.indexOf.get(id); if (index === undefined || this.layout.capCount[index] === 0) return null;
    const array = this.colour.array as Float32Array; const v = this.layout.capStart[index] * 3;
    return [array[v], array[v + 1], array[v + 2]];
  }
  /** Ids of every block the ray crosses (ignores pickability); dev/test sight-line checks. */
  idsHitBy(raycaster: THREE.Raycaster): string[] {
    const hits: THREE.Intersection[] = [];
    THREE.Mesh.prototype.raycast.call(this.mesh, raycaster, hits);
    return hits.map(hit => this.blockIdAtFace(hit.faceIndex)).filter((id): id is string => !!id);
  }
  /** Scene-space points on each block's roof (cap triangle centroids, largest first); dev/test picking checks. */
  roofPointsOf(id: string): [number, number, number][] {
    const index = this.layout.indexOf.get(id); if (index === undefined) return [];
    const { positions } = this.layout; const start = this.layout.capStart[index]; const count = this.layout.capCount[index];
    const out: { area: number; point: [number, number, number] }[] = [];
    const a = new THREE.Vector3(); const b = new THREE.Vector3(); const c = new THREE.Vector3();
    for (let v = start; v < start + count; v += 3) {
      a.fromArray(positions, v * 3); b.fromArray(positions, v * 3 + 3); c.fromArray(positions, v * 3 + 6);
      if (this.layout.normals[v * 3 + 1] < .5) continue; // roof triangles only (the bottom lid faces down)
      const area = Math.abs((b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z)) / 2;
      out.push({ area, point: [(a.x + b.x + c.x) / 3, a.y, (a.z + b.z + c.z) / 3] });
    }
    return out.sort((p, q) => q.area - p.area).map(item => item.point);
  }

  private writeBlock(index: number) {
    if (!this.theme) return;
    const info = this.blocks[index];
    const { roof, side } = blockColours(info, this.selected.has(index), this.hovered === index || this.pinned === index, this.forced, this.theme);
    const write = (hex: string, start: number, count: number) => {
      scratch.set(hex); const array = this.colour.array as Float32Array;
      for (let v = start; v < start + count; v++) { array[v * 3] = scratch.r; array[v * 3 + 1] = scratch.g; array[v * 3 + 2] = scratch.b; }
    };
    write(roof, this.layout.capStart[index], this.layout.capCount[index]);
    write(side, this.layout.sideStart[index], this.layout.sideCount[index]);
    this.colour.clearUpdateRanges(); this.colour.needsUpdate = true; this.fullUpload = true; this.pulseAmount = -1;
  }
  /** Turns the destination pulse on or off. Off restores the plain selection colours. Returns true when something changed. */
  setPulse(on: boolean) {
    if (on === this.pulsing) return false;
    this.pulsing = on;
    for (const index of this.selected) this.writeBlock(index);
    return true;
  }
  get isPulsing() { return this.pulsing; }
  /** Writes the pulse (0 = selection colour, 1 = lightest tint) into the selected blocks. No allocation; uploads only those blocks' vertices unless something else was written since the last upload. */
  applyPulse(amount: number): boolean {
    if (!this.pulsing || !this.theme || this.forced || this.selected.size === 0 || Math.abs(amount - this.pulseAmount) < .004) return false;
    this.pulseAmount = amount;
    const array = this.colour.array as Float32Array;
    pulseRoof.set(this.theme.palette.selection).lerp(WHITE, amount * PULSE_TINT); pulseSide.set(this.theme.palette.selectionSide).lerp(WHITE, amount * PULSE_TINT);
    const whole = this.fullUpload; this.fullUpload = false; this.colour.clearUpdateRanges();
    for (const index of this.selected) {
      this.fillPulse(array, pulseRoof, this.layout.capStart[index], this.layout.capCount[index], whole);
      this.fillPulse(array, pulseSide, this.layout.sideStart[index], this.layout.sideCount[index], whole);
    }
    this.colour.needsUpdate = true;
    return true;
  }
  private fillPulse(array: Float32Array, colour: THREE.Color, start: number, count: number, whole: boolean) {
    for (let v = start; v < start + count; v++) { array[v * 3] = colour.r; array[v * 3 + 1] = colour.g; array[v * 3 + 2] = colour.b; }
    if (!whole) this.colour.addUpdateRange(start * 3, count * 3);
  }
  /** Repaints every block (theme or forced-colors change). */
  paint(forced: boolean, theme: MapTheme) {
    this.forced = forced; this.theme = theme;
    for (let i = 0; i < this.blocks.length; i++) this.writeBlock(i);
  }
  setSelected(ids: readonly string[]) {
    const next = new Set<number>();
    for (const id of ids) { const index = this.layout.indexOf.get(id); if (index !== undefined) next.add(index); }
    const changed = [...this.selected].filter(index => !next.has(index)).concat([...next].filter(index => !this.selected.has(index)));
    this.selected = next;
    for (const index of changed) this.writeBlock(index);
    return changed.length > 0;
  }
  setHovered(id: string | null) {
    const next = id === null ? -1 : this.layout.indexOf.get(id) ?? -1;
    if (next === this.hovered) return false;
    const previous = this.hovered; this.hovered = next;
    if (previous >= 0) this.writeBlock(previous);
    if (next >= 0) this.writeBlock(next);
    return true;
  }
  /** Low reach room stepping: a block drawn like a hovered one until it is cleared, whatever the pointer does. */
  setPinned(id: string | null) {
    const next = id === null ? -1 : this.layout.indexOf.get(id) ?? -1;
    if (next === this.pinned) return false;
    const previous = this.pinned; this.pinned = next;
    if (previous >= 0) this.writeBlock(previous);
    if (next >= 0) this.writeBlock(next);
    return true;
  }
  setPickable(ids: ReadonlySet<string>) { this.layout.ids.forEach((id, index) => { this.pickable[index] = ids.has(id) ? 1 : 0; }); }
  /** Follow view fade of one block: 1 = opaque. */
  setFade(id: string, opacity: number) {
    const index = this.layout.indexOf.get(id); if (index === undefined) return;
    const array = this.fade.array as Float32Array;
    array.fill(opacity, this.layout.capStart[index], this.layout.capStart[index] + this.layout.capCount[index]);
    array.fill(opacity, this.layout.sideStart[index], this.layout.sideStart[index] + this.layout.sideCount[index]);
    this.fade.needsUpdate = true;
    if (opacity >= .999) this.faded.delete(index); else this.faded.add(index);
    this.syncGhost();
  }
  /** Follow view shows the ghost from its first frame so its program is compiled before any block fades. */
  setGhostForced(value: boolean) { this.ghostForced = value; this.syncGhost(); }
  private syncGhost() { this.ghost.visible = this.ghostForced || this.faded.size > 0; }
  dispose() { this.geometry.dispose(); for (const material of this.materials) material.dispose(); }
}

export function BlockBatch({ blocks, center, selectedIds, pulse = false, reducedMotion = false, highlightId = null, pickTarget, forcedColors, active, onSelect, onHover }: {
  blocks: readonly MapBlock[]; center: Point; selectedIds: readonly string[]; highlightId?: string | null;
  /** D050: the selected block (the route destination on this shown floor) glows between the selection colour and a lighter tint. Reduced motion keeps it steady. */
  pulse?: boolean; reducedMotion?: boolean;
  /** The room id a click on this block selects, or null when the block is not selectable. Stable across renders. */
  pickTarget: (blockId: string) => string | null;
  forcedColors: boolean; active: boolean; onSelect: (id: string) => void; onHover: (id: string | null) => void;
}) {
  const { invalidate, camera, gl } = useThree();
  const theme = useMapTheme();
  const batch = useMemo(() => new BlockBatchMesh(blockBatchLayoutFor(blocks, center), blocks), [blocks, center]);
  // First paint before the first frame, so a new floor never shows unpainted (black) blocks.
  useMemo(() => { batch.paint(forcedColors, theme); batch.setSelected(selectedIds); }, [batch]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { batch.paint(forcedColors, theme); batch.setSelected(selectedIds); invalidate(); }, [batch, forcedColors, theme, invalidate]); // eslint-disable-line react-hooks/exhaustive-deps
  const selectedKey = selectedIds.join('|');
  useEffect(() => { if (batch.setSelected(selectedIds)) invalidate(); }, [batch, selectedKey, invalidate]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (batch.setPinned(highlightId)) invalidate(); }, [batch, highlightId, invalidate]);
  // The pulse is written at about 30 Hz into the selected block's own vertices; the interval also keeps a still (on-demand) scene redrawing after arrival.
  const pulsing = pulse && !reducedMotion && !forcedColors;
  useEffect(() => {
    if (!pulsing) { if (batch.setPulse(false)) invalidate(); return; }
    batch.setPulse(true);
    const tick = () => { if (batch.applyPulse(selectionPulse(performance.now(), false))) invalidate(); };
    tick(); const timer = window.setInterval(tick, PULSE_INTERVAL_MS);
    return () => { window.clearInterval(timer); if (batch.setPulse(false)) invalidate(); };
  }, [batch, pulsing, selectedKey, invalidate]);
  useEffect(() => { batch.setPickable(new Set(batch.layout.ids.filter(id => pickTarget(id) !== null))); }, [batch, pickTarget]);
  useEffect(() => { batch.picking = active; if (!active && batch.setHovered(null)) invalidate(); }, [batch, active, invalidate]);
  useEffect(() => registerFadeTarget((id, opacity) => { batch.setFade(id, opacity); invalidate(); }), [batch, invalidate]);
  useEffect(() => onTransparentBlocksChange(value => { batch.setGhostForced(value); invalidate(); }), [batch, invalidate]);
  useEffect(() => () => batch.dispose(), [batch]);
  // Dev/test only: screen points on a block's roof and what a click there would select, for scripted picking checks. Ships nothing in production.
  useEffect(() => {
    if (!active || typeof window === 'undefined' || process.env.NODE_ENV === 'production') return;
    const toScreen = (point: [number, number, number]) => { const rect = gl.domElement.getBoundingClientRect(); const v = new THREE.Vector3(...point).project(camera); return { x: rect.left + (v.x + 1) / 2 * rect.width, y: rect.top + (1 - v.y) / 2 * rect.height }; };
    (window as unknown as { __blockBatch?: unknown }).__blockBatch = {
      ids: batch.layout.ids, pickable: () => batch.layout.ids.filter(id => pickTarget(id) !== null),
      screenPoints: (id: string) => batch.roofPointsOf(id).slice(0, 12).map(toScreen),
      pickAt: (x: number, y: number) => { const rect = gl.domElement.getBoundingClientRect(); const raycaster = new THREE.Raycaster(); raycaster.setFromCamera(new THREE.Vector2((x - rect.left) / rect.width * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1), camera); const hits: THREE.Intersection[] = []; batch.mesh.raycast(raycaster, hits); const id = hits[0] ? batch.blockIdAtFace(hits[0].faceIndex) : null; return id ? pickTarget(id) : null; },
      roofColour: (id: string) => batch.roofColourOf(id),
      triangles: batch.layout.faceBlock.length, vertices: batch.layout.vertexCount,
    };
  }, [active, batch, pickTarget, camera, gl]);
  const hoveredId = useRef<string | null>(null);
  return <>
    <primitive object={batch.mesh}
      onClick={(event: { faceIndex?: number; delta?: number; stopPropagation: () => void }) => {
        if ((event.delta ?? 0) > DRAG_SLOP) return; // the end of a drag is not a choice (D-academy-5)
        const id = batch.blockIdAtFace(event.faceIndex); const target = id ? pickTarget(id) : null;
        if (!target) return;
        event.stopPropagation(); onSelect(target);
      }}
      onPointerMove={(event: { faceIndex?: number; stopPropagation: () => void }) => {
        const id = batch.blockIdAtFace(event.faceIndex);
        event.stopPropagation();
        if (id === hoveredId.current) return;
        hoveredId.current = id; batch.setHovered(id); onHover(id); invalidate();
      }}
      onPointerOut={() => { if (hoveredId.current === null) return; hoveredId.current = null; batch.setHovered(null); onHover(null); invalidate(); }} />
    <primitive object={batch.ghost} />
  </>;
}
