'use client';
// Owns: the Follow view chase camera (car-navigation style) for route playback: a PerspectiveCamera that rides behind the route tip,
// the hand-over to and from the orthographic overview camera, and fading of blocks that hide the arrow.
// Mounted by FloorMap only while Follow view is on and playing (or while it eases back), so with it off nothing here runs.
// While mounted it takes over rendering (priority 1) and draws with its own camera; the scene's default camera is left untouched.
// Does not own: maths (followCameraModel.ts), route tip (RouteLine.tsx), playback timing (WayfindingApp.tsx).
import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { VisualRoute } from '../../../../packages/routing/src/visual-route';
import type { MapBlock } from '../mapBlocks';
import { clampProgress } from '../routePlayback';
import type { RouteTip } from './RouteLine';
import { clearBlockFades, fadeTargetCount, setBlockFade, setTransparentBlocks } from './followFade';
import {
  FOLLOW_PARAMS, blendPose, blocksSight, chasePose, createOccluder, createPose, dampAngle, dampFactor, overviewPose, routeHeading, smoothstep,
  type Occluder,
} from './followCameraModel';

const SCALE = 100;
type FadeEntry = { id: string; occluder: Occluder; materials: THREE.Material[]; opacity: number };
/** Roof text and door leaves register in followFade.ts so they fade together with their block. */

function setOpacity(entry: FadeEntry, opacity: number) {
  entry.opacity = opacity;
  for (const material of entry.materials) { material.opacity = opacity; material.depthWrite = opacity >= .999; }
  setBlockFade(entry.id, opacity);
}

export function FollowCamera({ active, visual, liveReveal, tip, center, blocks, floorId, onSettled }: {
  /** Chase while true; ease back to the overview camera while false. */
  active: boolean; visual: VisualRoute | undefined; liveReveal: MutableRefObject<number>; tip: RouteTip;
  center: [number, number]; blocks: MapBlock[]; floorId: string; onSettled: () => void;
}) {
  const overview = useThree(state => state.camera) as THREE.OrthographicCamera;
  const state = useRef({
    k: 0, heading: 0, headingReady: false, chaseReady: false, floorId, visual: undefined as VisualRoute | undefined,
    overviewPose: createPose(), chaseDesired: createPose(), chaseSmooth: createPose(), shown: createPose(),
    ground: new THREE.Vector3(), dir: new THREE.Vector3(), settled: false, savedQuaternion: new THREE.Quaternion(), borrowed: false,
  }).current;
  const camera = useMemo(() => new THREE.PerspectiveCamera(FOLLOW_PARAMS.fovDeg, 1, .05, 400), []);
  const forced = useRef(new Set<string>()); // dev/test only: blocks held faded by browser checks
  const fades = useRef<FadeEntry[]>([]);
  const fadesStale = useRef(true);
  const onSettledRef = useRef(onSettled); onSettledRef.current = onSettled;
  const occluders = useMemo(() => blocks.filter(block => block.height > .3).map(block => ({ id: block.id, occluder: createOccluder(block.polygon, block.height, center, SCALE) })), [blocks, center]);

  const restore = () => {
    for (const entry of fades.current) {
      for (const material of entry.materials) { material.opacity = 1; material.depthWrite = true; material.transparent = false; material.needsUpdate = true; }
    }
    fades.current = []; clearBlockFades();
  };
  // New floor or new block set: the old meshes are gone, find the new ones on the next frame.
  useEffect(() => { fadesStale.current = true; }, [occluders]);
  const invalidate = useThree(state => state.invalidate);
  useEffect(() => { setTransparentBlocks(true); return () => setTransparentBlocks(false); }, []);
  // Picking: clicks and hover raycast through the camera that is actually drawn, so roofs and doors can be selected while following.
  const getState = useThree(state => state.get); const setState = useThree(state => state.set);
  useEffect(() => {
    const previous = getState().events.compute;
    const compute = (event: { offsetX: number; offsetY: number }, store: { pointer: THREE.Vector2; size: { width: number; height: number }; raycaster: THREE.Raycaster }) => {
      store.pointer.set((event.offsetX / store.size.width) * 2 - 1, -(event.offsetY / store.size.height) * 2 + 1);
      store.raycaster.setFromCamera(store.pointer, camera);
    };
    setState(state => ({ events: { ...state.events, compute: compute as typeof previous } }));
    return () => setState(state => ({ events: { ...state.events, compute: previous } }));
  }, [camera, getState, setState]);
  // Dev/test only: chase state for browser checks. Ships nothing in production.
  useEffect(() => {
    if (process.env.NODE_ENV === 'production') return;
    (window as unknown as { __follow?: unknown }).__follow = { blend: () => state.k, camera: () => camera, faded: () => fades.current.filter(entry => entry.opacity < .999).map(entry => entry.id), fadeTargets: () => fadeTargetCount(), entries: () => fades.current.length, scene: () => getState().scene, forceFade: (ids: string[]) => { forced.current = new Set(ids); invalidate(); }, sight: () => { const scene = getState().scene; const meshes: THREE.Object3D[] = []; scene.traverse(o => { if (o.userData?.mapBlock) meshes.push(o); }); const from = camera.position.clone(); const to = new THREE.Vector3(tip.x, .1, tip.z); const dir = to.clone().sub(from); const len = dir.length(); const ray = new THREE.Raycaster(from, dir.normalize(), 0, len); return ray.intersectObjects(meshes, false).map(hit => hit.object.name); }, occluders: () => occluders.length };
    return () => { delete (window as unknown as { __follow?: unknown }).__follow; };
  }, [camera, state, getState, tip, invalidate]);
  // Endpoint pins face the default camera's quaternion; during Follow view that slot holds the chase camera's, and is given back here.
  useEffect(() => () => { if (state.borrowed) overview.quaternion.copy(state.savedQuaternion); state.borrowed = false; restore(); invalidate(); }, [invalidate, overview, state]);
  // A new floor or route re-seeds the heading and, if the tip is not available yet, lets the camera rise first.
  useEffect(() => { state.headingReady = false; state.chaseReady = false; state.k = Math.min(state.k, .15); state.settled = false; }, [floorId, visual, state]);

  useFrame(({ gl, scene, size, invalidate }, delta) => {
    const dt = Math.min(delta, .05);
    if (state.borrowed) { overview.quaternion.copy(state.savedQuaternion); state.borrowed = false; }
    // Overview pose: the orthographic camera's own view, as a long lens that frames the same ground.
    overview.getWorldDirection(state.dir);
    const reach = state.dir.y < -1e-4 ? overview.position.y / -state.dir.y : 0;
    state.ground.copy(overview.position).addScaledVector(state.dir, reach);
    const toCamera = state.dir.negate();
    overviewPose([state.ground.x, 0, state.ground.z], [toCamera.x, toCamera.y, toCamera.z], (overview.top - overview.bottom) / overview.zoom, state.overviewPose);

    const chasing = active && tip.valid && !!visual && visual.points.length >= 2;
    if (chasing && visual) {
      const arc = clampProgress(liveReveal.current) * visual.sourceLength;
      const target = routeHeading(visual, arc, FOLLOW_PARAMS.lookAheadPlan, state.heading);
      if (!state.headingReady) { state.heading = target; state.headingReady = true; } else state.heading = dampAngle(state.heading, target, FOLLOW_PARAMS.headingRate, dt);
      chasePose(tip.x, tip.z, state.heading, state.chaseDesired);
      if (!state.chaseReady) { Object.assign(state.chaseSmooth, state.chaseDesired); state.chaseReady = true; } else blendPose(state.chaseSmooth, state.chaseDesired, dampFactor(FOLLOW_PARAMS.positionRate, dt), state.chaseSmooth);
    }
    const kTarget = chasing ? 1 : 0;
    state.k += (kTarget - state.k) * dampFactor(FOLLOW_PARAMS.blendRate, dt);
    if (!chasing && state.k < .02) state.k = 0;
    if (!state.chaseReady) Object.assign(state.chaseSmooth, state.overviewPose);
    blendPose(state.overviewPose, state.chaseSmooth, smoothstep(state.k), state.shown);

    const shown = state.shown;
    const aspect = size.width / Math.max(1, size.height);
    if (camera.aspect !== aspect || camera.fov !== shown.fov) { camera.aspect = aspect; camera.fov = shown.fov; camera.updateProjectionMatrix(); }
    camera.position.set(shown.px, shown.py, shown.pz); camera.lookAt(shown.tx, shown.ty, shown.tz);
    camera.updateMatrixWorld();

    // Fade blocks that sit between the camera and the arrow. Materials are made transparent once (one shader variant), then only opacity moves.
    if (fadesStale.current) {
      restore();
      const byName = new Map<string, THREE.Mesh>();
      scene.traverse(object => {
        if (object.userData?.mapBlock && (object as THREE.Mesh).isMesh) byName.set(object.name, object as THREE.Mesh);
      });
      for (const { id, occluder } of occluders) {
        const mesh = byName.get(id); if (!mesh) continue;
        const materials = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).filter(Boolean);
        for (const material of materials) { if (!material.transparent) { material.transparent = true; material.needsUpdate = true; } }
        fades.current.push({ id, occluder, materials, opacity: 1 });
      }
      fadesStale.current = false;
    }
    const seeing = chasing && state.k > .4;
    const step = dampFactor(FOLLOW_PARAMS.fadeRate, dt);
    for (const entry of fades.current) {
      const hidden = forced.current.has(entry.id) || seeing && blocksSight(entry.occluder, shown.px, shown.py, shown.pz, tip.x, .1, tip.z);
      const goal = hidden ? FOLLOW_PARAMS.fadedOpacity : 1;
      if (entry.opacity === goal) continue;
      const next = Math.abs(goal - entry.opacity) < .01 ? goal : entry.opacity + (goal - entry.opacity) * step;
      setOpacity(entry, next);
    }

    gl.render(scene, camera);
    state.savedQuaternion.copy(overview.quaternion); overview.quaternion.copy(camera.quaternion); state.borrowed = true;
    const fading = fades.current.some(entry => entry.opacity !== 1);
    if (!chasing && state.k === 0 && !fading) {
      if (!state.settled) { state.settled = true; onSettledRef.current(); }
    } else { state.settled = false; invalidate(); }
  }, 1);
  return null;
}
