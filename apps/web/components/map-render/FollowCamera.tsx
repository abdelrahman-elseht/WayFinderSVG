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
import type { BlockBatchMesh } from './BlockBatch';
import type { PopupBridge } from '../room-popup/popupBridge';
import { driveRoomPopup } from './RoomPopupDriver';
import { clearBlockFades, fadeTargetCount, setBlockFade, setTransparentBlocks } from './followFade';
import {
  FOLLOW_PARAMS, blendPose, blocksSight, chasePose, createOccluder, createPose, dampAngle, dampFactor, overviewPose, routeHeading, smoothstep,
  type Occluder,
} from './followCameraModel';

const SCALE = 100;
type FadeEntry = { id: string; occluder: Occluder; opacity: number };
/** Roof text and door leaves register in followFade.ts so they fade together with their block. */

// Block fading is an attribute write inside the block batch (BlockBatch.tsx registers on followFade.ts); nothing here touches a material.
function setOpacity(entry: FadeEntry, opacity: number) {
  entry.opacity = opacity;
  setBlockFade(entry.id, opacity);
}

export function FollowCamera({ active, visual, liveReveal, tip, center, blocks, floorId, popup, onSettled }: {
  /** Chase while true; ease back to the overview camera while false. */
  active: boolean; visual: VisualRoute | undefined; liveReveal: MutableRefObject<number>; tip: RouteTip;
  center: [number, number]; blocks: MapBlock[]; floorId: string; onSettled: () => void;
  /** Room pop-up: while this camera draws, it drives the pop-up with its own camera and the remaining route length (D034). */
  popup?: PopupBridge;
}) {
  const overview = useThree(state => state.camera) as THREE.OrthographicCamera;
  const state = useRef({
    k: 0, intro: true, heading: 0, headingReady: false, chaseReady: false, floorId, visual: undefined as VisualRoute | undefined,
    overviewPose: createPose(), chaseDesired: createPose(), chaseSmooth: createPose(), shown: createPose(),
    remaining: Infinity, ground: new THREE.Vector3(), dir: new THREE.Vector3(), settled: false, savedQuaternion: new THREE.Quaternion(), borrowed: false, lastReveal: -1,
  }).current;
  const camera = useMemo(() => new THREE.PerspectiveCamera(FOLLOW_PARAMS.fovDeg, 1, .05, 400), []);
  const forced = useRef(new Set<string>()); // dev/test only: blocks held faded by browser checks
  const fades = useRef<FadeEntry[]>([]);
  const fadesStale = useRef(true);
  const onSettledRef = useRef(onSettled); onSettledRef.current = onSettled;
  const occluders = useMemo(() => blocks.filter(block => block.height > .3).map(block => ({ id: block.id, occluder: createOccluder(block.polygon, block.height, center, SCALE) })), [blocks, center]);

  const restore = () => { fades.current = []; clearBlockFades(); };
  // While mounted this camera is the one drawn, so it (not the scene's driver) projects the room pop-up.
  useEffect(() => { if (!popup) return; popup.followMounted = true; return () => { popup.followMounted = false; popup.invalidate?.(); }; }, [popup]);
  // New floor or new block set: rebuild the entries on the next frame.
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
    (window as unknown as { __follow?: unknown }).__follow = { blend: () => state.k, camera: () => camera, faded: () => fades.current.filter(entry => entry.opacity < .999).map(entry => entry.id), fadeTargets: () => fadeTargetCount(), entries: () => fades.current.length, scene: () => getState().scene, forceFade: (ids: string[]) => { forced.current = new Set(ids); invalidate(); }, sight: () => { const scene = getState().scene; const batches: BlockBatchMesh[] = []; scene.traverse(o => { const batch = o.userData?.blockBatch as BlockBatchMesh | undefined; if (batch?.picking) batches.push(batch); }); const from = camera.position.clone(); const to = new THREE.Vector3(tip.x, .1, tip.z); const dir = to.clone().sub(from); const len = dir.length(); const ray = new THREE.Raycaster(from, dir.normalize(), 0, len); return batches.flatMap(batch => batch.idsHitBy(ray)); }, occluders: () => occluders.length };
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
      state.remaining = Math.max(0, visual.sourceLength - arc);
      const target = routeHeading(visual, arc, FOLLOW_PARAMS.lookAheadPlan, state.heading);
      if (!state.headingReady) { state.heading = target; state.headingReady = true; } else state.heading = dampAngle(state.heading, target, FOLLOW_PARAMS.headingRate, dt);
      chasePose(tip.x, tip.z, state.heading, state.chaseDesired);
      if (!state.chaseReady) { Object.assign(state.chaseSmooth, state.chaseDesired); state.chaseReady = true; } else blendPose(state.chaseSmooth, state.chaseDesired, dampFactor(FOLLOW_PARAMS.positionRate, dt), state.chaseSmooth);
    }
    // D039: Follow view is the default view, so the first chase frame of a mounted camera is the chase pose, not a pass through the whole-route overview.
    if (chasing && state.intro) { state.k = 1; state.intro = false; }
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
    if (popup) driveRoomPopup(popup, camera, size, { k: state.k, remaining: state.remaining, routeLength: visual?.sourceLength ?? 0, dt });

    // Fade blocks that sit between the camera and the arrow; only the per-block opacity moves (the batch's ghost mesh is already compiled).
    if (fadesStale.current) {
      restore();
      for (const { id, occluder } of occluders) fades.current.push({ id, occluder, opacity: 1 });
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
    } else {
      state.settled = false;
      // D041: a paused or released camera stays where it is. Once the chase pose has converged, the reveal has not moved and nothing is fading, no further frame is requested (the loop is on demand then).
      const near = (a: number, b: number) => Math.abs(a - b) < 1e-3;
      const at = state.chaseSmooth; const goal = state.chaseDesired;
      const idle = chasing && state.k > .999 && state.lastReveal === liveReveal.current && !fading && near(at.px, goal.px) && near(at.py, goal.py) && near(at.pz, goal.pz) && near(at.tx, goal.tx) && near(at.tz, goal.tz);
      if (!idle) invalidate();
    }
    state.lastReveal = liveReveal.current;
  }, 1);
  return null;
}
