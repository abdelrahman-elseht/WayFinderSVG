// Feature 7 on the published B03 maps (T802 to T811): what a closed lift, escalator or part of a corridor does to every journey, what the visitor is
// offered instead, what staff are told before closing, and a made-up floor plan with the escalators at opposite ends.
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { FloorBundle, NavigationGraph, Point, Room } from '@wayfinding/map-engine';
import { findRoute, walkDistances } from '@wayfinding/routing';
import { applyClosures, lineTouchesArea, type RoutingClosure } from '../../packages/routing/src/apply-closures';
import { detourSentence, closureSentence } from '../../apps/web/components/closures/closure-text';
import { closureImpact, type ImpactPlace, type ImpactStart } from '../../apps/web/lib/closure-impact';
import { blockingClosure, wayStates } from '../../apps/web/lib/closure-status';
import { journeyOf } from '../../apps/web/lib/journey';
import { landingNames } from '../../apps/web/lib/landing-names';
import { nearestPlace } from '../../apps/web/lib/nearest-place';
import { publishedFloorBundles } from '../../apps/web/lib/published-floors';
import { smoothPartCached } from '../../apps/web/lib/route-prep';
import { similarPlaces } from '../../apps/web/lib/similar-places';
import type { PublicClosure } from '../../apps/web/lib/venue';
import { syntheticEdge, syntheticNode } from '../fixtures/routing';

type FloorId = 'GF' | '01' | '02';
// Real maps and every pair of rooms: more than the usual 5 s when the whole suite runs at once.
vi.setConfig({ testTimeout: 60_000 });
let bundles: FloorBundle[]; let rooms: Room[];
beforeAll(async () => { bundles = await publishedFloorBundles(); rooms = bundles.flatMap(bundle => bundle.floorData.rooms).filter(room => room.doorNodeId); });
const floor = (id: string) => bundles.find(bundle => bundle.floorData.floor.id === id)!;
const room = (code: string) => rooms.find(item => item.code === code)!;
const on = (id: FloorId) => rooms.filter(item => item.floorId === id);
const reason = { en: 'Maintenance', ar: 'صيانة' };
const lift = (n: 4 | 5): PublicClosure => ({ id: `lift-${n}`, kind: 'lift', transitionId: `B03-transition-lift-${n}`, reason });
const escalator = (side: 'east' | 'west'): PublicClosure => ({ id: `esc-${side}`, kind: 'escalator', transitionId: `B03-transition-escalator-${side}`, reason });
const ends = (from: Room, to: Room) => ({ bundles, startFloorId: from.floorId, destinationFloorId: to.floorId, startNode: from.doorNodeId, destinationNode: to.doorNodeId });
const states = (from: Room, to: Room, closures: PublicClosure[]) => wayStates({ ...ends(from, to), closures, accessibleOnly: false })!;
const usedLanding = (graph: NavigationGraph, edgeIds: string[]) => { const edge = graph.edges.find(item => edgeIds.includes(item.id) && ['elevator', 'escalator'].includes(item.pathType)); return edge?.id.replace(/^vertical-B03-transition-/, ''); };
/** Every `step`-th pair of rooms between two floors. */
const pairs = (from: FloorId, to: FloorId, step: number) => on(from).flatMap(a => on(to).map(b => [a, b] as const)).filter(([a, b], i) => a !== b && i % step === 0);

describe('lifts', () => {
  it('Lift 5 is the right one and Lift 4 the left one, facing the doors, on all three floors', () => {
    for (const id of ['GF', '01', '02']) {
      const names = landingNames({ nodes: floor(id).graph.nodes, features: floor(id).floorData.mapFeatures ?? [] });
      expect(Object.fromEntries([...names.values()].filter(item => item.type === 'elevator').map(item => [item.name.en, item.side])), id).toEqual({ 'Lift 4': 'left', 'Lift 5': 'right' });
    }
  });

  // Floor 01 has rooms behind walls that the strict check of floor 02 journeys refuses, so more pairs are asked there.
  it.each([['GF', '02', 61], ['02', 'GF', 61], ['01', '02', 19], ['02', '01', 19], ['GF', '01', 61]] as const)('%s to %s: with one lift closed every route uses the other, with both none does', (from, to, step) => {
    let checked = 0;
    for (const [a, b] of pairs(from, to, step)) {
      const open = states(a, b, []).find(way => way.transitionId === 'elevator')!;
      if (!open.available) continue;
      checked += 1;
      for (const [closed, other] of [[4, 5], [5, 4]] as const) {
        const way = states(a, b, [lift(closed)]).find(item => item.transitionId === 'elevator')!;
        expect(way.available).toBe(true);
        expect(usedLanding(way.graph, way.route.edgeIds)).toMatch(new RegExp(`^lift-${other}-`));
        // "Another way" is said only when the usual lift is the closed one.
        expect(!!way.closure).toBe(usedLanding(open.graph, open.route.edgeIds)!.startsWith(`lift-${closed}-`));
      }
      const both = states(a, b, [lift(4), lift(5)]);
      expect(both.find(way => way.transitionId === 'elevator')).toMatchObject({ available: false });
      if (from === '02' || to === '02') expect(blockingClosure(both)).toBeDefined();
      else expect(both.find(way => way.transitionId === 'escalator')!.available).toBe(true);
    }
    expect(checked).toBeGreaterThan(4);
  });

  it('says which lift to use, by side', () => {
    const names = landingNames({ nodes: floor('GF').graph.nodes, features: floor('GF').floorData.mapFeatures ?? [] });
    const landing = (id: string) => [...names].find(([nodeId]) => nodeId.endsWith(id))![1];
    expect(detourSentence(lift(4), landing('lift-4'), 'en')).toBe('The left lift is closed, use the right one.');
    expect(detourSentence(lift(5), landing('lift-5'), 'ar')).toBe('المصعد الأيمن مقفول، استخدم الأيسر.');
    expect(closureSentence('unavailable', lift(5), 'ar')).toBe('غير متاح دلوقتي بسبب صيانة');
    expect(closureSentence('unavailable', { reason: { en: 'a private event', ar: 'حفلة خاصة' } }, 'en')).toBe('Not available now because of a private event');
  });

  it('with both closed, every floor 02 place that had a route offers up to three places that can be reached', () => {
    const start = room('G-01'); const closures = [lift(4), lift(5)]; let cut = 0;
    for (const place of on('02')) {
      const had = states(start, place, []).some(way => way.available); const now = blockingClosure(states(start, place, closures));
      expect(!!now, place.code).toBe(had);
      if (!had) continue;
      cut += 1;
      const candidates = rooms.filter(item => item.category === place.category && item.id !== place.id).map(item => ({ id: item.id, floorId: item.floorId, doorNodeId: item.doorNodeId }));
      const steps = similarPlaces({ candidates, bundles, startFloorId: 'GF', startNode: start.doorNodeId, accessibleOnly: false, closures });
      let result = steps.next(); while (!result.done) result = steps.next();
      const offered = result.value.map(id => rooms.find(item => item.id === id)!);
      expect(offered.length).toBeLessThanOrEqual(3);
      expect(offered.length).toBe(Math.min(3, candidates.filter(item => states(start, rooms.find(r => r.id === item.id)!, closures).some(way => way.available)).length));
      for (const item of offered) expect(states(start, item, closures).some(way => way.available), item.code).toBe(true);
      // The start's floor first, then the shorter walk.
      expect(offered.map(item => item.floorId)).toEqual([...offered.map(item => item.floorId)].sort((a, b) => Number(b === 'GF') - Number(a === 'GF')));
    }
    expect(cut).toBeGreaterThan(15);
  });
});

describe('escalators', () => {
  it('up on Escalator 2, down on Escalator 1; the closed direction offers the lift and never the other escalator', () => {
    for (const [from, to, own, other] of [['GF', '01', 'east', 'west'], ['01', 'GF', 'west', 'east']] as const) for (const [a, b] of pairs(from, to, 97)) {
      const usual = states(a, b, []).find(way => way.transitionId === 'escalator')!;
      if (!usual.available) continue;
      expect(usedLanding(usual.graph, usual.route.edgeIds)).toMatch(new RegExp(`^escalator-${own}-`));
      const closed = states(a, b, [escalator(own)]);
      expect(closed.find(way => way.transitionId === 'escalator')).toMatchObject({ available: false, closure: { id: `esc-${own}` } });
      expect(closed.find(way => way.transitionId === 'elevator')!.available).toBe(true); expect(blockingClosure(closed)).toBeUndefined();
      const unaffected = states(a, b, [escalator(other)]).find(way => way.transitionId === 'escalator')!;
      expect(unaffected.route).toEqual(usual.route); expect(unaffected.closure).toBeUndefined();
    }
  });
});

/** A spot in the middle of a route, closed with a small square. */
const middle = (points: Point[]): Point => { const half = points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - points[i][0], p[1] - points[i][1]), 0) / 2; let walked = 0;
  for (let i = 1; i < points.length; i++) { const [a, b] = [points[i - 1], points[i]]; const length = Math.hypot(b[0] - a[0], b[1] - a[1]); if (walked + length >= half) { const t = (half - walked) / (length || 1); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; } walked += length; }
  return points[0]; };
const square = ([x, y]: Point, half = 12): Point[] => [[x - half, y - half], [x + half, y - half], [x + half, y + half], [x - half, y + half]];

describe('part of a corridor', () => {
  it.each(['GF', '01'] as const)('%s: no route between any two rooms crosses the closed area, and reopening gives the old route', id => {
    const graph = floor(id).graph; const places = on(id);
    // Closed in the middle of four long routes; each time every pair of rooms is asked.
    const longest = [0, 13, 27, 41].flatMap(i => { const from = places[i % places.length]; const walks = walkDistances(graph, from.doorNodeId, { unsafeGeometry: true });
      const far = places.filter(place => walks.has(place.doorNodeId!)).sort((a, b) => walks.get(b.doorNodeId!)! - walks.get(a.doorNodeId!)!)[0]; return far && far !== from ? [[from, far] as const] : []; });
    expect(longest.length).toBeGreaterThan(2);
    let detours = 0, cut = 0, asked = 0;
    for (const [from, to] of longest) {
      const usual = findRoute(graph, from.doorNodeId, to.doorNodeId, { unsafeGeometry: true });
      const area = square(middle(usual.points)); const closure: RoutingClosure = { id: 'c', kind: 'corridor', floorId: id, area };
      const closed = applyClosures(graph, [closure]);
      for (const a of places) {
        const before = walkDistances(graph, a.doorNodeId, { unsafeGeometry: true }), after = walkDistances(closed, a.doorNodeId, { unsafeGeometry: true });
        for (const b of places) if (after.has(b.doorNodeId!) && a !== b) { asked += 1; expect(after.get(b.doorNodeId!)!).toBeGreaterThanOrEqual(before.get(b.doorNodeId!)! - 1e-6); }
        for (const b of places) if (a !== b && (places.indexOf(a) + places.indexOf(b)) % 5 === 0) {
          const route = findRoute(closed, a.doorNodeId, b.doorNodeId, { unsafeGeometry: true });
          if (route.status !== 'ok') { if (before.has(b.doorNodeId!)) cut += 1; continue; }
          expect(lineTouchesArea(route.points, area), `${a.code} to ${b.code}`).toBe(false);
          if (route.distance > before.get(b.doorNodeId!)! + 1e-6) detours += 1;
        }
      }
      expect(closed.edges.filter(edge => edge.restriction === 'closed' && !lineTouchesArea(edge.geometry, area))).toEqual([]);
      expect(applyClosures(graph, [])).toBe(graph);
      expect(findRoute(applyClosures(graph, []), from.doorNodeId, to.doorNodeId, { unsafeGeometry: true })).toEqual(usual);
    }
    expect(asked).toBeGreaterThan(1000); expect(detours + cut).toBeGreaterThan(0);
  });

  it('the smoothed line keeps out of the area too', () => {
    const graph = floor('GF').graph; const from = room('G-01'); let checked = 0;
    for (const to of on('GF')) {
      const usual = findRoute(graph, from.doorNodeId, to.doorNodeId, { unsafeGeometry: true });
      if (usual.status !== 'ok' || usual.distance < 200) continue;
      const area = square(middle(usual.points)); const closures: PublicClosure[] = [{ id: 'c', kind: 'corridor', floorId: 'GF', area, reason }];
      const [way] = states(from, to, closures);
      if (!way.available) { expect(way.closure?.id).toBe('c'); continue; }
      const smooth = smoothPartCached(way.graph, { points: way.route.points, edgeIds: way.route.edgeIds, floorId: 'GF', kind: 'floor' } as never, way.route, [area]);
      expect(lineTouchesArea(smooth.points, area), to.code).toBe(false); checked += 1;
    }
    expect(checked).toBeGreaterThan(5);
  });

  it('does not blame maintenance for a place that never had a route', () => {
    const never = on('GF').find(place => !states(room('G-01'), place, []).some(way => way.available) && place.code !== 'G-01');
    if (!never) return;
    const area = square(floor('GF').graph.nodes.find(node => node.id === room('G-24').doorNodeId)!.point);
    expect(blockingClosure(states(room('G-01'), never, [{ id: 'c', kind: 'corridor', floorId: 'GF', area, reason }]))).toBeUndefined();
  });

  it('a quick button never answers with a place behind it', () => {
    const start = room('G-01'); const toilets = rooms.filter(item => item.category === 'restroom').map(item => ({ id: item.id, floorId: item.floorId, doorNodeId: item.doorNodeId }));
    const ask = (closures: PublicClosure[]) => nearestPlace({ candidates: toilets, bundles, startFloorId: 'GF', startNode: start.doorNodeId, accessibleOnly: false, closures });
    const usual = rooms.find(item => item.id === ask([]))!; const door = floor('GF').graph.nodes.find(node => node.id === usual.doorNodeId)!.point;
    const next = ask([{ id: 'c', kind: 'corridor', floorId: usual.floorId as FloorId, area: square(door, 6), reason }]);
    expect(next).not.toBe(usual.id); expect(next).not.toBeNull();
  });
});

describe('before closing', () => {
  const places = (): ImpactPlace[] => rooms.map(item => ({ id: item.id, name: item.name, code: item.code, floorId: item.floorId, node: item.doorNodeId }));
  const entrance = (): ImpactStart => ({ id: room('G-01').id, name: room('G-01').name, floorId: 'GF', node: room('G-01').doorNodeId, fixed: 'default' });
  it('one lift costs nothing; the second one costs all of floor 02', () => {
    expect(closureImpact({ closure: lift(4), closures: [], starts: [entrance()], places: places(), bundles })).toEqual([]);
    const [impact] = closureImpact({ closure: lift(4), closures: [lift(5)], starts: [entrance()], places: places(), bundles });
    expect(new Set(impact.lost.map(place => place.floorId))).toEqual(new Set(['02'])); expect(impact.lost.length).toBeGreaterThan(15); expect(impact.cutOff).toBe(false);
  });
  it('warns when the area covers the start itself', () => {
    const at = floor('GF').graph.nodes.find(node => node.id === room('G-01').doorNodeId)!.point;
    const [impact] = closureImpact({ closure: { id: 'c', kind: 'corridor', floorId: 'GF', area: square(at, 20) }, closures: [], starts: [entrance()], places: places(), bundles });
    expect(impact.cutOff).toBe(true);
  });
});

it('a made-up mall with three escalators far apart: each trip takes the open one that runs its way with the shorter walk, or none', () => {
  // Floors A (below) and B: a long corridor each. Up at x 0 and x 60, down at x 100.
  const made = (floorId: string, level: number) => {
    const xs = [0, 30, 60, 100].map(x => syntheticNode(`${floorId}-${x}`, [x, 0], { floorId, status: 'candidate' }));
    const landing = (x: number, name: string, direction: 'up' | 'down') => syntheticNode(`${floorId}-${name}`, [x, 5], { floorId, status: 'candidate', type: 'escalator', transitionId: name, transitionName: name, transitionDirection: direction, transitionAccessibility: 'unknown', transitionRestriction: 'unknown' });
    const stops = [landing(0, 'up-far', 'up'), landing(60, 'up-near', 'up'), landing(100, 'down', 'down')];
    const graph = { routingPolicy: 'drawing-based', status: 'candidate', metersPerUnit: null, calibrationStatus: 'unknown', walls: [], navigableAreas: [[[-10, -10], [120, -10], [120, 20], [-10, 20]]], nodes: [...xs, ...stops],
      edges: [...xs.slice(1).map((node, i) => syntheticEdge(xs[i], node, { status: 'candidate' })), syntheticEdge(xs[0], stops[0], { status: 'candidate' }), syntheticEdge(xs[2], stops[1], { status: 'candidate' }), syntheticEdge(xs[3], stops[2], { status: 'candidate' })] } as unknown as NavigationGraph;
    return { floorData: { floor: { id: floorId, level } }, graph };
  };
  const mall = [made('A', 0), made('B', 1)];
  const take = (from: string, to: string, closed: string[]) => {
    const journey = journeyOf({ bundles: mall, startFloorId: from[0], destinationFloorId: to[0], startNode: from, destinationNode: to, closures: closed.map(id => ({ id, kind: 'escalator', transitionId: id })) })!;
    expect(journey.ways.map(way => way.transitionId)).toEqual(['escalator']);
    const route = findRoute(journey.ways[0].graph, from, to, { unsafeGeometry: true });
    return route.status === 'ok' ? route.edgeIds.find(id => id.startsWith('vertical-'))!.split('-').slice(1, -2).join('-') : null;
  };
  expect(take('A-100', 'B-100', [])).toBe('up-near'); expect(take('A-0', 'B-0', [])).toBe('up-far');
  expect(take('A-100', 'B-100', ['up-near'])).toBe('up-far'); expect(take('A-100', 'B-100', ['up-near', 'up-far'])).toBeNull();
  expect(take('B-0', 'A-0', [])).toBe('down'); expect(take('B-0', 'A-0', ['down'])).toBeNull(); expect(take('B-0', 'A-0', ['up-near', 'up-far'])).toBe('down');
});
