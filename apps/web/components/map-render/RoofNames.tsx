'use client';
// Owns: room names drawn flat on block roofs as one textured mesh per floor+language (one draw call), its zoom-tier switch,
// selection/hover ink colour and GPU cleanup. The mesh is never raycast, so clicks reach the block underneath.
// Hidden in forced colours, as before, but the logos (RoofLogos.tsx, D130) stay in their places there: they share this component's layouts and zoom tier.
// Does not own: text layout (roofTextLayout.ts, roofPlan.ts), atlas/geometry building (roofNamesModel.ts), room selection.
import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { Language, Point } from '@wayfinding/map-engine';
import { roofInkForState } from './roofInk';
import { DEFAULT_AZIMUTH } from './mapTurn';
import { useMapTheme } from '../a11y/a11y-store';
import { buildRoofNamesModel } from './roofNamesModel';
import { sharedCanvasMeasure } from './roofMeasure';
import { ROOF_TIER_ZOOMS, hasPlannedTiers, planKey, planRoofLayouts, roofPlanStepper } from './roofPlan';
import { roofModelKey, takeWarmRoofModel } from './roofModelCache';
import { cancelIdle, enqueueIdle } from '../../lib/idle-queue';
import type { RoofNameBlock } from './labelModel';
import type { Obstacle } from './roofTextLayout';
import { registerFadeTarget } from './followFade';
import { RoofLogos } from './RoofLogos';
import { highContrastMapPalette } from '../palette';

/** BlockShape reports pointer hover here; RoofNames installs the handler. */
export interface RoofHoverHandle { set: (id: string | null) => void }
const noRaycast = () => {};
const rightAxis = new THREE.Vector3();
/** The direction the drawn camera is turned to, from its own right-hand side (also the Follow view's, which borrows this camera's quaternion). */
export const drawnAzimuth = (camera: THREE.Camera) => { rightAxis.set(1, 0, 0).applyQuaternion(camera.quaternion); return rightAxis.lengthSq() ? Math.atan2(-rightAxis.z, rightAxis.x) : DEFAULT_AZIMUTH; };

export function RoofNames({ blocks, obstacles, floorId, language, center, selectedId, forcedColors, refPx, hover, fixedTier = false, active = true, logosReady = true }: {
  blocks: RoofNameBlock[]; /** Every block's roof on the floor: roof text never covers another roof (D041). Absent: only the label blocks. */ obstacles?: readonly Obstacle[]; floorId: string; language: Language; center: Point; selectedId: string | null; forcedColors: boolean; refPx: number; hover: MutableRefObject<RoofHoverHandle>;
  /** False while the floor is hidden: no per-frame work and no dev hooks. */
  active?: boolean;
  /** The floor has been in a frame, so the logos may start to load (D130). */
  logosReady?: boolean;
  /** CMS preview: tier 0 layout only, no zoom-based tier switch or hiding (the preview camera is far closer than the map's). */
  fixedTier?: boolean;
}) {
  const { camera, gl, scene, invalidate, size } = useThree();
  const theme = useMapTheme();
  const meshRef = useRef<THREE.Mesh>(null);
  const hasLogos = useMemo(() => blocks.some(block => block.logo), [blocks]);
  /** Nothing to lay out: forced colours show no names, only logos. */
  const hidden = !blocks.length || forcedColors && !hasLogos;
  const key = useMemo(() => planKey(floorId, language, refPx, blocks), [floorId, language, refPx, blocks]);
  const [grown, setGrown] = useState<string | null>(null);
  const tierCount = fixedTier ? 1 : grown === key || hasPlannedTiers(key, ROOF_TIER_ZOOMS.length) ? ROOF_TIER_ZOOMS.length : 1;
  // Higher zoom tiers are planned in idle slices after the first paint (or were planned ahead by floorWarmup.ts), so a floor switch only pays for tier 0.
  useEffect(() => {
    if (hidden || fixedTier || tierCount === ROOF_TIER_ZOOMS.length) return;
    let remaining = () => 0;
    const planner = roofPlanStepper(key, blocks, sharedCanvasMeasure().measure, refPx, ROOF_TIER_ZOOMS.length, () => remaining() > 2, obstacles);
    enqueueIdle({ key: `roof-grow:${key}`, step: time => { remaining = time; if (!planner.step()) return false; setGrown(key); return true; } });
    return () => cancelIdle('roof-grow:');
  }, [key, tierCount, hidden, fixedTier, blocks, refPx, obstacles]);
  const plan = useMemo(() => {
    if (hidden) return null;
    const tiers = planRoofLayouts(key, blocks, sharedCanvasMeasure().measure, refPx, tierCount, obstacles);
    const byId = new Map(blocks.map(block => [block.id, block]));
    return { tiers, byId, topOf: (id: string) => byId.get(id)?.top };
  }, [hidden, key, blocks, obstacles, refPx, tierCount]);
  /** What each logo stands on, as blockColours.ts paints it. */
  const roofOf = useMemo(() => (id: string) => forcedColors ? highContrastMapPalette.room : theme.color(plan?.byId.get(id)?.color ?? '#FFFFFF'), [plan, theme, forcedColors]);
  const model = useMemo(() => {
    if (forcedColors || !plan) return null;
    const measurer = sharedCanvasMeasure(); const { tiers, byId } = plan;
    return { built: takeWarmRoofModel(roofModelKey(key, tierCount, center), theme) ?? buildRoofNamesModel(tiers, id => { const b = byId.get(id); return b && { top: b.top, ink: roofInkForState('normal', theme.color(b.color), b.customInk, theme.palette.hover) }; }, center, measurer), tiers, byId };
  }, [forcedColors, plan, key, tierCount, center, theme]);
  useEffect(() => () => model?.built.dispose(), [model]);
  useEffect(() => { if (!model) return; const unregister = registerFadeTarget((id, opacity) => { model.built.setFade(id, opacity); invalidate(); }); return unregister; }, [model, invalidate]);

  const tier = useRef(0); const lastZoom = useRef(Number.NaN);
  const selectedRef = useRef(selectedId); selectedRef.current = selectedId;
  const hovered = useRef<string | null>(null);
  const applyTier = () => {
    if (!plan || fixedTier) return;
    const count = plan.tiers.length; const zoom = (camera as THREE.OrthographicCamera).zoom;
    if (zoom === lastZoom.current) return; // the tier depends on the zoom alone
    lastZoom.current = zoom;
    let t = Math.min(tier.current, count - 1);
    while (t + 1 < count && zoom >= refPx * ROOF_TIER_ZOOMS[t + 1]) t++;
    while (t > 0 && zoom < refPx * ROOF_TIER_ZOOMS[t] * .9) t--;
    // D041: roof text is never hidden by zoom.
    const range = model?.built.tierRanges[t];
    if (range && (t !== tier.current || model.built.geometry.drawRange.count !== range.count)) model.built.geometry.setDrawRange(range.start, range.count);
    tier.current = t;
  };
  const turnedTo = useRef<{ model: unknown; azimuth: number }>({ model: null, azimuth: 0 });
  useFrame(() => {
    if (!active) return;
    applyTier();
    if (!model) return;
    const azimuth = drawnAzimuth(camera); const last = turnedTo.current;
    if (last.model === model && Math.abs(azimuth - last.azimuth) < 1e-4) return;
    turnedTo.current = { model, azimuth }; model.built.turn(azimuth);
  });
  useEffect(() => { tier.current = 0; lastZoom.current = Number.NaN; applyTier(); invalidate(); }, [plan, model, refPx, active]); // eslint-disable-line react-hooks/exhaustive-deps

  // Ink follows the roof state: selected is always white, a custom CMS colour applies to the normal and hover roofs, otherwise automatic contrast ink.
  const inkFor = (id: string) => {
    const block = model?.byId.get(id);
    const state = id === selectedRef.current ? 'selected' : id === hovered.current ? 'hover' : 'normal';
    return roofInkForState(state, theme.color(block?.color ?? '#FFFFFF'), block?.customInk, theme.palette.hover);
  };
  useEffect(() => {
    if (!model) return;
    const id = selectedId; if (id) model.built.setInk(id, inkFor(id));
    invalidate();
    return () => { if (id) { const b = model.byId.get(id); model.built.setInk(id, roofInkForState(hovered.current === id ? 'hover' : 'normal', theme.color(b?.color ?? '#FFFFFF'), b?.customInk, theme.palette.hover)); } };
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
    if (!active || !model || typeof window === 'undefined' || process.env.NODE_ENV === 'production') return;
    const labels = (tierIndex = 0) => model.tiers[tierIndex]?.map(layout => ({ ...layout, polygon: model.byId.get(layout.id)?.polygon, name: model.byId.get(layout.id)?.name, code: model.byId.get(layout.id)?.code, color: model.byId.get(layout.id)?.color, customInk: model.byId.get(layout.id)?.customInk })) ?? [];
    /** Each label's text quads in canvas CSS px as drawn by the live camera (independent of the layout's own maths), for overlap and size checks. */
    const screen = (tierIndex = 0) => { camera.updateMatrixWorld(); const rect = gl.domElement.getBoundingClientRect(); const v = new THREE.Vector3();
      return model.tiers[tierIndex]?.map(layout => { const top = (model.byId.get(layout.id)?.top ?? 0) + .03; return { id: layout.id, mode: layout.mode, emPx: layout.emPx, quads: layout.lines.map(line => line.quad.map(([x, y]) => { v.set((x - center[0]) / 100, top, (y - center[1]) / 100).project(camera); return [(v.x + 1) / 2 * rect.width, (1 - v.y) / 2 * rect.height]; })) }; }) ?? []; };
    /** Every block's roof polygon in canvas CSS px as drawn by the live camera, for text-over-roof checks. */
    const roofs = () => { camera.updateMatrixWorld(); const rect = gl.domElement.getBoundingClientRect(); const v = new THREE.Vector3(); return (obstacles ?? []).map(o => ({ id: o.id, poly: o.polygon.map(([x, y]) => { v.set((x - center[0]) / 100, o.top, (y - center[1]) / 100).project(camera); return [(v.x + 1) / 2 * rect.width, (1 - v.y) / 2 * rect.height]; }) })); };
    /** Re-plans every tier with the given options forced on all blocks (e.g. { size: 'larger' }); for overflow checks only, nothing is rendered. */
    const layoutWith = (patch: Partial<Pick<RoofNameBlock, 'hidden' | 'content' | 'size'>>, count: number = ROOF_TIER_ZOOMS.length) => {
      const variant = blocks.map(block => ({ ...block, ...patch }));
      const tiers = planRoofLayouts(planKey(floorId, language, refPx, variant), variant, sharedCanvasMeasure().measure, refPx, count, obstacles);
      return tiers.map(layouts => layouts.map(layout => ({ ...layout, polygon: model.byId.get(layout.id)?.polygon, code: model.byId.get(layout.id)?.code, color: model.byId.get(layout.id)?.color })));
    };
    (window as unknown as { __roofNames?: unknown }).__roofNames = {
      floorId, language, center, labels, screen, roofs, layoutWith, stats: model.built.stats, tiers: model.tiers.length,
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
      drawRange: () => model.built.geometry.drawRange.count, tier: () => tier.current, refPx, renderFrames: () => gl.info.render.frame, zoom: () => (camera as THREE.OrthographicCamera).zoom, size,
    };
  }, [active, model, floorId, language, camera, gl, scene, invalidate, center, size, obstacles]);

  return <>
    {model && <mesh ref={meshRef} geometry={model.built.geometry} material={model.built.material} renderOrder={6} frustumCulled={false} raycast={noRaycast} />}
    {plan && hasLogos && <RoofLogos tiers={plan.tiers} topOf={plan.topOf} roofOf={roofOf} selectedId={selectedId} selectedRoof={forcedColors ? highContrastMapPalette.selection : theme.palette.selection} center={center} tier={tier} active={active} ready={logosReady} />}
  </>;
}
