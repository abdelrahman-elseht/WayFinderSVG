// Covers apps/web/lib/choice-prep.ts (D038): the playback inputs prepared while the transition dialog is open equal a fresh computation, a
// cancelled preparation leaves nothing half-made, the other option is unaffected, and a result built for other inputs is never returned.
import { describe, expect, it } from 'vitest';
import type { FloorBundle, NavigationEdge, NavigationGraph, NavigationNode, Point } from '@wayfinding/map-engine';
import { findRoute } from '@wayfinding/routing';
import { routePlaybackPlan } from '../../apps/web/components/routePlayback';
import { multiFloorNavigation, routeGraphForTransition } from '../../apps/web/lib/multi-floor-navigation';
import { buildRouteSteps, planSteps, stretchParts } from '../../apps/web/lib/route-steps';
import { hasPreparedPlayback, playbackFor, prepareChoiceSteps, type PlaybackInputs } from '../../apps/web/lib/choice-prep';

const area = (left: number, right: number): Point[] => [[left, -2], [right, -2], [right, 2], [left, 2]];
function node(id: string, floorId: 'GF' | '01', point: Point, type: NavigationNode['type'] = 'junction'): NavigationNode {
  return { id, buildingId: 'B03', floorId, point, type, status: 'candidate',
    ...(type === 'elevator' ? { transitionId: 'B03-transition-synthetic', transitionName: 'Synthetic lift', transitionAccessibility: 'confirmed' as const, transitionRestriction: 'open' as const } : {}) };
}
function edge(from: NavigationNode, to: NavigationNode): NavigationEdge {
  return { id: `${from.id}-${to.id}`, from: from.id, to: to.id, floorId: from.floorId, pathType: 'corridor', distance: Math.hypot(to.point[0] - from.point[0], to.point[1] - from.point[1]),
    distanceUnit: 'map-unit', accessibility: 'confirmed', restriction: 'open', status: 'candidate', bidirectional: true, geometry: [from.point, to.point] };
}
function bundle(floorId: 'GF' | '01', nodes: NavigationNode[], edges: NavigationEdge[]): FloorBundle {
  const graph: NavigationGraph = { routingPolicy: 'drawing-based', nodes, edges, metersPerUnit: null, calibrationStatus: 'unknown', navigableAreas: [area(-1, 41)], walls: [], status: 'candidate' };
  return { floorData: { floor: { id: floorId, level: floorId === 'GF' ? 0 : 1 } } as FloorBundle['floorData'], graph, contents: [] } as FloorBundle;
}

describe('dialog-time playback preparation', () => {
  const start = node('gf-start', 'GF', [0, 0]); const mid = node('gf-mid', 'GF', [10, 0]); const lift = node('gf-lift', 'GF', [30, 0], 'elevator');
  const upLift = node('f1-lift', '01', [30, 0], 'elevator'); const upRoom = node('f1-room', '01', [38, 2]); const upOther = node('f1-other', '01', [34, -1]);
  const ground = bundle('GF', [start, mid, lift], [edge(start, mid), edge(mid, lift)]);
  const first = bundle('01', [upLift, upRoom, upOther], [edge(upLift, upRoom), edge(upLift, upOther)]);
  const merged = multiFloorNavigation([ground, first]);
  const graph = routeGraphForTransition(merged, 'B03-transition-synthetic');
  const options = { accessibleOnly: false, unsafeGeometry: true };
  const routeA = findRoute(graph, start.id, upRoom.id, options);   // the option the visitor may choose
  const routeB = findRoute(graph, start.id, upOther.id, options);  // a different result object: stands for the other option
  const namesSource = {}; const floorName = () => undefined;
  const inputs = (route = routeA, over: Partial<PlaybackInputs> = {}): PlaybackInputs =>
    ({ graph, route, partialRoute: false, destinationNote: false, namesSource, floorName, language: 'en', voiceActive: false, speechRate: 1, ...over });
  const fresh = (input: PlaybackInputs) => {
    const baseParts = routePlaybackPlan(input.graph, input.route);
    const steps = buildRouteSteps({ graph: input.graph, route: input.route, parts: baseParts, partialRoute: input.partialRoute, destinationNote: input.destinationNote, floorName: input.floorName });
    const plan = planSteps(steps, baseParts, input.language, input.voiceActive, undefined, input.speechRate);
    return { baseParts, steps, plan, parts: stretchParts(baseParts, plan) };
  };
  const drain = (generator: Generator<void>) => { let units = 0; while (!generator.next().done) units++; return units; };

  it('routes are ok in the fixture', () => { expect(routeA.status).toBe('ok'); expect(routeB.status).toBe('ok'); });

  it('prepares in several small units and the real path then reads exactly the prepared objects, equal to a fresh computation', () => {
    const input = inputs();
    expect(hasPreparedPlayback(input)).toBe(false);
    expect(drain(prepareChoiceSteps(input))).toBeGreaterThan(1);
    expect(hasPreparedPlayback(input)).toBe(true);
    const read = playbackFor(input);
    expect(read).toEqual(fresh(input));
    expect(playbackFor(input).parts).toBe(read.parts);
    expect(playbackFor(input).steps).toBe(read.steps);
  });

  it('cancel: a preparation stopped between units leaves no finished plan, and the real path still gets the right value', () => {
    const input = inputs(routeA, { language: 'ar' });
    const job = prepareChoiceSteps(input);
    job.next(); // parts only, then the dialog is cancelled and the job is dropped
    expect(hasPreparedPlayback(input)).toBe(false);
    expect(playbackFor(input)).toEqual(fresh(input));
  });

  it('the other choice: preparing one option does not mark the other ready or hand out its objects', () => {
    const a = inputs(routeA, { voiceActive: true }); const b = inputs(routeB, { voiceActive: true });
    drain(prepareChoiceSteps(a));
    expect(hasPreparedPlayback(a)).toBe(true);
    expect(hasPreparedPlayback(b)).toBe(false);
    const readB = playbackFor(b);
    expect(readB).toEqual(fresh(b));
    expect(readB.baseParts).not.toBe(playbackFor(a).baseParts);
    expect(readB.parts[readB.parts.length - 1].points).not.toEqual(playbackFor(a).parts[playbackFor(a).parts.length - 1].points);
  });

  it('stale: a result built for other inputs is a miss and is never returned', () => {
    const base = inputs(routeA, { speechRate: 1.25 });
    drain(prepareChoiceSteps(base));
    const prepared = playbackFor(base);
    for (const over of [{ language: 'ar' as const }, { voiceActive: true }, { speechRate: 0.75 }, { namesSource: {} }, { partialRoute: true }, { destinationNote: true }]) {
      const other = { ...base, ...over };
      expect(hasPreparedPlayback(other)).toBe(false);
      const read = playbackFor(other);
      expect(read.plan).not.toBe(prepared.plan);
      expect(read).toEqual(fresh(other));
    }
    expect(playbackFor(base).plan).toBe(prepared.plan); // and the original is still there
  });
});
