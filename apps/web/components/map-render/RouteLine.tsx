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
import { createReveal, revealRoute } from './routeReveal';

const SCALE = 100;
/** Route line widths in CSS px at 1080p (D038); they grow with the app's 4K factor --qa-scale like the rest of the screen furniture. */
const CORE_PX = 8; const UNDERLAY_PX = 14;
const LINE_Y = .095;
const arrowShape = (() => { const shape = new THREE.Shape(); shape.moveTo(.16, 0); shape.lineTo(-.12, -.12); shape.lineTo(-.12, .12); shape.closePath(); return shape; })();

/** Latest revealed tip in scene units; `valid` is false while no line is mounted. */
export interface RouteTip { x: number; z: number; valid: boolean }

export function RouteLine({ visual, center, forcedColors, color, reveal, liveReveal, playing, tip }: {
  visual: VisualRoute; center: [number, number]; forcedColors: boolean; color: string;
  /** Reveal used when not playing; while playing the line follows liveReveal.current. */
  reveal: number; liveReveal?: MutableRefObject<number>; playing: boolean; tip?: RouteTip;
}) {
  const { size, invalidate } = useThree();
  const rig = useMemo(() => {
    const points = visual.points;
    const positions = new Float32Array(points.length * 3);
    points.forEach(([x, y], index) => { positions[index * 3] = (x - center[0]) / SCALE; positions[index * 3 + 1] = LINE_Y; positions[index * 3 + 2] = (y - center[1]) / SCALE; });
    const geometry = new LineGeometry();
    geometry.setPositions(positions);
    const underlay = new LineMaterial({ linewidth: UNDERLAY_PX, worldUnits: false, depthTest: true, depthWrite: false });
    const core = new LineMaterial({ linewidth: CORE_PX, worldUnits: false, depthTest: true, depthWrite: false });
    const makeLine = (material: LineMaterial, order: number) => {
      const line = new Line2(geometry, material);
      line.name = 'route-line'; line.renderOrder = order; line.frustumCulled = false;
      return line;
    };
    return { geometry, underlay, core, lines: [makeLine(underlay, 20), makeLine(core, 21)], positions, lastReveal: Number.NaN, modified: -1, reveal: createReveal() };
  }, [visual, center]);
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
  useEffect(() => { rig.underlay.color.set(forced.routeUnderlay); rig.core.color.set(forcedColors ? highContrastMapPalette.route : color); }, [rig, forced, forcedColors, color]);
  useEffect(() => () => { if (tip) tip.valid = false; }, [tip]);
  // Demand frameloop: a changed static reveal or route needs one frame to apply.
  useLayoutEffect(() => { rig.lastReveal = Number.NaN; invalidate(); }, [rig, reveal, playing, invalidate]);

  useFrame(() => {
    const progress = playing && liveReveal ? liveReveal.current : reveal;
    if (progress === rig.lastReveal) return;
    rig.lastReveal = progress;
    const result = revealRoute(visual, progress, rig.reveal);
    const buffer = (rig.geometry.attributes.instanceEnd as THREE.InterleavedBufferAttribute).data;
    const array = buffer.array as Float32Array;
    const points = visual.points;
    // Restore the vertex a previous partial reveal moved, then move the new tip.
    if (rig.modified >= 0 && rig.modified < points.length - 1) {
      const end = rig.modified * 6 + 3;
      array[end] = rig.positions[(rig.modified + 1) * 3]; array[end + 1] = LINE_Y; array[end + 2] = rig.positions[(rig.modified + 1) * 3 + 2];
    }
    rig.modified = -1;
    const tipX = (result.tipX - center[0]) / SCALE; const tipZ = (result.tipY - center[1]) / SCALE;
    if (result.tipInterpolated && result.segments > 0) {
      const end = (result.segments - 1) * 6 + 3;
      array[end] = tipX; array[end + 1] = LINE_Y; array[end + 2] = tipZ;
      rig.modified = result.segments - 1;
    }
    buffer.needsUpdate = true;
    rig.geometry.instanceCount = result.segments;
    for (const line of rig.lines) line.visible = result.segments > 0;
    if (tip) { tip.x = tipX; tip.z = tipZ; tip.valid = true; }
    const mesh = arrow.current;
    if (mesh) {
      mesh.visible = result.segments > 0;
      if (result.segments > 0) {
        const from = (result.segments - 1) * 3;
        const angle = Math.atan2(-(tipZ - rig.positions[from + 2]), tipX - rig.positions[from]);
        mesh.position.set(tipX - Math.cos(angle) * .06, .105, tipZ + Math.sin(angle) * .06);
        mesh.rotation.set(-Math.PI / 2, 0, angle);
      }
    }
  });

  return <>
    <primitive object={rig.lines[0]} />
    <primitive object={rig.lines[1]} />
    <mesh ref={arrow} renderOrder={22} visible={false}>
      <shapeGeometry args={[arrowShape]} />
      <meshBasicMaterial color={forcedColors ? highContrastMapPalette.route : color} depthTest depthWrite={false} />
    </mesh>
  </>;
}
