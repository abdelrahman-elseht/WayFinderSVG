'use client';
// Owns: the route underlay + core lines and the tip arrow, drawn from one preallocated geometry and revealed per frame.
// Progress never goes through React: useFrame changes instanceCount and the tip vertex only.
// Does not own: playback timing (../WayfindingApp.tsx), endpoint pins (../RouteEndpointPin.tsx), reveal maths (routeReveal.ts).
import { useEffect, useLayoutEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { Line2, LineGeometry, LineMaterial } from 'three-stdlib';
import type { VisualRoute } from '../../../../packages/routing/src/visual-route';
import { highContrastMapPalette } from '../palette';
import { useMapTheme } from '../a11y/a11y-store';
import { BLOCK_HEIGHT } from '../blockFootprint';
import { BLOCK_BASE_Y } from './blockBatchModel';
import { rideLevelAt, type RideVisualRoute } from './escalatorRide';
import { effectiveReveal } from './routeReveal';
import { createReveal, revealRoute } from './routeReveal';

const SCALE = 100;
/** Route line widths in CSS px at 1080p (D038); they grow with the app's 4K factor --qa-scale like the rest of the screen furniture. */
const CORE_PX = 8; const UNDERLAY_PX = 14;
const LINE_Y = .095;
/** Transparent so the route sorts with the other transparent objects by renderOrder (20+): the escalator model is transparent, and an opaque line drew before it and was painted over (D048). Opacity stays 1, no depth write. */
export const ROUTE_MATERIAL = { transparent: true, depthTest: true, depthWrite: false } as const;
/** Line height on the escalator treads (landmarkModels.ts: treads rise from .14 to .66 of the block height); level 0 = low landing, 1 = high. */
/** Grey of the walked part: clearly weaker than the route colour, 3:1 against its white edge. */
const WALKED = '#8a97a3';
const treadY = (level: number) => BLOCK_BASE_Y + (.14 + .52 * level) * BLOCK_HEIGHT + .035;
const arrowShape = (() => { const shape = new THREE.Shape(); shape.moveTo(.16, 0); shape.lineTo(-.12, -.12); shape.lineTo(-.12, .12); shape.closePath(); return shape; })();

/** Latest revealed tip in scene units; `valid` is false while no line is mounted. */
export interface RouteTip { x: number; z: number; valid: boolean }

export function RouteLine({ visual, center, forcedColors, color, reveal, liveReveal, playing, tip, role = 'route' }: {
  /** A phone draws two: `ahead` is the whole line without the arrow, `walked` greys what lies behind the arrow (feature 3). */ role?: 'route' | 'ahead' | 'walked';
  visual: VisualRoute; center: [number, number]; forcedColors: boolean; color: string;
  /** Reveal used when not playing; while playing the line follows liveReveal.current. */
  reveal: number; liveReveal?: MutableRefObject<number>; playing: boolean; tip?: RouteTip;
}) {
  const { size, invalidate } = useThree();
  const rig = useMemo(() => {
    const points = visual.points;
    const positions = new Float32Array(points.length * 3);
    // Height per vertex: flat, except the vertices of an escalator ride (D048), which sit on the treads.
    const heights = points.map((_, index) => { const level = rideLevelAt(visual as RideVisualRoute, index); return Number.isNaN(level) ? LINE_Y : treadY(level); });
    points.forEach(([x, y], index) => { positions[index * 3] = (x - center[0]) / SCALE; positions[index * 3 + 1] = heights[index]; positions[index * 3 + 2] = (y - center[1]) / SCALE; });
    const geometry = new LineGeometry();
    geometry.setPositions(positions);
    const underlay = new LineMaterial({ linewidth: UNDERLAY_PX, worldUnits: false, ...ROUTE_MATERIAL });
    const core = new LineMaterial({ linewidth: CORE_PX, worldUnits: false, ...ROUTE_MATERIAL });
    const makeLine = (material: LineMaterial, order: number) => {
      const line = new Line2(geometry, material);
      line.name = 'route-line'; line.renderOrder = order; line.frustumCulled = false;
      return line;
    };
    return { geometry, underlay, core, lines: [makeLine(underlay, role === 'walked' ? 21.2 : 20), makeLine(core, role === 'walked' ? 21.4 : 21)], positions, heights, lastReveal: Number.NaN, modified: -1, reveal: createReveal() };
  }, [visual, center, role]);
  const arrow = useRef<THREE.Mesh>(null);
  const theme = useMapTheme();
  const forced = forcedColors ? highContrastMapPalette : theme.palette;

  useEffect(() => () => { rig.geometry.dispose(); rig.underlay.dispose(); rig.core.dispose(); }, [rig]);
  useEffect(() => {
    rig.underlay.resolution.set(size.width, size.height); rig.core.resolution.set(size.width, size.height);
    // --qa-scale changes with the viewport width (a media query), so it is read again when the canvas size changes.
    const unit = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--qa-scale')) || 1;
    rig.underlay.linewidth = UNDERLAY_PX * unit; rig.core.linewidth = CORE_PX * unit;
    invalidate();
  }, [rig, size.width, size.height, invalidate]);
  useEffect(() => { rig.underlay.color.set(forced.routeUnderlay); rig.core.color.set(role === 'walked' ? forcedColors ? highContrastMapPalette.outline : theme.color(WALKED) : forcedColors ? highContrastMapPalette.route : color); }, [rig, forced, forcedColors, color, role, theme]);
  useEffect(() => () => { if (tip) tip.valid = false; }, [tip]);
  // Demand frameloop: a changed static reveal or route needs one frame to apply.
  useLayoutEffect(() => { rig.lastReveal = Number.NaN; invalidate(); }, [rig, reveal, playing, invalidate]);

  useFrame(() => {
    const progress = playing && liveReveal ? effectiveReveal(visual, liveReveal) : reveal;
    if (progress === rig.lastReveal) return;
    rig.lastReveal = progress;
    const result = revealRoute(visual, progress, rig.reveal);
    const buffer = (rig.geometry.attributes.instanceEnd as THREE.InterleavedBufferAttribute).data;
    const array = buffer.array as Float32Array;
    const points = visual.points;
    // Restore the vertex a previous partial reveal moved, then move the new tip.
    if (rig.modified >= 0 && rig.modified < points.length - 1) {
      const end = rig.modified * 6 + 3;
      array[end] = rig.positions[(rig.modified + 1) * 3]; array[end + 1] = rig.heights[rig.modified + 1]; array[end + 2] = rig.positions[(rig.modified + 1) * 3 + 2];
    }
    rig.modified = -1;
    const tipX = (result.tipX - center[0]) / SCALE; const tipZ = (result.tipY - center[1]) / SCALE;
    // Tip height: along the last revealed segment between its end heights (flat everywhere except on an escalator ride).
    let tipY = LINE_Y;
    if (result.segments > 0) {
      const s = result.segments; const y0 = rig.heights[s - 1]; const y1 = rig.heights[s];
      if (y0 === y1) tipY = y0;
      else if (!result.tipInterpolated) tipY = y1;
      else {
        const run = Math.hypot(rig.positions[s * 3] - rig.positions[(s - 1) * 3], rig.positions[s * 3 + 2] - rig.positions[(s - 1) * 3 + 2]);
        tipY = y0 + (y1 - y0) * (run > 0 ? Math.min(1, Math.hypot(tipX - rig.positions[(s - 1) * 3], tipZ - rig.positions[(s - 1) * 3 + 2]) / run) : 1);
      }
    }
    if (result.tipInterpolated && result.segments > 0) {
      const end = (result.segments - 1) * 6 + 3;
      array[end] = tipX; array[end + 1] = tipY; array[end + 2] = tipZ;
      rig.modified = result.segments - 1;
    }
    buffer.needsUpdate = true;
    rig.geometry.instanceCount = result.segments;
    for (const line of rig.lines) line.visible = result.segments > 0;
    if (process.env.NODE_ENV !== 'production') (window as unknown as { __routeLineState?: unknown }).__routeLineState = { segments: result.segments, points: points.length };
    if (tip) { tip.x = tipX; tip.z = tipZ; tip.valid = true; }
    const mesh = arrow.current;
    if (mesh) {
      mesh.visible = result.segments > 0;
      if (result.segments > 0) {
        const from = (result.segments - 1) * 3;
        const angle = Math.atan2(-(tipZ - rig.positions[from + 2]), tipX - rig.positions[from]);
        mesh.position.set(tipX - Math.cos(angle) * .06, tipY + .01, tipZ + Math.sin(angle) * .06);
        mesh.rotation.set(-Math.PI / 2, 0, angle);
      }
    }
  });

  return <>
    <primitive object={rig.lines[0]} />
    <primitive object={rig.lines[1]} />
    {role !== 'ahead' && <mesh ref={arrow} renderOrder={22} visible={false}>
      <shapeGeometry args={[arrowShape]} />
      <meshBasicMaterial color={forcedColors ? highContrastMapPalette.route : color} transparent depthTest depthWrite={false} />
    </mesh>}
  </>;
}
