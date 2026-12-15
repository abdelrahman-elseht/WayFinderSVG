// Owns: one frame of the Follow view chase (D039/D048): which visual and floor the camera follows, the tip it computes from that visual and the reveal,
// the heading (damped, lane heading on an escalator ride and before it), the smoothed chase pose and the blend to the overview. Pure: no three.js, no React.
// A change of visual or floor is detected here, in the same call that uses the new visual, so the frame that first draws the new floor already has the carried pose.
// Does not own: the pose maths (followCameraModel.ts), the overview pose, fading, rendering and the dev hooks (FollowCamera.tsx), the line drawing (RouteLine.tsx).
// Tests: tests/unit/escalator-ride.test.ts, tests/integration/escalator-ride-real-data.test.tsx
import type { VisualRoute } from '../../../../packages/routing/src/visual-route';
import type { RideVisualRoute } from './escalatorRide';
import { clampProgress } from '../routePlayback';
import { createReveal, revealRoute, type RouteReveal } from './routeReveal';
import {
  FOLLOW_PARAMS, blendPose, carryOnChange, chaseMode, chasePose, createPose, dampAngle, dampFactor, leaveHeading, routeHeading, smoothstep, type ChaseMode, type Pose,
} from './followCameraModel';

const SCALE = 100;

export interface ChaseState {
  k: number; intro: boolean; heading: number; headingReady: boolean; chaseReady: boolean; wasChasing: boolean;
  leaving: boolean; leaveFrom: number; remaining: number;
  floorId: string; visual: VisualRoute | undefined;
  /** Scene position of the tip this frame and the frame before. */
  aim: { x: number; z: number }; prevAim: { x: number; z: number };
  overviewPose: Pose; chaseDesired: Pose; chaseSmooth: Pose; shown: Pose;
  /** The chase is to be carried onto the new visual or floor at the next frame that has a line (set by the change, consumed there). */
  carried: boolean;
  tip: RouteReveal;
  /** Scene position of the escalator entry the current visual is anchored at (end of a line that ends there, start of a ride), and the last such position seen. */
  anchor: { x: number; z: number } | null; lastAnchor: { x: number; z: number } | null;
}

export function createChaseState(floorId: string): ChaseState {
  return {
    k: 0, intro: true, heading: 0, headingReady: false, chaseReady: false, wasChasing: false, leaving: false, leaveFrom: 0, remaining: Infinity, floorId, visual: undefined,
    aim: { x: 0, z: 0 }, prevAim: { x: 0, z: 0 }, overviewPose: createPose(), chaseDesired: createPose(), chaseSmooth: createPose(), shown: createPose(), carried: false, tip: createReveal(), anchor: null, lastAnchor: null,
  };
}

export interface ChaseInput { active: boolean; visual: VisualRoute | undefined; floorId: string; reveal: number; center: readonly [number, number]; dt: number; /** The visitor's zoom of the chase camera: multiplies its distance (D053). Default 1. */ distanceScale?: number }

/** Advances the chase one frame (the overview pose in `state.overviewPose` is already set). Returns the mode. */
export function stepChase(state: ChaseState, input: ChaseInput): ChaseMode {
  const { active, visual, floorId, center, dt } = input;
  if (visual !== state.visual || floorId !== state.floorId) {
    state.visual = visual; state.floorId = floorId;
    if (carryOnChange(state.chaseReady, state.wasChasing)) state.carried = true;
    else { state.carried = false; state.headingReady = false; state.chaseReady = false; state.k = Math.min(state.k, .15); }
  }
  const hasLine = !!visual && visual.points.length >= 2;
  if (state.anchor) { state.lastAnchor = state.anchor; state.anchor = null; }
  if (hasLine) {
    const v = visual as RideVisualRoute; const entry = v.ride ? v.points[0] : v.leave ? v.points[v.points.length - 1] : null;
    if (entry) state.anchor = { x: (entry[0] - center[0]) / SCALE, z: (entry[1] - center[1]) / SCALE };
  }
  // The tip comes from the visual itself (the line's own draw may lag a frame behind a change of visual), so tip and visual are always the same state.
  state.prevAim.x = state.aim.x; state.prevAim.z = state.aim.z;
  if (hasLine) { const tip = revealRoute(visual, input.reveal, state.tip); state.aim.x = (tip.tipX - center[0]) / SCALE; state.aim.z = (tip.tipY - center[1]) / SCALE; }
  const mode = chaseMode(active, hasLine, state.chaseReady, state.wasChasing);
  const chasing = mode !== 'overview';
  if (mode === 'line' && visual) {
    const arc = clampProgress(input.reveal) * visual.sourceLength;
    state.remaining = Math.max(0, visual.sourceLength - arc);
    const target = routeHeading(visual, arc, FOLLOW_PARAMS.lookAheadPlan, state.heading);
    const { ride, leave } = visual as RideVisualRoute;
    if (!state.headingReady) { state.heading = target; state.headingReady = true; }
    else if (ride && arc < ride.end) state.heading = ride.heading; // the ride: exactly along the lane
    else if (leave && state.remaining < FOLLOW_PARAMS.leaveWindow) {
      // The stretch before the floor switch: ease to the lane's travel heading, which is held for the last `leaveHold` units, so the same view carries onto the new floor.
      if (!state.leaving) { state.leaving = true; state.leaveFrom = state.heading; }
      state.heading = leaveHeading(state.leaveFrom, leave.heading, state.remaining);
    } else { state.leaving = false; state.heading = dampAngle(state.heading, target, FOLLOW_PARAMS.headingRate, dt); }
    chasePose(state.aim.x, state.aim.z, state.heading, state.chaseDesired, FOLLOW_PARAMS, input.distanceScale ?? 1);
    if (!state.chaseReady) { Object.assign(state.chaseSmooth, state.chaseDesired); state.chaseReady = true; }
    else if (state.carried) {
      state.carried = false;
      // The pose as drawn moves onto the new floor so the escalator entry stays where it was on screen (offset to it, lag included, zoom, tilt and heading are exactly what the
      // last frame had); the tip, which has walked on since the old floor's last frame, then catches up by the normal follow. Without an entry on both sides: the same with the tip.
      const from = state.lastAnchor && state.anchor ? state.lastAnchor : state.prevAim, to = state.lastAnchor && state.anchor ? state.anchor : state.aim;
      const dx = to.x - from.x, dz = to.z - from.z, c = state.chaseSmooth;
      c.px += dx; c.tx += dx; c.pz += dz; c.tz += dz;
    } else blendPose(state.chaseSmooth, state.chaseDesired, dampFactor(FOLLOW_PARAMS.positionRate, dt), state.chaseSmooth);
  }
  // D039: Follow view is the default view, so the first chase frame of a mounted camera is the chase pose, not a pass through the whole-route overview.
  if (chasing && state.intro) { state.k = 1; state.intro = false; }
  state.k += ((chasing ? 1 : 0) - state.k) * dampFactor(FOLLOW_PARAMS.blendRate, dt);
  if (!chasing && state.k < .02) state.k = 0;
  if (!state.chaseReady) Object.assign(state.chaseSmooth, state.overviewPose);
  blendPose(state.overviewPose, state.chaseSmooth, smoothstep(state.k), state.shown);
  state.wasChasing = chasing;
  return mode;
}
