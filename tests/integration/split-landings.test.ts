// T808 to T811: each lift and escalator has its own landing on every floor. Compared with the shared landings it replaced (tests/fixtures/shared-landings.json,
// taken from the maps before the split): the same rooms are reachable, a lift is left where it was entered, an escalator is only taken the way it runs,
// and a floor still published with the shared landings keeps working beside floors that have the new ones.
import { describe, expect, it } from 'vitest';
import type { NavigationGraph, NavigationNode, Point } from '@wayfinding/map-engine';
import { findRoute, walkDistances } from '@wayfinding/routing';
import { createPolylineValidator } from '../../packages/routing/src/geometry-safety';
import { journeyOf } from '../../apps/web/lib/journey';
import { landingNames } from '../../apps/web/lib/landing-names';
import { routeOfWay } from '../../apps/web/lib/route-prep';
import { buildRouteSteps } from '../../apps/web/lib/route-steps';
import { multiFloorNavigation, verticalLinks, type JoinableFloor } from '../../apps/web/lib/multi-floor-navigation';
import { roundedWalls } from '../../apps/web/lib/public-walls';
import floorGF from '../../data/buildings/B03/GF.json';
import graphGF from '../../data/buildings/B03/GF.graph.json';
import floor01 from '../../data/buildings/B03/01.json';
import graph01 from '../../data/buildings/B03/01.graph.json';
import floor02 from '../../data/buildings/B03/02.json';
import graph02 from '../../data/buildings/B03/02.graph.json';
import shared from '../fixtures/shared-landings.json';

type FloorId = 'GF' | '01' | '02';
const IDS: FloorId[] = ['GF', '01', '02'];
const data = { GF: floorGF, '01': floor01, '02': floor02 };
const graphs = { GF: graphGF, '01': graph01, '02': graph02 } as unknown as Record<FloorId, NavigationGraph>;
const isLanding = (node: NavigationNode) => node.type === 'elevator' || node.type === 'escalator';
/** The floor as it was published before the split. */
function before(id: FloorId): NavigationGraph {
  const landings = new Set(graphs[id].nodes.filter(isLanding).map(node => node.id));
  const old = shared[id] as unknown as Pick<NavigationGraph, 'nodes' | 'edges'>;
  return { ...graphs[id], nodes: [...graphs[id].nodes.filter(node => !landings.has(node.id)), ...old.nodes], edges: [...graphs[id].edges.filter(edge => !landings.has(edge.from) && !landings.has(edge.to)), ...old.edges] };
}
const floorOf = (id: FloorId, graph: NavigationGraph): JoinableFloor => ({ floorData: { floor: { id, level: data[id].floor.level } }, graph });
const now = IDS.map(id => floorOf(id, graphs[id]));
const old = IDS.map(id => floorOf(id, before(id)));
const doors = (id: FloorId) => [...new Set(data[id].rooms.map(room => room.doorNodeId).filter((door): door is string => !!door))];
const PAIRS = IDS.flatMap(a => IDS.filter(b => b !== a).map(b => [a, b] as const));

/** Which rooms of the other floor each room reaches, by way. */
function reach(floors: JoinableFloor[], from: FloorId, to: FloorId): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  const journey = journeyOf({ bundles: floors, startFloorId: from, destinationFloorId: to, startNode: null, destinationNode: null })!;
  for (const way of journey.ways) for (const start of doors(from)) {
    const walk = walkDistances(way.graph, start, { unsafeGeometry: journey.unsafeGeometry });
    out.set(`${way.transitionId}|${start}`, new Set(doors(to).filter(door => walk.has(door))));
  }
  return out;
}

describe('one landing per lift and escalator', () => {
  it('has the landings of the plan, with one direction per escalator', () => {
    const landings = IDS.map(id => graphs[id].nodes.filter(isLanding).map(node => `${node.transitionName}${node.transitionDirection ? ` ${node.transitionDirection}` : ''}`));
    expect(landings).toEqual([['Lift 4', 'Lift 5', 'Escalator 1 down', 'Escalator 2 up'], ['Lift 4', 'Lift 5', 'Escalator 1 down', 'Escalator 2 up'], ['Lift 4', 'Lift 5']]);
  });

  it('joins every landing to the corridors by at least one line that passes the strict check on both wall sets', () => {
    for (const id of IDS) {
      const checks = [graphs[id].walls, roundedWalls(graphs[id].walls)].map(walls => createPolylineValidator({ ...graphs[id], walls }));
      for (const node of graphs[id].nodes.filter(isLanding)) {
        const lines = graphs[id].edges.filter(edge => edge.from === node.id || edge.to === node.id);
        expect(lines.some(edge => checks.every(safe => safe(edge.geometry as Point[]))), node.id).toBe(true);
      }
    }
  });

  it.each(PAIRS)('reaches from %s to %s exactly the rooms it reached before', (from, to) => {
    const after = reach(now, from, to), was = reach(old, from, to);
    expect([...after.keys()].sort()).toEqual([...was.keys()].sort());
    for (const [key, rooms] of after) expect([...rooms].sort(), key).toEqual([...was.get(key)!].sort());
    expect([...after.values()].some(rooms => rooms.size > 0)).toBe(true);
  }, 60_000);

  it.each(PAIRS)('changes floor once from %s to %s, in one lift or on the escalator that runs that way', (from, to) => {
    const names = new Map(now.flatMap(floor => floor.graph.nodes).map(node => [node.id, node]));
    const used = new Set<string>();
    for (const start of doors(from).filter((_, i) => i % 6 === 0)) for (const end of doors(to).filter((_, i) => i % 6 === 1)) {
      const journey = journeyOf({ bundles: now, startFloorId: from, destinationFloorId: to, startNode: start, destinationNode: end })!;
      for (const way of journey.ways) {
        const route = findRoute(way.graph, start, end, { unsafeGeometry: journey.unsafeGeometry });
        if (route.status !== 'ok') continue;
        const rides = route.nodeIds.flatMap((id, i) => i && names.get(id)!.floorId !== names.get(route.nodeIds[i - 1])!.floorId ? [[names.get(route.nodeIds[i - 1])!, names.get(id)!]] : []);
        expect(rides).toHaveLength(1);
        expect(rides[0][0].transitionId).toBe(rides[0][1].transitionId);
        used.add(rides[0][0].transitionName!);
        if (way.transitionId === 'escalator') expect(rides[0][0].transitionName).toBe(from === 'GF' ? 'Escalator 2' : 'Escalator 1');
      }
    }
    expect(used.size).toBeGreaterThan(0);
  }, 60_000);

  it('links an escalator one way and a lift both ways', () => {
    const joined = multiFloorNavigation(now);
    const ids = (from: string, to: string) => verticalLinks(joined, from, to).map(edge => edge.id).sort();
    expect(ids('GF', '01')).toEqual(['vertical-B03-transition-escalator-east-GF-01', 'vertical-B03-transition-lift-4-GF-01', 'vertical-B03-transition-lift-5-GF-01']);
    expect(ids('01', 'GF')).toEqual(['vertical-B03-transition-escalator-west-01-GF', 'vertical-B03-transition-lift-4-GF-01', 'vertical-B03-transition-lift-5-GF-01']);
    expect(ids('02', 'GF')).toEqual(['vertical-B03-transition-lift-4-GF-02', 'vertical-B03-transition-lift-5-GF-02']);
  });
});

describe('maps published before the split (T809)', () => {
  it('still route as one lift and one two-way escalator', () => {
    const joined = multiFloorNavigation(old);
    expect(verticalLinks(joined, 'GF', '01').map(edge => edge.id).sort()).toEqual(['vertical-B03-transition-escalator-west-GF-01', 'vertical-B03-transition-lift-5-GF-01']);
    expect(verticalLinks(joined, '01', 'GF')).toHaveLength(2);
    expect(verticalLinks(joined, 'GF', '02').map(edge => edge.id)).toEqual(['vertical-B03-transition-lift-5-GF-02']);
    expect(verticalLinks(joined, '02', '01').map(edge => edge.id)).toEqual(['vertical-B03-transition-lift-5-01-02']);
  });

  it.each(IDS)('with only floor %s still on the old map, every pair of floors reaches the same rooms', stale => {
    const mixed = IDS.map(id => floorOf(id, id === stale ? before(id) : graphs[id]));
    for (const [from, to] of PAIRS) {
      const after = reach(mixed, from, to), was = reach(old, from, to);
      for (const [key, rooms] of was) expect([...(after.get(key) ?? [])].sort(), `${from} to ${to}: ${key}`).toEqual([...rooms].sort());
    }
  }, 120_000);

  it('says up or down only when both floors know which way the escalator runs', () => {
    const ride = (floors: JoinableFloor[], from: FloorId, to: FloorId) => {
      const landings = new Map(floors.flatMap(({ floorData, graph }) => [...landingNames({ nodes: graph.nodes, features: data[floorData.floor.id as FloorId].mapFeatures as never })]));
      const journey = journeyOf({ bundles: floors, startFloorId: from, destinationFloorId: to, startNode: null, destinationNode: null })!;
      const way = journey.ways.find(item => item.transitionId === 'escalator')!;
      for (const startNode of doors(from)) for (const destinationNode of doors(to)) {
        const route = routeOfWay({ ...journey, startNode, destinationNode }, way, false);
        if (route.status === 'ok') return buildRouteSteps({ graph: way.graph, route, parts: [], landings }).find(step => step.kind === 'vertical')!.text.en;
      }
      throw new Error('no route');
    };
    expect([ride(now, 'GF', '01'), ride(now, '01', 'GF')]).toEqual(['Take the escalator up to floor 01.', 'Take the escalator down to floor GF.']);
    const mixed = [now[0], old[1], now[2]];
    expect([ride(mixed, 'GF', '01'), ride(mixed, '01', 'GF')]).toEqual(['Take the escalator to floor 01.', 'Take the escalator to floor GF.']);
  }, 60_000);
});
