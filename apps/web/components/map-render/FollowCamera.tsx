'use client';
// Owns: the Follow view chase camera (car-navigation style) for route playback: a PerspectiveCamera that rides behind the route tip,
// the hand-over to and from the orthographic overview camera, and fading of blocks that hide the arrow.
// Mounted by FloorMap only while Follow view is on and playing (or while it eases back), so with it off nothing here runs.
// While mounted it takes over rendering (priority 1) and draws with its own camera; the scene's default camera is left untouched.
// Does not own: the per-frame chase (followChase.ts), maths (followCameraModel.ts), the line drawing (RouteLine.tsx), playback timing (WayfindingApp.tsx).
import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { VisualRoute } from '../../../../packages/routing/src/visual-route';
import type { MapBlock } from '../mapBlocks';
import type { RouteTip } from './RouteLine';
import { routeLengthOf, type RideVisualRoute } from './escalatorRide';
import type { BlockBatchMesh } from './BlockBatch';
import type { PopupBridge } from '../room-popup/popupBridge';
import { driveRoomPopup } from './RoomPopupDriver';
import { frameIn, type Area } from './freeArea';
import { clearBlockFades, fadeTargetCount, setBlockFade, setTransparentBlocks } from './followFade';
import { FOLLOW_PARAMS, blocksSight, createOccluder, createPose, dampFactor, overviewPose, type Occluder } from './followCameraModel';
import { createChaseState, stepChase } from './followChase';
import { effectiveReveal } from './routeReveal';

const SCALE = 100;
const entryProbe = new THREE.Vector3();
/** Dev/test only (window.__pixelProbe = true): counts route-coloured pixels (teal, yellow or white of the route palettes) in a 120 px box around the projected tip, read from the frame just drawn, into the last __switchLog row. */
const probeBox = new Uint8Array(120 * 120 * 4);
function probeRoutePixels(gl: THREE.WebGLRenderer, aim: { x: number; z: number }, camera: THREE.PerspectiveCamera, size: { width: number; height: number }) {
  const w = window as unknown as { __pixelProbe?: boolean; __switchLog?: { routePixels?: number }[] };
  if (!w.__pixelProbe || !w.__switchLog?.length) return;
  entryProbe.set(aim.x, .1, aim.z).project(camera);
  const ratio = gl.getPixelRatio(), cx = Math.round((entryProbe.x * .5 + .5) * size.width * ratio), cy = Math.round((entryProbe.y * .5 + .5) * size.height * ratio);
  const x0 = Math.max(0, cx - 60), y0 = Math.max(0, cy - 60);
  const ctx = gl.getContext(); ctx.readPixels(x0, y0, 120, 120, ctx.RGBA, ctx.UNSIGNED_BYTE, probeBox);
  let count = 0;
  for (let i = 0; i < probeBox.length; i += 4) { const r = probeBox[i], g = probeBox[i + 1], b = probeBox[i + 2]; if (r < 110 && g > r + 45 && Math.abs(g - b) < 45) count += 1; } // teal, dark or light
  w.__switchLog[w.__switchLog.length - 1].routePixels = count;
}

/** Dev/test only: one row per drawn frame (floor shown, where the escalator entry lands on screen through the real camera, whether the route line is drawn) in window.__switchLog. */
function logSwitchFrame(state: { floorId: string; k: number; heading: number; aim: { x: number; z: number } }, visual: VisualRoute | undefined, floorId: string, center: readonly [number, number], camera: THREE.PerspectiveCamera, size: { width: number; height: number }) {
  const w = window as unknown as { __switchLog?: unknown[]; __routeLineState?: { segments: number; points: number } };
  const log = w.__switchLog ?? (w.__switchLog = []);
  const v = visual as RideVisualRoute | undefined;
  const entry = v?.ride ? v.points[0] : v?.leave ? v.points[v.points.length - 1] : undefined;
  let sx: number | null = null; let sy: number | null = null;
  if (entry) { entryProbe.set((entry[0] - center[0]) / SCALE, .1, (entry[1] - center[1]) / SCALE).project(camera); sx = (entryProbe.x * .5 + .5) * size.width; sy = (1 - (entryProbe.y * .5 + .5)) * size.height; }
  entryProbe.set(state.aim.x, .1, state.aim.z).project(camera);
  const tx = (entryProbe.x * .5 + .5) * size.width, ty = (1 - (entryProbe.y * .5 + .5)) * size.height;
  if (log.length < 4000) log.push({ t: performance.now(), floor: floorId, tx, ty, kind: v?.ride ? 'ride' : v?.leave ? 'leave' : 'plain', sx, sy, k: state.k, heading: state.heading, line: w.__routeLineState ?? null });
}
type FadeEntry = { id: string; occluder: Occluder; opacity: number };
/** Roof text and door leaves register in followFade.ts so they fade together with their block. */

// Block fading is an attribute write inside the block batch (BlockBatch.tsx registers on followFade.ts); nothing here touches a material.
function setOpacity(entry: FadeEntry, opacity: number) {
  entry.opacity = opacity;
  setBlockFade(entry.id, opacity);
}

export function FollowCamera({ active, frame, zoomScale, visual, liveReveal, tip, center, blocks, floorId, popup, onSettled }: {
  /** Chase while true; ease back to the overview camera while false. */
  active: boolean;
  /** The free part of the canvas (freeArea.ts): the arrow and the route are framed in it. */
  frame: Area;
  /** D053: the visitor's zoom of this camera, a multiplier of the chase distance (above 1 is farther). Read every frame. */
  zoomScale?: MutableRefObject<number>; visual: VisualRoute | undefined; liveReveal: MutableRefObject<number>; tip: RouteTip;
  center: [number, number]; blocks: MapBlock[]; floorId: string; onSettled: () => void;
  /** Room pop-up: while this camera draws, it drives the pop-up with its own camera and the remaining route length (D034). */
  popup?: PopupBridge;
}) {
  const overview = useThree(state => state.camera) as THREE.OrthographicCamera;
  const state = useRef({
    ...createChaseState(floorId), ground: new THREE.Vector3(), dir: new THREE.Vector3(), settled: false, savedQuaternion: new THREE.Quaternion(), borrowed: false, lastReveal: -1, reveal: 0,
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
    (window as unknown as { __follow?: unknown }).__follow = { blend: () => state.k, pose: () => ({ ...state.shown, k: state.k, heading: state.heading, aimX: state.aim.x, aimZ: state.aim.z, chasing: state.wasChasing }), camera: () => camera, faded: () => fades.current.filter(entry => entry.opacity < .999).map(entry => entry.id), fadeTargets: () => fadeTargetCount(), entries: () => fades.current.length, scene: () => getState().scene, forceFade: (ids: string[]) => { forced.current = new Set(ids); invalidate(); }, sight: () => { const scene = getState().scene; const batches: BlockBatchMesh[] = []; scene.traverse(o => { const batch = o.userData?.blockBatch as BlockBatchMesh | undefined; if (batch?.picking) batches.push(batch); }); const from = camera.position.clone(); const to = new THREE.Vector3(tip.x, .1, tip.z); const dir = to.clone().sub(from); const len = dir.length(); const ray = new THREE.Raycaster(from, dir.normalize(), 0, len); return batches.flatMap(batch => batch.idsHitBy(ray)); }, occluders: () => occluders.length };
    return () => { delete (window as unknown as { __follow?: unknown }).__follow; };
  }, [camera, state, getState, tip, invalidate]);
  // Endpoint pins face the default camera's quaternion; during Follow view that slot holds the chase camera's, and is given back here.
  useEffect(() => () => { if (state.borrowed) overview.quaternion.copy(state.savedQuaternion); state.borrowed = false; restore(); invalidate(); }, [invalidate, overview, state]);
  // A new visual or floor while chasing is carried by stepChase in the frame that first uses it (the pose moves with the tip, no overview, D048); a new route re-seeds.
  useEffect(() => { state.settled = false; }, [floorId, visual, frame, state]);

  useFrame(({ gl, scene, size, invalidate }, delta) => {
    const dt = Math.min(delta, .05);
    if (state.borrowed) { overview.quaternion.copy(state.savedQuaternion); state.borrowed = false; }
    // Overview pose: the orthographic camera's own view, as a long lens that frames the same ground.
    overview.getWorldDirection(state.dir);
    const reach = state.dir.y < -1e-4 ? overview.position.y / -state.dir.y : 0;
    state.ground.copy(overview.position).addScaledVector(state.dir, reach);
    const toCamera = state.dir.negate();
    overviewPose([state.ground.x, 0, state.ground.z], [toCamera.x, toCamera.y, toCamera.z], frame.height / overview.zoom, state.overviewPose);

    state.reveal = effectiveReveal(visual, liveReveal);
    const mode = stepChase(state, { active, visual, floorId, reveal: state.reveal, center, dt, distanceScale: zoomScale?.current ?? 1 });
    const chasing = mode !== 'overview';
    const aim = state.aim;

    const shown = state.shown;
    const framed = camera.userData as { area?: Area; width?: number; height?: number };
    if (camera.fov !== shown.fov || framed.area !== frame || framed.width !== size.width || framed.height !== size.height) {
      Object.assign(framed, { area: frame, width: size.width, height: size.height });
      camera.fov = shown.fov; frameIn(camera, frame, size.width, size.height); // also sets the aspect and updates the matrix
    }
    camera.position.set(shown.px, shown.py, shown.pz); camera.lookAt(shown.tx, shown.ty, shown.tz);
    camera.updateMatrixWorld();
    if (process.env.NODE_ENV !== 'production') logSwitchFrame(state, visual, floorId, center, camera, size);
    const popupMoving = !!popup && driveRoomPopup(popup, camera, size, { k: state.k, remaining: state.remaining, routeLength: visual ? routeLengthOf(visual as RideVisualRoute) : 0, dt });

    // Fade blocks that sit between the camera and the arrow; only the per-block opacity moves (the batch's ghost mesh is already compiled).
    if (fadesStale.current) {
      restore();
      for (const { id, occluder } of occluders) fades.current.push({ id, occluder, opacity: 1 });
      fadesStale.current = false;
    }
    const seeing = chasing && state.k > .4;
    const step = dampFactor(FOLLOW_PARAMS.fadeRate, dt);
    for (const entry of fades.current) {
      const hidden = forced.current.has(entry.id) || seeing && blocksSight(entry.occluder, shown.px, shown.py, shown.pz, aim.x, .1, aim.z);
      const goal = hidden ? FOLLOW_PARAMS.fadedOpacity : 1;
      if (entry.opacity === goal) continue;
      const next = Math.abs(goal - entry.opacity) < .01 ? goal : entry.opacity + (goal - entry.opacity) * step;
      setOpacity(entry, next);
    }

    gl.render(scene, camera);
    if (process.env.NODE_ENV !== 'production') probeRoutePixels(gl, state.aim, camera, size);
    state.savedQuaternion.copy(overview.quaternion); overview.quaternion.copy(camera.quaternion); state.borrowed = true;
    const fading = fades.current.some(entry => entry.opacity !== 1);
    if (!chasing && state.k === 0 && !fading) {
      if (!state.settled) { state.settled = true; onSettledRef.current(); }
    } else {
      state.settled = false;
      // D041: a paused or released camera stays where it is. Once the chase pose has converged, the reveal has not moved and nothing is fading, no further frame is requested (the loop is on demand then).
      const near = (a: number, b: number) => Math.abs(a - b) < 1e-3;
      const at = state.chaseSmooth; const goal = state.chaseDesired;
      const idle = chasing && state.k > .999 && state.lastReveal === state.reveal && !fading && near(at.px, goal.px) && near(at.py, goal.py) && near(at.pz, goal.pz) && near(at.tx, goal.tx) && near(at.tz, goal.tz);
      if (!idle || popupMoving) invalidate();
    }
    state.lastReveal = state.reveal;
  }, 1);
  return null;
}
