'use client';
// Owns: the Low reach map pad inside the canvas (D036): installs the PadBridge implementations that move the EXISTING orthographic camera and its
// OrbitControls target (pan, zoom, turn) with a short eased step, a smooth hold, or an instant move for reduced motion, and pans a room into view
// for room stepping. It only writes camera, target and zoom from the render loop (useFrame + invalidate while a move runs): no React state, no
// extra drawing, and nothing is mounted unless the strip is on (FloorMap.tsx).
// Does not own: the maths and limits (padModel.ts), the camera setup, controls and Follow view (../FloorMap.tsx, FollowCamera.tsx), the buttons (../low-reach/).
import { useEffect, useRef, type RefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsType } from 'three-stdlib';
import type { Point } from '@wayfinding/map-engine';
import type { PadBridge } from './padBridge';
import { PAD_HOLD, PAD_STEP, applyCommand, blendPose, clampPose, easeOut, holdRates, inComfortableView, type PadCommand, type PadPose, type PadView } from './padModel';

const SCALE = 100;

export function PadCamera({ bridge, controls, center, width, depth, cameraOffset, disabled }: {
  bridge: PadBridge; controls: RefObject<OrbitControlsType | null>; center: Point;
  /** Floor size in scene units and the default camera offset (FloorMap.tsx CAMERA_OFFSET). */
  width: number; depth: number; cameraOffset: THREE.Vector3;
  /** True while the Follow view chase camera owns the camera. */
  disabled: boolean;
}) {
  const { camera, size, invalidate } = useThree();
  const radius = Math.hypot(cameraOffset.x, cameraOffset.z);
  const view = useRef<PadView>({ viewWidth: 1, viewHeight: 1, elevation: 1, defaultAzimuth: 0, halfWidth: 0, halfDepth: 0 });
  view.current = { viewWidth: size.width, viewHeight: size.height, elevation: Math.atan2(cameraOffset.y, radius), defaultAzimuth: Math.atan2(cameraOffset.x, cameraOffset.z), halfWidth: width / 2, halfDepth: depth / 2 };
  const run = useRef<{ from: PadPose; to: PadPose; startedAt: number } | null>(null);
  const held = useRef<PadCommand | null>(null);
  const disabledRef = useRef(disabled); disabledRef.current = disabled;

  const current = (): PadPose => {
    const target = controls.current?.target ?? new THREE.Vector3();
    return { x: target.x, z: target.z, zoom: (camera as THREE.OrthographicCamera).zoom, azimuth: Math.atan2(camera.position.x - target.x, camera.position.z - target.z) };
  };
  const write = (pose: PadPose) => {
    const next = clampPose(pose, view.current);
    const ortho = camera as THREE.OrthographicCamera;
    controls.current?.target.set(next.x, 0, next.z);
    camera.position.set(next.x + radius * Math.sin(next.azimuth), cameraOffset.y, next.z + radius * Math.cos(next.azimuth));
    camera.lookAt(next.x, 0, next.z);
    ortho.zoom = next.zoom; ortho.updateProjectionMatrix();
    controls.current?.update();
    invalidate();
  };

  useEffect(() => {
    bridge.step = (command, reduced) => {
      if (disabledRef.current) return;
      bridge.lastUsed = performance.now();
      const base = run.current?.to ?? current();
      const to = applyCommand(base, command, view.current);
      if (reduced) { run.current = null; write(to); return; }
      run.current = { from: current(), to, startedAt: performance.now() };
      invalidate();
    };
    bridge.hold = command => { if (disabledRef.current) return; held.current = command; bridge.lastUsed = performance.now(); invalidate(); };
    bridge.release = () => { held.current = null; };
    bridge.reveal = (point, reduced) => {
      if (disabledRef.current) return;
      const x = (point[0] - center[0]) / SCALE; const z = (point[1] - center[1]) / SCALE;
      const ndc = new THREE.Vector3(x, 0, z).project(camera);
      if (inComfortableView(ndc.x, ndc.y)) return;
      bridge.lastUsed = performance.now();
      const to = clampPose({ ...(run.current?.to ?? current()), x, z }, view.current);
      if (reduced) { run.current = null; write(to); return; }
      run.current = { from: current(), to, startedAt: performance.now() };
      invalidate();
    };
    return () => { bridge.step = () => {}; bridge.hold = () => {}; bridge.release = () => {}; bridge.reveal = () => {}; run.current = null; held.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bridge, camera, center, controls, invalidate]);

  useFrame((_state, delta) => {
    if (disabledRef.current) { run.current = null; held.current = null; return; }
    const move = run.current;
    if (move) {
      const progress = (performance.now() - move.startedAt) / PAD_STEP.durationMs;
      write(blendPose(move.from, move.to, easeOut(progress)));
      if (progress >= 1) run.current = null;
      invalidate();
      return;
    }
    if (held.current) {
      bridge.lastUsed = performance.now();
      write(applyCommand(current(), held.current, view.current, Math.min(delta, .05), holdRates));
      invalidate();
    }
  });

  // Dev and test only: the pad pose and whether a move is running, for browser checks. Ships nothing in production.
  useEffect(() => {
    if (process.env.NODE_ENV === 'production') return;
    (window as unknown as { __pad?: unknown }).__pad = { pose: current, running: () => !!run.current || !!held.current, limits: PAD_HOLD, view: () => view.current };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera]);
  return null;
}
