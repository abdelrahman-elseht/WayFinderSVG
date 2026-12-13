'use client';
// Owns: room names drawn flat on block roofs as one textured mesh per floor+language (one draw call), its zoom-tier switch,
// selection/hover ink colour and GPU cleanup. The mesh is never raycast, so clicks reach the block underneath.
// Does not own: text layout (roofTextLayout.ts, roofPlan.ts), atlas/geometry building (roofNamesModel.ts), room selection.
import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { Language, Point } from '@wayfinding/map-engine';
import { mapPalette } from '../palette';
import { roofInk } from './roofInk';
import { buildRoofNamesModel, createCanvasMeasure } from './roofNamesModel';
import { HIDE_BELOW, ROOF_TIER_ZOOMS, hasPlannedTiers, planKey, planRoofLayouts } from './roofPlan';
import type { RoofNameBlock } from './labelModel';

/** BlockShape reports pointer hover here; RoofNames installs the handler. */
export interface RoofHoverHandle { set: (id: string | null) => void }
const noRaycast = () => {};
const selectedInk = roofInk(mapPalette.selection); const hoverInk = roofInk(mapPalette.hover);
let measurer: ReturnType<typeof createCanvasMeasure> | null = null;

export function RoofNames({ blocks, floorId, language, center, selectedId, forcedColors, refPx, hover, fixedTier = false }: {
  blocks: RoofNameBlock[]; floorId: string; language: Language; center: Point; selectedId: string | null; forcedColors: boolean; refPx: number; hover: MutableRefObject<RoofHoverHandle>;
  /** CMS preview: tier 0 layout only, no zoom-based tier switch or hiding (the preview camera is far closer than the map's). */
  fixedTier?: boolean;
}) {
  const { camera, gl, scene, invalidate, size } = useThree();
  const meshRef = useRef<THREE.Mesh>(null);
  const key = useMemo(() => planKey(floorId, language, refPx, blocks), [floorId, language, refPx, blocks]);
  const [grown, setGrown] = useState<string | null>(null);
  const tierCount = fixedTier ? 1 : grown === key || hasPlannedTiers(key, ROOF_TIER_ZOOMS.length) ? ROOF_TIER_ZOOMS.length : 1;
  // Higher zoom tiers are planned shortly after the first paint so a floor switch only pays for tier 0.
  useEffect(() => {
    if (forcedColors || fixedTier || tierCount === ROOF_TIER_ZOOMS.length) return;
    const timer = setTimeout(() => setGrown(key), 400);
    return () => clearTimeout(timer);
  }, [key, tierCount, forcedColors, fixedTier]);
  const model = useMemo(() => {
    if (forcedColors || !blocks.length) return null;
    measurer ??= createCanvasMeasure();
    const tiers = planRoofLayouts(key, blocks, measurer.measure, refPx, tierCount);
    const byId = new Map(blocks.map(block => [block.id, block]));
    return { built: buildRoofNamesModel(tiers, id => { const b = byId.get(id); return b && { top: b.top, ink: b.customInk ?? roofInk(b.color) }; }, center, measurer), tiers, byId };
  }, [forcedColors, blocks, key, refPx, tierCount, center]);
  useEffect(() => () => model?.built.dispose(), [model]);

  const tier = useRef(0); const shown = useRef(true);
  const selectedRef = useRef(selectedId); selectedRef.current = selectedId;
  const hovered = useRef<string | null>(null);
  const applyTier = () => {
    if (!model || fixedTier) return;
    const ranges = model.built.tierRanges; const zoom = (camera as THREE.OrthographicCamera).zoom;
    let t = Math.min(tier.current, ranges.length - 1);
    while (t + 1 < ranges.length && zoom >= refPx * ROOF_TIER_ZOOMS[t + 1]) t++;
    while (t > 0 && zoom < refPx * ROOF_TIER_ZOOMS[t] * .9) t--;
    const visible = zoom >= refPx * HIDE_BELOW * (shown.current ? .94 : 1);
    if (t !== tier.current || visible !== shown.current || model.built.geometry.drawRange.count !== ranges[t].count) {
      tier.current = t; shown.current = visible;
      model.built.geometry.setDrawRange(ranges[t].start, visible ? ranges[t].count : 0);
    }
  };
  useFrame(applyTier);
  useEffect(() => { tier.current = 0; applyTier(); invalidate(); }, [model, refPx]); // eslint-disable-line react-hooks/exhaustive-deps

  // Ink follows the roof colour of the block: selected (dark roof) and hovered roofs get their own contrast ink.
  const inkFor = (id: string) => {
    const block = model?.byId.get(id);
    if (block?.customInk) return block.customInk;
    if (id === selectedRef.current) return selectedInk;
    if (id === hovered.current) return hoverInk;
    return block ? roofInk(block.color) : selectedInk;
  };
  useEffect(() => {
    if (!model) return;
    const id = selectedId; if (id) model.built.setInk(id, inkFor(id));
    invalidate();
    return () => { if (id) { const b = model.byId.get(id); model.built.setInk(id, b?.customInk ?? (hovered.current === id ? hoverInk : roofInk(b?.color ?? '#FFFFFF'))); } };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model, selectedId, invalidate]);
  useEffect(() => {
    hover.current.set = id => {
      if (!model) return;
      const previous = hovered.current; hovered.current = id;
      if (previous) model.built.setInk(previous, inkFor(previous));
      if (id) model.built.setInk(id, inkFor(id));
      invalidate();
    };
    return () => { hover.current.set = () => {}; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model, hover, invalidate]);

  // Dev/test only: exposes the laid-out labels and renderer stats to browser checks. Ships nothing in production.
  useEffect(() => {
    if (!model || typeof window === 'undefined' || process.env.NODE_ENV === 'production') return;
    const labels = (tierIndex = 0) => model.tiers[tierIndex]?.map(layout => ({ ...layout, polygon: model.byId.get(layout.id)?.polygon, name: model.byId.get(layout.id)?.name, code: model.byId.get(layout.id)?.code, color: model.byId.get(layout.id)?.color, customInk: model.byId.get(layout.id)?.customInk })) ?? [];
    /** Re-plans every tier with the given options forced on all blocks (e.g. { size: 'larger' }); for overflow checks only, nothing is rendered. */
    const layoutWith = (patch: Partial<Pick<RoofNameBlock, 'hidden' | 'content' | 'size'>>) => {
      const variant = blocks.map(block => ({ ...block, ...patch }));
      const tiers = planRoofLayouts(planKey(floorId, language, refPx, variant), variant, measurer!.measure, refPx, ROOF_TIER_ZOOMS.length);
      return tiers.map(layouts => layouts.map(layout => ({ ...layout, polygon: model.byId.get(layout.id)?.polygon, code: model.byId.get(layout.id)?.code, color: model.byId.get(layout.id)?.color })));
    };
    (window as unknown as { __roofNames?: unknown }).__roofNames = {
      floorId, language, labels, layoutWith, stats: model.built.stats, tiers: model.tiers.length,
      project: (id: string) => {
        const layout = model.tiers[0].find(item => item.id === id); const block = model.byId.get(id); if (!layout || !block) return null;
        const rect = gl.domElement.getBoundingClientRect(); const v = new THREE.Vector3((layout.center[0] - center[0]) / 100, block.top, (layout.center[1] - center[1]) / 100).project(camera);
        return { x: rect.left + (v.x + 1) / 2 * rect.width, y: rect.top + (1 - v.y) / 2 * rect.height };
      },
      /** Draw calls of one frame with and without the roof text mesh, plus GPU texture count. */
      drawCalls: () => {
        const mesh = meshRef.current; if (!mesh) return null;
        const render = () => { gl.render(scene, camera); return gl.info.render.calls; };
        mesh.visible = true; const withText = render(); mesh.visible = false; const without = render(); mesh.visible = true; invalidate();
        return { withText, without, textCalls: withText - without, textures: gl.info.memory.textures, geometries: gl.info.memory.geometries };
      },
      renderFrames: () => gl.info.render.frame, zoom: () => (camera as THREE.OrthographicCamera).zoom, size,
    };
  }, [model, floorId, language, camera, gl, scene, invalidate, center, size]);

  if (!model) return null;
  return <mesh ref={meshRef} geometry={model.built.geometry} material={model.built.material} renderOrder={6} frustumCulled={false} raycast={noRaycast} />;
}
