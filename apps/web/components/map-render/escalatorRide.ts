// Owns: the visual-only escalator ride (D048): matching the route's escalator to a 3D footprint ON THE DESTINATION FLOOR, the ride's landings and lane by direction,
// the drawn line (ride, then the floor's route joined at the lane exit) and the tread height at each end. Pure: no three.js, no React.
// Does not own: the navigation graph, route data or distances (never read or changed), playback timing (../routePlayback.ts),
// drawing (RouteLine.tsx), the footprint frame (escalatorFrame.ts).
// Tests: tests/unit/escalator-ride.test.ts
import type { MapFeature, NavigationNode, Point } from '@wayfinding/map-engine';
import type { VisualRoute } from '../../../../packages/routing/src/visual-route';
import { createPolylineValidator } from '../../../../packages/routing/src/geometry-safety';
import { equipmentFrame } from './escalatorFrame';

/** Playback time of the ride. */
export const RIDE_MS = 1500;
/** The model's treads run over this share of the casing half-length (landmarkModels.ts: treads z in -.4..+.4 of +-.5). */
const TREAD_REACH = .8;
/** The destination floor's route node may sit this far (plan units) from the lane exit; farther is not this escalator's landing, so no ride. */
const MAX_APPROACH = 150;
/** Fallback match: a node within this distance of a casing's bounding box belongs to it when ids do not say. */
const NEAR_CASING = 60;
/** Length (plan units) of the straight piece that runs along the lane before it is entered and after it is left. */
const LEAD = 30;
/** The drawn route may be shortened (a hook removed) over this much of its arc at a landing. */
const HOOK_REACH = 140;

export interface EscalatorRide {
  direction: 'up' | 'down';
  /** The ride runs on the DESTINATION floor: it enters the lane at `near` and leaves it at `far` (plan coordinates of that floor). */
  near: Point; far: Point;
  /** The point just outside the exit on the lane axis: the route goes on through it. */
  leadOut: Point;
  /** Direction of travel along the lane (atan2 of plan y over x): the follow camera looks this way for the whole ride. */
  heading: number;
  /** The OLD floor's matching lane entry (same lane, same end of the casing) and the point 30 units before it on that casing's axis, with the travel heading there. The old floor's line ends at `point`. Absent: that floor has no footprint. */
  leave?: { point: Point; lead: Point; heading: number };
  /** Tread level at the entry and at the exit: 0 = low tread, 1 = high tread, FLOOR_LEVEL = floor height (RouteLine turns it into a height). */
  level0: number; level1: number;
  /** Plan length of the ride: near -> far. */
  length: number;
  /** Share of the drawn line (ride plus the floor part after it) that the ride covers. */
  share: number;
}
export type RideSource = Omit<EscalatorRide, 'share'>;

/** Floor height expressed as a tread level (BLOCK_BASE_Y + (.14 + .52 level) * BLOCK_HEIGHT + .035 = LINE_Y in RouteLine.tsx): the ride ends here so nothing drops after the exit. */
export const FLOOR_LEVEL = -.151;
/** Where an up ride starts on its floor: a little under the floor line, still above the floor (Ground.tsx). */
const BELOW_LEVEL = -.35;

/** Called by the playback plan once per floor change. Null: no ride (not an escalator, no footprint, no direction). */
export type RideResolver = (from: NavigationNode, to: NavigationNode) => RideSource | null;

const dist = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1]);

/** The casing of the escalator a route node belongs to: by its transition id (`...-escalator-west` <-> `B03-GF-escalator-west`), else the casing right next to it. */
export function matchEscalator(features: readonly MapFeature[], node: Pick<NavigationNode, 'transitionId' | 'point'>): MapFeature | null {
  const casings = features.filter(feature => feature.kind === 'escalator');
  const tail = node.transitionId?.replace(/^.*?-transition-/, '');
  if (tail && tail !== node.transitionId) {
    const named = casings.filter(feature => feature.id.endsWith(`-${tail}`));
    if (named.length === 1) return named[0];
  }
  let best: MapFeature | null = null, bestDistance = NEAR_CASING;
  for (const feature of casings) {
    const xs = feature.polygon.map(p => p[0]), ys = feature.polygon.map(p => p[1]);
    const dx = Math.max(Math.min(...xs) - node.point[0], 0, node.point[0] - Math.max(...xs));
    const dy = Math.max(Math.min(...ys) - node.point[1], 0, node.point[1] - Math.max(...ys));
    const d = Math.hypot(dx, dy);
    if (d < bestDistance) { best = feature; bestDistance = d; }
  }
  return best;
}

type Wall = readonly [Point, Point];
/** Wall check for a joining piece: no crossing of the floor's supplied wall segments (the project's polyline validator, walls only). No walls: always clear. */
export type Clear = (a: Point, b: Point) => boolean;
const clearMemo = new WeakMap<readonly Wall[], Clear>();
export function wallClearance(walls: readonly Wall[] | undefined): Clear {
  if (!walls?.length) return () => true;
  let hit = clearMemo.get(walls);
  if (!hit) {
    const valid = createPolylineValidator({ walls, navigableAreas: [] } as unknown as Parameters<typeof createPolylineValidator>[0]);
    hit = (a, b) => valid([a, b]);
    clearMemo.set(walls, hit);
  }
  return hit;
}

/** Right-hand side when facing UP the escalator from its bottom landing (the model's high end is -Z; frame axis points to the low end). */
const rightOf = (frame: ReturnType<typeof equipmentFrame>): Point => [frame.dz, -frame.dx];
const lateral = (frame: ReturnType<typeof equipmentFrame>) => { const r = rightOf(frame); return frame.x * r[0] + frame.z * r[1]; };

/**
 * The lane the ride uses. The two casings of a pair side by side are the two lanes (same physical lanes on every floor): seen from the bottom landing
 * facing up, going up uses the RIGHT one and going down the LEFT one. A casing without a parallel neighbour is its own lane.
 */
export function laneCasing(feature: MapFeature, casings: readonly MapFeature[], direction: 'up' | 'down'): MapFeature {
  const frame = equipmentFrame(feature);
  const pair = [feature];
  for (const other of casings) {
    if (other === feature || other.kind !== 'escalator') continue;
    const f = equipmentFrame(other);
    const parallel = Math.abs(frame.dx * f.dz - frame.dz * f.dx) < .08;
    const along = Math.abs((f.x - frame.x) * frame.dx + (f.z - frame.z) * frame.dz);
    const side = Math.abs(lateral(f) - lateral(frame));
    if (parallel && along < .3 * frame.d && side > 0 && side <= 2.5 * frame.w) pair.push(other);
  }
  if (pair.length < 2) return feature;
  const sorted = pair.map(item => ({ item, side: lateral(equipmentFrame(item)) })).sort((a, b) => a.side - b.side);
  return (direction === 'up' ? sorted.at(-1)! : sorted[0]).item;
}

/** The lane's tread-end landings (plan coordinates) and the axis direction (unit, pointing from the high to the low end). */
function laneEnds(feature: MapFeature) {
  const frame = equipmentFrame(feature);
  if (!(frame.d > 0) || (frame.dx === 0 && frame.dz === 0)) return null;
  const reach = frame.d / 2 * TREAD_REACH;
  const low: Point = [frame.x + frame.dx * reach, frame.z + frame.dz * reach];
  const high: Point = [frame.x - frame.dx * reach, frame.z - frame.dz * reach];
  return { low, high, axis: [frame.dx, frame.dz] as Point };
}
const beyond = (end: Point, outward: Point, by = LEAD): Point => [end[0] + outward[0] * by, end[1] + outward[1] * by];

/**
 * The ride on the destination floor, for a route that changes floor in `direction` (from the floors' level order, never from the casing).
 * The model rises toward its -Z end: up enters at the low landing and leaves at the high one, down the other way round. `casings` are that floor's
 * escalator casings (the lane is picked among a side-by-side pair); `arrival` is the route's first node on that floor and must be near the lane exit.
 */
export function escalatorRideFor(feature: MapFeature, arrival: Point, direction: 'up' | 'down', casings: readonly MapFeature[] = [], from?: { feature: MapFeature; casings: readonly MapFeature[] }): RideSource | null {
  const lane = laneEnds(laneCasing(feature, casings, direction));
  if (!lane) return null;
  const up = direction === 'up';
  const near = up ? lane.low : lane.high, far = up ? lane.high : lane.low;
  if (dist(arrival, far) > MAX_APPROACH) return null;
  const along = travel(lane, up);
  const old = from && laneEnds(laneCasing(from.feature, from.casings, direction));
  const oldAlong = old && travel(old, up);
  const leave = old && oldAlong ? { point: up ? old.low : old.high, lead: beyond(up ? old.low : old.high, [-oldAlong[0], -oldAlong[1]]), heading: Math.atan2(oldAlong[1], oldAlong[0]) } : undefined;
  return { direction, near, far, leadOut: beyond(far, along), heading: Math.atan2(along[1], along[0]), ...(leave && { leave }), level0: up ? BELOW_LEVEL : 1, level1: FLOOR_LEVEL, length: dist(near, far) };
}
/** Direction of travel along a lane: up goes toward the high end (against the frame axis), down toward the low end. */
const travel = (lane: { axis: Point }, up: boolean): Point => up ? [-lane.axis[0], -lane.axis[1]] : lane.axis;

/** Resolver over loaded floors (floor level orders the direction). A floor or footprint that is not loaded: no ride. */
export function createRideResolver(floors: ReadonlyMap<string, { level: number; features: readonly MapFeature[] }>): RideResolver {
  return (from, to) => {
    if (from.type !== 'escalator' || to.type !== 'escalator') return null;
    const here = floors.get(from.floorId), there = floors.get(to.floorId);
    if (!here || !there || here.level === there.level) return null;
    const casing = matchEscalator(there.features, to), old = matchEscalator(here.features, from);
    // An escalator with its own direction is ridden itself (T811). Without one (maps published before) the landing stands for a pair, and the lane is picked by the right-side rule.
    const own = !!(from.transitionDirection && to.transitionDirection);
    const lanes = (features: readonly MapFeature[]) => own ? [] : features;
    return casing ? escalatorRideFor(casing, to.point, there.level > here.level ? 'up' : 'down', lanes(there.features), old ? { feature: old, casings: lanes(here.features) } : undefined) : null;
  };
}

const lengthOf = (points: readonly Point[]) => { let sum = 0; for (let i = 1; i < points.length; i++) sum += dist(points[i - 1], points[i]); return sum; };
const stations = (points: readonly Point[], total: number) => {
  const geometric = lengthOf(points); const scale = geometric > 0 ? total / geometric : 0;
  const out = [0]; for (let i = 1; i < points.length; i++) out.push(out[i - 1] + dist(points[i - 1], points[i]) * scale);
  return out;
};

/**
 * Where a route that starts at a landing should join the lane: the point of the route's first `HOOK_REACH` units of arc that is nearest to the lane axis ahead of the landing, so a hook that
 * runs away from the landing and back is cut off. Returns the route's points from that point on, or null when the piece
 * from it to `lead` crosses a wall (then today's route is kept).
 */
export function joinAtStart(points: readonly Point[], landing: Point, lead: Point, clear: Clear): Point[] | null {
  if (points.length < 2) return null;
  const reach = dist(landing, lead) || 1; const out: Point = [(lead[0] - landing[0]) / reach, (lead[1] - landing[1]) / reach];
  const ahead = (q: Point) => (q[0] - landing[0]) * out[0] + (q[1] - landing[1]) * out[1];
  const off = (q: Point) => Math.abs((q[0] - landing[0]) * out[1] - (q[1] - landing[1]) * out[0]); // distance to the lane axis line
  let best = { d: off(points[0]), k: 0, q: points[0] as Point }, arc = 0;
  for (let k = 0; k + 1 < points.length && arc <= HOOK_REACH; k++) {
    const a = points[k], b = points[k + 1], len = dist(a, b);
    // The route's points closest to the lane axis ahead of the landing: its ends and where it crosses the axis.
    const oa = (a[0] - landing[0]) * out[1] - (a[1] - landing[1]) * out[0], ob = (b[0] - landing[0]) * out[1] - (b[1] - landing[1]) * out[0];
    for (const t of oa !== ob && oa * ob <= 0 ? [1, oa / (oa - ob)] : [1]) {
      const q: Point = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      if (ahead(q) > 0 && off(q) < best.d - 1) best = { d: off(q), k, q };
    }
    arc += len;
  }
  // The piece along the lane axis is kept only when the join point is beyond it; a nearer join goes straight from the landing.
  const viaLead = ahead(best.q) >= reach - 1e-6;
  if (!clear(landing, viaLead ? lead : best.q) || (viaLead && !clear(lead, best.q))) return null;
  const rest = points.slice(best.k + 1).filter(p => dist(p, best.q) > 1e-6);
  return [landing, ...(viaLead ? [lead] : []), best.q, ...rest].map(p => [p[0], p[1]] as Point);
}

/** A VisualRoute that starts with an escalator ride (vertex `index` is the lane entry, `index + 1` its exit; the others are plan-flat) or ends at the old floor's lane entry (`leave`). */
export interface RideVisualRoute extends VisualRoute {
  ride?: { index: number; level0: number; level1: number; heading: number; /** Arc station where the ride ends. */ end: number };
  /** The line ends at the lane entry of this floor's escalator, travelling this way (see FollowCamera: the camera looks along it for the last stretch). */
  leave?: { heading: number };
}

const drawn = new WeakMap<VisualRoute, WeakMap<EscalatorRide, RideVisualRoute>>();
/**
 * The destination floor's route as drawn with the ride in front: near (lane entry), far (lane exit), then the route joined at the exit (a hook is cut off,
 * unless the piece would cross a wall: then the route as it was). Memoised. Arc stations: the ride covers [0, length], the route the rest, scaled to its own
 * `sourceLength`, so the ride's share of the arc is `EscalatorRide.share` and lengths, durations and step timing do not change.
 */
export function rideVisual(visual: VisualRoute, ride: EscalatorRide, clear: Clear = () => true): RideVisualRoute {
  let byRide = drawn.get(visual);
  if (!byRide) { byRide = new WeakMap(); drawn.set(visual, byRide); }
  const hit = byRide.get(ride);
  if (hit) return hit;
  if (!visual.points.length) { byRide.set(ride, visual); return visual; }
  const joined = joinAtStart(visual.points, ride.far, ride.leadOut, clear) ?? [ride.far, ...visual.points];
  const route = joined.slice(1); // after the exit
  const copy = (p: Point) => [p[0], p[1]] as Point;
  const points = [copy(ride.near), copy(ride.far), ...route.map(copy)];
  const rideEnd = ride.length;
  const total = ride.share > 0 && ride.share < 1 ? rideEnd / ride.share : rideEnd + visual.sourceLength;
  const tail = stations(points.slice(1), total - rideEnd).map(d => d + rideEnd);
  const result: RideVisualRoute = { points, sourceDistances: [0, ...tail], sourceLength: total, ride: { index: 0, level0: ride.level0, level1: ride.level1, heading: ride.heading, end: rideEnd } };
  byRide.set(ride, result);
  return result;
}

const left = new WeakMap<VisualRoute, WeakMap<object, RideVisualRoute>>();
/**
 * The OLD floor's route as drawn when it ends at that floor's lane entry: the end of the route, then the lead (30 units before the entry on the lane axis), then the entry,
 * so the marker stands at the escalator when the floor switches. Refused (route as it was) when a piece would cross a wall. The original points keep their arc stations and
 * the new pieces add their plan length, so the marker reaches the route end a little before the part ends and walks the approach in the time that is left.
 */
export function leaveVisual(visual: VisualRoute, leave: NonNullable<EscalatorRide['leave']>, clear: Clear = () => true): RideVisualRoute {
  let byLeave = left.get(visual);
  if (!byLeave) { byLeave = new WeakMap(); left.set(visual, byLeave); }
  const hit = byLeave.get(leave);
  if (hit) return hit;
  const end = visual.points.at(-1);
  let result: RideVisualRoute = visual;
  if (end && visual.points.length > 1 && clear(end, leave.lead) && clear(leave.lead, leave.point)) {
    const extra = [leave.lead, leave.point].filter((p, i, all) => dist(p, i ? all[i - 1] : end) > 1e-6);
    let at = visual.sourceLength; let previous = end;
    const added = extra.map(p => { at += dist(previous, p); previous = p; return at; });
    result = { points: [...visual.points, ...extra.map(p => [p[0], p[1]] as Point)], sourceDistances: [...visual.sourceDistances, ...added], sourceLength: at, leave: { heading: leave.heading } };
  }
  byLeave.set(leave, result);
  return result;
}

/** Plan length of the route after the ride: what the room pop-up's approach growth is measured against (the ride itself is not part of the walk). */
export const routeLengthOf = (visual: RideVisualRoute) => visual.ride ? visual.sourceLength - visual.ride.end : visual.sourceLength;

/** Share of the drawn line the ride covers: its length against the floor part's own arc length. */
export const rideShare = (floorPartLength: number, ride: Pick<RideSource, 'length'>) => ride.length + floorPartLength > 0 ? ride.length / (ride.length + floorPartLength) : 0;

/** Tread level of vertex `i` of a ride visual, or NaN when the vertex is on the flat floor. */
export function rideLevelAt(visual: RideVisualRoute, i: number): number {
  const ride = visual.ride;
  if (!ride || (i !== ride.index && i !== ride.index + 1)) return NaN;
  return i === ride.index ? ride.level0 : ride.level1;
}
