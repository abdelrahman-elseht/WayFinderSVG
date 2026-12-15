// D048: the visual escalator ride. Geometry by direction, the timeline around it, and the fallbacks. Data is read-only.
import { describe, expect, it } from 'vitest';
import type { FloorBundle, FloorData, NavigationEdge, NavigationGraph, NavigationNode, Point } from '@wayfinding/map-engine';
import { findRoute } from '@wayfinding/routing';
import gf from '../../data/buildings/B03/GF.json';
import first from '../../data/buildings/B03/01.json';
import { multiFloorNavigation } from '../../apps/web/lib/multi-floor-navigation';
import { playbackPlanDuration, playbackPlanPosition, routePlaybackPlan, type RoutePlaybackPart } from '../../apps/web/components/routePlayback';
import { FLOOR_LEVEL, RIDE_MS, leaveVisual, routeLengthOf, createRideResolver, escalatorRideFor, joinAtStart, laneCasing, matchEscalator, rideLevelAt, rideVisual, wallClearance, type EscalatorRide } from '../../apps/web/components/map-render/escalatorRide';
import { approachGrowth } from '../../apps/web/components/room-popup/popupModel';
import { BLOCK_BASE_Y } from '../../apps/web/components/map-render/blockBatchModel';
import { BLOCK_HEIGHT } from '../../apps/web/components/blockFootprint';
import { FOLLOW_PARAMS, carryOnChange, chaseMode, chasePose, createPose, dampAngle, leaveHeading, routeHeading } from '../../apps/web/components/map-render/followCameraModel';
import { floorAtProgress, floorMarks } from '../../apps/web/components/scrubberModel';
import { effectiveReveal, keyVisual, revealRoute, createReveal } from '../../apps/web/components/map-render/routeReveal';

const gfFeatures = (gf as unknown as FloorData).mapFeatures!;
const firstFeatures = (first as unknown as FloorData).mapFeatures!;
const floors = new Map([['GF', { level: 0, features: gfFeatures }], ['01', { level: 1, features: firstFeatures }]]);
const west = gfFeatures.find(f => f.id === 'B03-GF-escalator-west')!;

function node(id: string, floorId: 'GF' | '01', point: Point, type: NavigationNode['type'] = 'junction'): NavigationNode {
  return { id, buildingId: 'B03', floorId, point, type, status: 'candidate',
    ...(type === 'escalator' ? { transitionId: 'B03-transition-escalator-west', transitionName: 'West Escalator', transitionAccessibility: 'unknown' as const, transitionRestriction: 'unknown' as const } : {}) };
}
function edge(from: NavigationNode, to: NavigationNode): NavigationEdge {
  return { id: `${from.id}-${to.id}`, from: from.id, to: to.id, floorId: from.floorId, pathType: 'corridor', distance: Math.hypot(to.point[0] - from.point[0], to.point[1] - from.point[1]), distanceUnit: 'map-unit',
    accessibility: 'unknown', restriction: 'unknown', status: 'candidate', bidirectional: true, geometry: [from.point, to.point] };
}
const bundle = (floorId: 'GF' | '01', nodes: NavigationNode[], edges: NavigationEdge[]): FloorBundle => ({
  floorData: { floor: { id: floorId, level: floorId === 'GF' ? 0 : 1 } } as FloorData,
  graph: { routingPolicy: 'drawing-based', nodes, edges, metersPerUnit: null, calibrationStatus: 'unknown', navigableAreas: [[[0, 0], [4000, 0], [4000, 4000], [0, 4000]]], walls: [], status: 'candidate' } as NavigationGraph,
  contents: [] } as FloorBundle);

/** GF kiosk -> GF escalator node (just past the south landing) -> 01 escalator node -> 01 room; and the way back. */
function plan(direction: 'up' | 'down', ride = true) {
  const start = node('gf-start', 'GF', [2197.77, 1700]);
  const gfLanding = node('gf-esc', 'GF', [2197.77, 1426.54], 'escalator');
  const firstLanding = node('f1-esc', '01', [2031.26, 777.1], 'escalator');
  const room = node('f1-room', '01', [2031.26, 600]);
  const graph = multiFloorNavigation([bundle('GF', [start, gfLanding], [edge(start, gfLanding)]), bundle('01', [firstLanding, room], [edge(firstLanding, room)])]);
  const route = direction === 'up' ? findRoute(graph, start.id, room.id) : findRoute(graph, room.id, start.id);
  expect(route.status === 'ok' ? 'ok' : JSON.stringify(route)).toBe('ok');
  return { parts: routePlaybackPlan(graph, route, ride ? createRideResolver(floors) : undefined), graph, route };
}
const rideOf = (parts: RoutePlaybackPart[]) => parts.find((p): p is Extract<RoutePlaybackPart, { kind: 'ride' }> => p.kind === 'ride')!;

describe('matching the route escalator to a casing', () => {
  it('uses the transition id, not the nearest casing', () => {
    // The GF node sits closer to the east casing; its transition id says west.
    expect(matchEscalator(gfFeatures, { transitionId: 'B03-transition-escalator-west', point: [2197.77, 1426.54] })?.id).toBe('B03-GF-escalator-west');
    expect(matchEscalator(firstFeatures, { transitionId: 'B03-transition-escalator-west', point: [2031.26, 777.1] })?.id).toBe('B03-01-escalator-west');
  });
  it('falls back to a casing right next to the node, and to nothing when there is none', () => {
    expect(matchEscalator(gfFeatures, { point: [2209, 1000] })?.id).toBe('B03-GF-escalator-east');
    expect(matchEscalator(gfFeatures, { transitionId: 'B03-transition-lift-5', point: [100, 100] })).toBeNull();
    expect(matchEscalator([], { transitionId: 'B03-transition-escalator-west', point: [2197, 1426] })).toBeNull();
  });
});

const firstWest = firstFeatures.find(f => f.id === 'B03-01-escalator-west')!, firstEast = firstFeatures.find(f => f.id === 'B03-01-escalator-east')!;
describe('lanes (seen from the bottom landing, facing up: up = right lane, down = left lane)', () => {
  const east = gfFeatures.find(f => f.id === 'B03-GF-escalator-east')!;
  const centreX = (f: typeof west) => f.polygon.reduce((sum, p) => sum + p[0], 0) / f.polygon.length;
  it('picks the casing of the pair on the right for up and on the left for down, on both floors', () => {
    for (const [features, w, e] of [[gfFeatures, west, east], [firstFeatures, firstWest, firstEast]] as const) {
      const left = centreX(w) < centreX(e) ? w : e, right = left === w ? e : w;
      expect(laneCasing(w, features, 'up').id).toBe(right.id);
      expect(laneCasing(w, features, 'down').id).toBe(left.id);
      expect(laneCasing(e, features, 'up').id).toBe(right.id);
    }
    expect(laneCasing(west, [], 'up')).toBe(west); // no neighbour: its own lane
  });
  it('puts the ride on the destination lane: up enters low and leaves high on 01 (east lane), down enters high and leaves low on GF (west lane)', () => {
    const up = escalatorRideFor(firstWest, [2031.26, 777.1], 'up', firstFeatures)!;
    expect(up.near[0]).toBeCloseTo(2072.4, 0); expect(up.far[0]).toBeCloseTo(2072.4, 0);
    expect(up.near[1]).toBeGreaterThan(up.far[1]); // low (south) to high (north)
    expect([up.level0, up.level1]).toEqual([-.35, FLOOR_LEVEL]); // arrives from just under the floor line and ends at floor height
    expect(up.leadOut[1]).toBeLessThan(up.far[1]); // the lead piece lies outside the lane, on its axis
    const down = escalatorRideFor(west, [2197.77, 1426.54], 'down', gfFeatures)!;
    expect(down.near[0]).toBeCloseTo(2165.6, 0);
    expect(down.near[1]).toBeLessThan(down.far[1]); // high (north) to low (south)
    expect([down.level0, down.level1]).toEqual([1, FLOOR_LEVEL]); // from the top of the GF model down to floor height
    expect(down.leadOut[1]).toBeGreaterThan(down.far[1]);
    expect(escalatorRideFor(west, [100, 100], 'down', gfFeatures)).toBeNull(); // the destination node is not at this lane exit
  });
  it('resolves from floor level order on the destination floor, and gives no ride without its casing, its floor or an escalator node', () => {
    expect(createRideResolver(floors)(node('a', 'GF', [2197.77, 1426.54], 'escalator'), node('b', '01', [2031.26, 777.1], 'escalator'))?.direction).toBe('up');
    expect(createRideResolver(floors)(node('b', '01', [2031.26, 777.1], 'escalator'), node('a', 'GF', [2197.77, 1426.54], 'escalator'))?.direction).toBe('down');
    expect(createRideResolver(new Map([['GF', { level: 0, features: gfFeatures }], ['01', { level: 1, features: [] }]]))(node('a', 'GF', [2197.77, 1426.54], 'escalator'), node('b', '01', [2031.26, 777.1], 'escalator'))).toBeNull();
    expect(createRideResolver(new Map([['GF', { level: 0, features: gfFeatures }]]))(node('a', 'GF', [2197.77, 1426.54], 'escalator'), node('b', '01', [2031.26, 777.1], 'escalator'))).toBeNull();
    expect(createRideResolver(floors)(node('a', 'GF', [1, 1], 'elevator'), node('b', '01', [1, 1], 'elevator'))).toBeNull();
  });
});

describe('the playback plan: the floor switches at the START of the ride', () => {
  it('is floor, ride (on the destination floor), floor, with no transition part and no pause, for both directions', () => {
    for (const direction of ['up', 'down'] as const) {
      const { parts } = plan(direction);
      const dest = direction === 'up' ? '01' : 'GF';
      expect(parts.map(p => p.kind)).toEqual(['floor', 'ride', 'floor']);
      expect(parts.map(p => p.floorId)).toEqual([direction === 'up' ? 'GF' : '01', dest, dest]);
      const ride = rideOf(parts);
      expect(ride.duration).toBe(RIDE_MS);
      expect(ride.ride.direction).toBe(direction);
      expect(parts[2]).toMatchObject({ kind: 'floor', ride: ride.ride });
      expect(ride.framePoints).toBe((parts[2] as { points: Point[] }).points);
      expect(ride.ride.share).toBeGreaterThan(0); expect(ride.ride.share).toBeLessThan(1);
    }
  });
  it('is the old plan when no resolver is given or the casing is missing', () => {
    expect(plan('up', false).parts.map(p => p.kind)).toEqual(['floor', 'transition', 'floor']);
    const { graph, route } = plan('up');
    const none = routePlaybackPlan(graph, route, createRideResolver(new Map([['GF', { level: 0, features: [] }], ['01', { level: 1, features: [] }]])));
    expect(none.map(p => p.kind)).toEqual(['floor', 'transition', 'floor']);
  });
  it('does not change the route: the floor parts keep their points and durations', () => {
    const floorsOnly = (parts: RoutePlaybackPart[]) => parts.filter(p => p.kind === 'floor').map(p => ({ floorId: p.floorId, points: p.points, duration: p.duration }));
    expect(floorsOnly(plan('up').parts)).toEqual(floorsOnly(plan('up', false).parts));
    expect(floorsOnly(plan('down').parts)).toEqual(floorsOnly(plan('down', false).parts));
  });
});

describe('timeline: the switch at the ride start, no stop between ride and route', () => {
  const { parts } = plan('up');
  const total = playbackPlanDuration(parts);
  const ridePart = rideOf(parts);
  const start = parts[0].duration / total, end = (parts[0].duration + RIDE_MS) / total;
  it('the destination floor is active from the first ride frame; the ride runs straight into the floor part', () => {
    expect(playbackPlanPosition(parts, start - 1e-6)?.part).toMatchObject({ kind: 'floor', floorId: 'GF' });
    expect(playbackPlanPosition(parts, start + 1e-6)?.part).toMatchObject({ kind: 'ride', floorId: '01' });
    expect(playbackPlanPosition(parts, (start + end) / 2)?.part.kind).toBe('ride');
    expect(playbackPlanPosition(parts, end + 1e-6)?.part).toMatchObject({ kind: 'floor', floorId: '01' });
  });
  it('the scrubber floor mark is at the ride start', () => {
    expect(floorMarks(parts)).toEqual([{ progress: expect.closeTo(start, 9), floorId: '01' }]);
    expect(floorAtProgress(parts, start + 1e-6)).toBe('01');
  });
  it('reveal is continuous and non-decreasing from the ride start to the route end: the ride reveals the share, the floor part the rest', () => {
    expect(playbackPlanPosition(parts, start + 1e-9)!.reveal).toBeCloseTo(0, 4);
    expect(playbackPlanPosition(parts, (start + end) / 2)!.reveal).toBeCloseTo(ridePart.ride.share / 2, 6);
    expect(playbackPlanPosition(parts, end - 1e-9)!.reveal).toBeCloseTo(ridePart.ride.share, 4);
    expect(playbackPlanPosition(parts, end + 1e-9)!.reveal).toBeCloseTo(ridePart.ride.share, 4);
    let previous = -1;
    for (let i = 0; i <= 400; i++) {
      const reveal = playbackPlanPosition(parts, start + (1 - start) * i / 400 * .999999)!.reveal;
      expect(reveal).toBeGreaterThanOrEqual(previous - 1e-9); previous = reveal;
    }
    expect(playbackPlanPosition(parts, 1)!.reveal).toBeCloseTo(1, 6);
  });
});

describe('the drawn line: ride in front of the floor part, heights per direction', () => {
  const walk = (parts: RoutePlaybackPart[]) => parts[2] as Extract<RoutePlaybackPart, { kind: 'floor' }>;
  const visualOf = (direction: 'up' | 'down', clear?: Parameters<typeof rideVisual>[2]) => {
    const { parts } = plan(direction);
    const floor = walk(parts); const length = Math.hypot(floor.points[1][0] - floor.points[0][0], floor.points[1][1] - floor.points[0][1]);
    const raw = { points: floor.points, sourceDistances: [0, length], sourceLength: length };
    return { parts, visual: rideVisual(raw, floor.ride!, clear), raw, ride: floor.ride! };
  };
  it('starts at the lane entry, leaves it at the exit, then the route; arc stations are consistent with the share', () => {
    const { visual, ride, raw } = visualOf('up');
    expect(visual.points.slice(0, 2)).toEqual([ride.near, ride.far]);
    expect(visual.sourceDistances[0]).toBe(0);
    for (let i = 1; i < visual.sourceDistances.length; i++) expect(visual.sourceDistances[i]).toBeGreaterThan(visual.sourceDistances[i - 1]);
    expect(visual.sourceDistances[1] / visual.sourceLength).toBeCloseTo(ride.share, 6);
    expect(visual.sourceLength - visual.sourceDistances[1]).toBeCloseTo(raw.sourceLength, 6);
  });
  it('up on 01 rises from under the floor line to floor height and down on GF falls from the top of the model to floor height; the exit is at floor height and nothing after it differs', () => {
    const levels = (direction: 'up' | 'down') => { const { visual } = visualOf(direction); return visual.points.map((_, i) => rideLevelAt(visual, i)); };
    const up = levels('up'), down = levels('down');
    expect(up.slice(0, 2)).toEqual([-.35, FLOOR_LEVEL]); expect(down.slice(0, 2)).toEqual([1, FLOOR_LEVEL]);
    expect(up.slice(2).every(Number.isNaN)).toBe(true); expect(down.slice(2).every(Number.isNaN)).toBe(true);
    expect(treadHeight(FLOOR_LEVEL)).toBeCloseTo(.095, 3); // RouteLine LINE_Y: no drop after the exit
  });
  it('a reveal inside the ride puts the tip on the lane axis between entry and exit', () => {
    const { parts, visual, ride } = visualOf('up');
    const total = playbackPlanDuration(parts); const start = parts[0].duration / total, end = (parts[0].duration + RIDE_MS) / total;
    const tip = createReveal(); let previousY = Infinity;
    for (let i = 1; i <= 40; i++) {
      revealRoute(visual, playbackPlanPosition(parts, start + (end - start) * i / 41)!.reveal, tip);
            expect(tip.tipX).toBeCloseTo(ride.near[0], 0); expect(tip.tipY).toBeGreaterThanOrEqual(ride.far[1] - 1e-6);
      expect(tip.tipY).toBeLessThanOrEqual(previousY + 1e-6); previousY = tip.tipY;
    }
    revealRoute(visual, playbackPlanPosition(parts, end - 1e-9)!.reveal, tip);
    expect(Math.hypot(tip.tipX - ride.far[0], tip.tipY - ride.far[1])).toBeLessThan(1);
  });
  it('a join that would cross a wall is refused: the route follows the exit as it was', () => {
    const { visual, ride, raw } = visualOf('up', wallClearance([[[1500, 800], [2600, 800]]]));
    expect(visual.points.slice(2)).toEqual(raw.points);
    expect(visual.points.slice(0, 2)).toEqual([ride.near, ride.far]);
  });
});
const treadHeight = (level: number) => BLOCK_BASE_Y + (.14 + .52 * level) * BLOCK_HEIGHT + .035; // RouteLine.treadY

describe('landing join (visual only)', () => {
  const none = () => true;
  const landing: Point = [-20, 10], lead: Point = [-20, 40];
  const hook: Point[] = [[0, 80], [40, 80], [40, 40], [-15, 40], [-15, 120]];
  it('cuts a hook that runs away from the landing and comes back', () => {
    const joined = joinAtStart(hook, landing, lead, none)!;
    expect(joined[0]).toEqual(landing); expect(joined[1]).toEqual(lead);
    expect(joined.every(p => p[0] <= 0)).toBe(true); // nothing goes out to x = 40 and back
    expect(joined.at(-1)).toEqual([-15, 120]);
    const turn = (a: Point, b: Point, c: Point) => { const u = [b[0] - a[0], b[1] - a[1]], v = [c[0] - b[0], c[1] - b[1]]; return Math.abs(Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1])) * 180 / Math.PI; };
    for (let i = 2; i < joined.length; i++) expect(turn(joined[i - 2], joined[i - 1], joined[i])).toBeLessThan(120);
  });
  it('only prepends the lane piece when the route does not double back', () => {
    const straight: Point[] = [[0, 100], [0, 140], [0, 180]];
    expect(joinAtStart(straight, [-20, 10], [-20, 40], none)!.slice(0, 3)).toEqual([[-20, 10], [-20, 40], [0, 100]]);
  });
  it('is refused when the joining piece crosses a wall', () => {
    const clear = wallClearance([[[-40, 25], [0, 25]]]); // across the lead -> join piece
    expect(joinAtStart(hook, landing, lead, clear)).toBeNull();
  });
  it('cuts a hook at the route start after the exit: the line leaves the lane and goes on without going back', () => {
    const ride = { ...escalatorRideFor(west, [2197.77, 1426.54], 'down', gfFeatures)!, share: .3 } as EscalatorRide;
    const hook: Point[] = [[2197.77, 1426.54], [2232.93, 1450.89], [2200, 1450], [2110.49, 1449.27], [2112.5, 1404.3]]; // the real GF route start
    const len = hook.reduce((sum, p, i) => i ? sum + Math.hypot(p[0] - hook[i - 1][0], p[1] - hook[i - 1][1]) : 0, 0);
    const line = rideVisual({ points: hook, sourceDistances: [0, 43, 77, 167, 212].map(d => d * len / 212), sourceLength: len }, ride);
    expect(line.points.some(p => p[0] > 2210)).toBe(false); // nothing goes out east and back
    let worst = 0; for (let i = 2; i < line.points.length; i++) { const a = line.points[i - 2], b = line.points[i - 1], c = line.points[i]; const u = [b[0] - a[0], b[1] - a[1]], v = [c[0] - b[0], c[1] - b[1]]; worst = Math.max(worst, Math.abs(Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1])) * 180 / Math.PI); }
    expect(worst).toBeLessThan(120);
  });
});

describe('camera: the chase is carried across the floor switch (no overview, same offset)', () => {
  it('holds a running chase while the new floor has no line yet, and only an idle camera goes to the overview', () => {
    expect(chaseMode(true, true, true, true)).toBe('line');
    expect(chaseMode(true, false, true, true)).toBe('hold');
    expect(chaseMode(true, false, true, false)).toBe('overview');
    expect(chaseMode(true, false, false, false)).toBe('overview');
    expect(chaseMode(false, true, true, true)).toBe('overview');
  });
  it('a floor or visual change while chasing snaps (keeps the chase); otherwise it re-seeds', () => {
    expect(carryOnChange(true, true)).toBe(true); expect(carryOnChange(true, false)).toBe(false); expect(carryOnChange(false, true)).toBe(false);
  });
  it('the pose relative to the tip is the same on the new floor for the same heading, zoom and tilt', () => {
    const before = createPose(), after = createPose();
    const oldTip = [21.9, 14.3], entry = [20.7, 9.9]; const heading = 2.1;
    chasePose(oldTip[0], oldTip[1], heading, before); chasePose(entry[0], entry[1], heading, after);
    for (const key of ['px', 'py', 'pz', 'tx', 'ty', 'tz'] as const) {
      const shift = key.endsWith('x') ? entry[0] - oldTip[0] : key.endsWith('z') ? entry[1] - oldTip[1] : 0;
      expect(after[key] - before[key]).toBeCloseTo(shift, 9);
    }
    expect(after.fov).toBe(before.fov);
  });
});

describe('the old floor ends at its lane entry; heading and pose carry by the escalator', () => {
  const upPlan = plan('up'), downPlan = plan('down');
  it('the floor part before the ride carries the old floor lane entry: same lane, same end of the casing', () => {
    const upLeave = (upPlan.parts[0] as Extract<RoutePlaybackPart, { kind: 'floor' }>).leave!, upRide = rideOf(upPlan.parts).ride;
    expect(upLeave.point[0]).toBeCloseTo(2209.8, 0); // GF east lane, low end (the 01 entry is the 01 east lane low end)
    expect(upLeave.lead[1]).toBeGreaterThan(upLeave.point[1]);
    expect(upLeave.heading).toBeCloseTo(upRide.heading, 1); // the same travel heading on both floors
    const downLeave = (downPlan.parts[0] as Extract<RoutePlaybackPart, { kind: 'floor' }>).leave!, downRide = rideOf(downPlan.parts).ride;
    expect(downLeave.point[0]).toBeCloseTo(2029.3, 0); expect(downLeave.heading).toBeCloseTo(downRide.heading, 1);
  });
  it('the old floor line ends exactly at the entry, along the lead; the arc grows by the approach, the old points keep their stations', () => {
    const raw = { points: [[2197.77, 1700], [2197.77, 1426.54]] as Point[], sourceDistances: [0, 273.46], sourceLength: 273.46 };
    const leave = (upPlan.parts[0] as Extract<RoutePlaybackPart, { kind: 'floor' }>).leave!;
    const line = leaveVisual(raw, leave);
    expect(line.points.at(-1)).toEqual(leave.point); expect(line.points.at(-2)).toEqual(leave.lead);
    expect(line.sourceDistances.slice(0, 2)).toEqual([0, 273.46]); expect(line.sourceLength).toBeGreaterThan(273.46);
    expect(line.leave?.heading).toBeCloseTo(leave.heading, 9);
    expect(leaveVisual(raw, leave)).toBe(line); // memoised
    expect(leaveVisual(raw, leave, wallClearance([[[1500, 1000], [2600, 1000]]]))).toBeDefined();
    const blocked = leaveVisual(raw, { ...leave, lead: [leave.lead[0], leave.lead[1]] }, () => false);
    expect(blocked.points).toEqual(raw.points); // a wall in the way: the line as it was
  });
  it('heading at the switch is the lane heading: it is exact at the end of the old line and held for the whole ride', () => {
    const lane = (upPlan.parts[0] as Extract<RoutePlaybackPart, { kind: 'floor' }>).leave!.heading;
    // The camera arrives at the window sideways (worst case) and still ends on the lane heading.
    const from = lane + 1.4;
    expect(leaveHeading(from, lane, FOLLOW_PARAMS.leaveWindow)).toBeCloseTo(from, 9);
    expect(Math.cos(leaveHeading(from, lane, FOLLOW_PARAMS.leaveHold) - lane)).toBeCloseTo(1, 9); // exact over the last 120 units (about .5 s) before the switch
    expect(Math.cos(leaveHeading(from, lane, 0) - lane)).toBeCloseTo(1, 9);
    let previous = from; for (let r = FOLLOW_PARAMS.leaveWindow; r >= 0; r -= 5) { const h = leaveHeading(from, lane, r); expect(Math.abs(h - lane)).toBeLessThanOrEqual(Math.abs(previous - lane) + 1e-9); previous = h; }
    expect(Math.cos(leaveHeading(lane - 5.5, lane, 0) - lane)).toBeCloseTo(1, 9); // wrapped angles take the short way round
    const ride = rideOf(upPlan.parts).ride;
    expect(Math.abs(ride.heading - lane) * 180 / Math.PI).toBeLessThan(5);
  });
  it('the pose relative to the entry is identical before and after the switch (tip at the entry on both floors, same heading)', () => {
    const leave = (upPlan.parts[0] as Extract<RoutePlaybackPart, { kind: 'floor' }>).leave!, ride = rideOf(upPlan.parts).ride;
    const heading = leave.heading; const oldEntry = [leave.point[0] / 100, leave.point[1] / 100], newEntry = [ride.near[0] / 100, ride.near[1] / 100];
    const before = createPose(), after = createPose();
    chasePose(oldEntry[0], oldEntry[1], heading, before); chasePose(newEntry[0], newEntry[1], ride.heading, after);
    for (const k of ['px', 'pz', 'tx', 'tz'] as const) {
      const i = k.endsWith('x') ? 0 : 1;
      expect(Math.abs((after[k] - newEntry[i]) - (before[k] - oldEntry[i]))).toBeLessThan(.01); // under 1 plan unit
    }
    expect(after.py).toBeCloseTo(before.py, 9);
  });
  it('driven frame by frame, the camera heading at the switch equals the lane heading (within 5 degrees) even from a sideways approach', () => {
    const lane = (upPlan.parts[0] as Extract<RoutePlaybackPart, { kind: 'floor' }>).leave!.heading;
    const raw = { points: [[2000, 1700], [2197.77, 1700], [2197.77, 1426.54]] as Point[], sourceDistances: [0, 197.77, 471.23], sourceLength: 471.23 };
    const line = leaveVisual(raw, (upPlan.parts[0] as Extract<RoutePlaybackPart, { kind: 'floor' }>).leave!);
    let heading = routeHeading(line, 0, FOLLOW_PARAMS.lookAheadPlan, 0); let leaving = false; let from = 0;
    const speed = .25; // plan units per ms
    for (let arc = 0; arc <= line.sourceLength; arc += speed * 16) {
      const remaining = line.sourceLength - arc;
      if (remaining < FOLLOW_PARAMS.leaveWindow) { if (!leaving) { leaving = true; from = heading; } heading = leaveHeading(from, line.leave!.heading, remaining); }
      else heading = dampAngle(heading, routeHeading(line, arc, FOLLOW_PARAMS.lookAheadPlan, heading), FOLLOW_PARAMS.headingRate, .016);
    }
    heading = leaveHeading(from, line.leave!.heading, 0);
    expect(Math.abs(Math.atan2(Math.sin(heading - lane), Math.cos(heading - lane))) * 180 / Math.PI).toBeLessThan(5);
  });
});

describe('arrival card timing is measured against the walk after the ride', () => {
  it('routeLengthOf excludes the ride, so the card grows over the same remaining distance as without a ride', () => {
    const { parts } = plan('down');
    const floor = parts[2] as Extract<RoutePlaybackPart, { kind: 'floor' }>;
    const length = Math.hypot(floor.points[1][0] - floor.points[0][0], floor.points[1][1] - floor.points[0][1]);
    const raw = { points: floor.points, sourceDistances: [0, length], sourceLength: length };
    const withRide = rideVisual(raw, floor.ride!);
    expect(withRide.sourceLength).toBeGreaterThan(length + 100);
    expect(routeLengthOf(withRide)).toBeCloseTo(length, 6);
    expect(routeLengthOf(raw)).toBe(length);
    for (const remaining of [0, 20, 60, 120, length]) expect(approachGrowth(remaining, routeLengthOf(withRide))).toBeCloseTo(approachGrowth(remaining, length), 9);
  });
});

describe('reveal and visual stay together while React hands the map the next part', () => {
  it('a finished visual keeps its end while playback is already in the next part, and a visual not reached yet stays at its start', () => {
    const oldLine = keyVisual({ points: [[0, 0], [1, 0]] as Point[], sourceDistances: [0, 1], sourceLength: 1 }, 0);
    const rideLine = keyVisual({ points: [[0, 0], [1, 0]] as Point[], sourceDistances: [0, 1], sourceLength: 1 }, 1);
    const live = { current: .02, key: 1 };
    expect(effectiveReveal(oldLine, live)).toBe(1); // the map still holds the old floor line: finished, not restarted at .02
    expect(effectiveReveal(rideLine, live)).toBe(.02);
    expect(effectiveReveal(rideLine, { current: .9, key: 0 })).toBe(0); // scrubbed back before React caught up
    expect(effectiveReveal({ points: [], sourceDistances: [], sourceLength: 0 }, live)).toBe(.02); // an unkeyed visual follows the live reveal
  });
});
