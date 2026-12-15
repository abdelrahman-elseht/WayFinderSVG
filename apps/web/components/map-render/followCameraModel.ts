// Owns: pure maths of the Follow view chase camera (damping, heading, poses, occlusion test). No three.js, no React, no allocation per call.
// Does not own: mounting, rendering or material fading (FollowCamera.tsx), playback timing (WayfindingApp.tsx).
// Scene axes: x right, y up, z down the plan. Heading h is the direction (cos h, sin h) in the (x, z) plane.
// Tests: tests/unit/follow-camera-model.test.ts
import type { VisualRoute } from '../../../../packages/routing/src/visual-route';

export const FOLLOW_PARAMS = {
  /** Camera distance from the focus point, scene units (a block is 0.65 high). */
  distance: 6,
  pitchDeg: 40,
  /** Focus point ahead of the arrow along the heading; puts the arrow in the lower third of the frame. */
  focusAhead: 1.3,
  fovDeg: 50,
  /** Overview pose is a long, narrow lens so it matches the orthographic camera it hands over to. */
  overviewFovDeg: 10,
  /** Route distance (plan units) the heading looks ahead, so corners are anticipated. */
  lookAheadPlan: 250,
  headingRate: 3.2,
  /** Plan units before the end of a line that ends at an escalator entry over which the heading eases to the lane heading (about 1.2 s at playback speed). */
  leaveWindow: 300,
  /** The last plan units of that line (about .5 s) on which the heading is exactly the lane heading, so the pose has settled when the floor switches. */
  leaveHold: 120,
  positionRate: 7,
  blendRate: 4,
  /** Blocks that block the view fade to this opacity. */
  fadedOpacity: .3,
  fadeRate: 10,
};

/**
 * What the chase camera does this frame. A floor change (the escalator ride starts on the new floor, or a one-point landing part) briefly has no line and no tip;
 * a chase that was running then holds its pose instead of easing back to the overview, and the next line snaps it to the new place (D048).
 */
export type ChaseMode = 'line' | 'hold' | 'overview';
export const chaseMode = (active: boolean, hasLine: boolean, chaseReady: boolean, wasChasing: boolean): ChaseMode =>
  !active ? 'overview' : hasLine ? 'line' : chaseReady && wasChasing ? 'hold' : 'overview';
/** A visual or floor change while chasing keeps the chase (the pose is a function of tip and heading, so snapping to the new tip carries the same offset, zoom and tilt). */
export const carryOnChange = (chaseReady: boolean, wasChasing: boolean) => chaseReady && wasChasing;

export interface Pose { px: number; py: number; pz: number; tx: number; ty: number; tz: number; fov: number }
export const createPose = (): Pose => ({ px: 0, py: 0, pz: 0, tx: 0, ty: 0, tz: 0, fov: FOLLOW_PARAMS.fovDeg });

/** Frame-rate independent smoothing factor for an exponential approach at `rate` per second. */
export const dampFactor = (rate: number, dt: number) => 1 - Math.exp(-rate * Math.max(0, dt));

export const wrapAngle = (angle: number) => {
  const turn = Math.PI * 2;
  const wrapped = ((angle + Math.PI) % turn + turn) % turn - Math.PI;
  return wrapped;
};

/** Moves `current` toward `target` along the shorter way round. */
export const dampAngle = (current: number, target: number, rate: number, dt: number) => current + wrapAngle(target - current) * dampFactor(rate, dt);

export const smoothstep = (value: number) => { const x = Math.min(1, Math.max(0, value)); return x * x * (3 - 2 * x); };

/** Point on the route at arc length `s` (plan coordinates), clamped to the route. */
export function pointAtArc(route: VisualRoute, s: number, out: { x: number; y: number }) {
  const { points, sourceDistances: d } = route;
  if (!points.length) { out.x = 0; out.y = 0; return out; }
  if (points.length === 1 || s <= 0) { out.x = points[0][0]; out.y = points[0][1]; return out; }
  const end = d.length - 1;
  if (s >= d[end]) { out.x = points[end][0]; out.y = points[end][1]; return out; }
  let low = 1; let high = end;
  while (low < high) { const mid = (low + high) >> 1; if (d[mid] < s) low = mid + 1; else high = mid; }
  const span = d[low] - d[low - 1];
  const t = span > 0 ? (s - d[low - 1]) / span : 0;
  out.x = points[low - 1][0] + (points[low][0] - points[low - 1][0]) * t;
  out.y = points[low - 1][1] + (points[low][1] - points[low - 1][1]) * t;
  return out;
}

const here = { x: 0, y: 0 }; const there = { x: 0, y: 0 };
/**
 * Heading (radians) the camera should face at arc length `s`: from the point at `s` to the point `ahead` further on.
 * At the route end it uses the final stretch instead. Returns `fallback` when the route has no direction.
 */
export function routeHeading(route: VisualRoute, s: number, ahead: number, fallback: number) {
  pointAtArc(route, s, here); pointAtArc(route, s + ahead, there);
  let dx = there.x - here.x; let dy = there.y - here.y;
  if (Math.hypot(dx, dy) < 1e-6) { pointAtArc(route, s - ahead, there); dx = here.x - there.x; dy = here.y - there.y; }
  return Math.hypot(dx, dy) < 1e-6 ? fallback : Math.atan2(dy, dx);
}

/** Heading `window` units before a line ends at the lane entry: eased (smoothstep) from the heading it had when the window opened to the lane heading, exactly the lane heading over the last `hold` units. */
export function leaveHeading(from: number, lane: number, remaining: number, window = FOLLOW_PARAMS.leaveWindow, hold = FOLLOW_PARAMS.leaveHold) {
  const t = smoothstep((window - remaining) / Math.max(1e-6, window - hold));
  let delta = (lane - from) % (2 * Math.PI);
  if (delta > Math.PI) delta -= 2 * Math.PI; else if (delta < -Math.PI) delta += 2 * Math.PI;
  return from + delta * t;
}

/** Camera behind and above the arrow, looking at a focus point a little ahead of it. `distanceScale` is the visitor's zoom (D053): above 1 the camera backs off along the same line, so more of the floor shows. */
export function chasePose(tipX: number, tipZ: number, heading: number, out: Pose, params = FOLLOW_PARAMS, distanceScale = 1) {
  const pitch = params.pitchDeg * Math.PI / 180;
  const dx = Math.cos(heading); const dz = Math.sin(heading);
  out.tx = tipX + dx * params.focusAhead; out.tz = tipZ + dz * params.focusAhead; out.ty = .1;
  const distance = params.distance * distanceScale;
  const back = distance * Math.cos(pitch);
  out.px = out.tx - dx * back; out.pz = out.tz - dz * back; out.py = out.ty + distance * Math.sin(pitch);
  out.fov = params.fovDeg;
  return out;
}

/**
 * Perspective pose that frames the same ground area as an orthographic camera: same look direction and target, backed off until the
 * visible height at the target equals `visibleHeight` (lens `fovDeg`). `direction` is the unit vector from target to camera.
 */
export function overviewPose(target: [number, number, number], direction: [number, number, number], visibleHeight: number, out: Pose, fovDeg = FOLLOW_PARAMS.overviewFovDeg) {
  const distance = visibleHeight / (2 * Math.tan(fovDeg * Math.PI / 360));
  out.tx = target[0]; out.ty = target[1]; out.tz = target[2];
  out.px = target[0] + direction[0] * distance; out.py = target[1] + direction[1] * distance; out.pz = target[2] + direction[2] * distance;
  out.fov = fovDeg;
  return out;
}

export function blendPose(from: Pose, to: Pose, amount: number, out: Pose) {
  const k = Math.min(1, Math.max(0, amount));
  out.px = from.px + (to.px - from.px) * k; out.py = from.py + (to.py - from.py) * k; out.pz = from.pz + (to.pz - from.pz) * k;
  out.tx = from.tx + (to.tx - from.tx) * k; out.ty = from.ty + (to.ty - from.ty) * k; out.tz = from.tz + (to.tz - from.tz) * k;
  out.fov = from.fov + (to.fov - from.fov) * k;
  return out;
}

/** A block seen from above: footprint ring (scene x,z pairs, flat), its bounding box and its height. */
export interface Occluder { ring: Float32Array; minX: number; maxX: number; minZ: number; maxZ: number; height: number }

export function createOccluder(polygon: ReadonlyArray<readonly [number, number]>, height: number, center: readonly [number, number], scale = 100): Occluder {
  const ring = new Float32Array(polygon.length * 2);
  let minX = Infinity; let maxX = -Infinity; let minZ = Infinity; let maxZ = -Infinity;
  polygon.forEach(([px, py], index) => {
    const x = (px - center[0]) / scale; const z = (py - center[1]) / scale;
    ring[index * 2] = x; ring[index * 2 + 1] = z;
    minX = Math.min(minX, x); maxX = Math.max(maxX, x); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
  });
  return { ring, minX, maxX, minZ, maxZ, height };
}

function insideRing(ring: Float32Array, x: number, z: number) {
  let inside = false;
  const n = ring.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = ring[i * 2]; const zi = ring[i * 2 + 1]; const xj = ring[j * 2]; const zj = ring[j * 2 + 1];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

function segmentsCross(ax: number, az: number, bx: number, bz: number, cx: number, cz: number, dx: number, dz: number) {
  const d1 = (bx - ax) * (cz - az) - (bz - az) * (cx - ax); const d2 = (bx - ax) * (dz - az) - (bz - az) * (dx - ax);
  const d3 = (dx - cx) * (az - cz) - (dz - cz) * (ax - cx); const d4 = (dx - cx) * (bz - cz) - (dz - cz) * (bx - cx);
  return (d1 > 0) !== (d2 > 0) && (d3 > 0) !== (d4 > 0);
}

/**
 * True when the straight sight line from the camera to the arrow passes through the block's prism (footprint x 0..height).
 * The last `tipMargin` of the line is ignored so a wall beside the arrow does not count.
 */
export function blocksSight(block: Occluder, camX: number, camY: number, camZ: number, tipX: number, tipY: number, tipZ: number, tipMargin = .06) {
  if (camY <= tipY) return false;
  const tEnd = 1 - tipMargin;
  // Part of the line below the roof: y(t) <= height.
  const tStart = camY <= block.height ? 0 : (camY - block.height) / (camY - tipY);
  if (tStart >= tEnd) return false;
  const ax = camX + (tipX - camX) * tStart; const az = camZ + (tipZ - camZ) * tStart;
  const bx = camX + (tipX - camX) * tEnd; const bz = camZ + (tipZ - camZ) * tEnd;
  if (Math.max(ax, bx) < block.minX || Math.min(ax, bx) > block.maxX || Math.max(az, bz) < block.minZ || Math.min(az, bz) > block.maxZ) return false;
  const ring = block.ring; const n = ring.length / 2;
  if (insideRing(ring, ax, az) || insideRing(ring, bx, bz)) return true;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    if (segmentsCross(ax, az, bx, bz, ring[j * 2], ring[j * 2 + 1], ring[i * 2], ring[i * 2 + 1])) return true;
  }
  return false;
}
