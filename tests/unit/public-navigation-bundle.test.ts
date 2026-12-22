import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { FloorBundle } from '@wayfinding/map-engine';
import floor from '../../data/buildings/B03/GF.json';
import graph from '../../data/buildings/B03/GF.graph.json';
import content from '../../content/B03/GF.json';
import firstFloor from '../../data/buildings/B03/01.json';
import firstGraph from '../../data/buildings/B03/01.graph.json';
import secondFloor from '../../data/buildings/B03/02.json';
import secondGraph from '../../data/buildings/B03/02.graph.json';
import { findRoute } from '../../packages/routing/src/index';
import { createRouteSmoother } from '../../packages/routing/src/visual-route';
import { PUBLIC_WALL_DECIMALS, publicMapBundle, publicNavigationBundle, publicNavigationRevision } from '../../apps/web/lib/public-navigation-bundle';
import { multiFloorNavigation } from '../../apps/web/lib/multi-floor-navigation';

describe('public navigation bundle', () => {
  const bundle = { floorData: floor, graph, contents: content } as unknown as FloorBundle;

  it('uses content-revisioned source map URLs and excludes authoring-only graph data', () => {
    const published = publicNavigationBundle(bundle);
    const svg = readFileSync(path.join(process.cwd(), 'apps/web/public/maps/B03/GF/master.svg'));
    const sourceRevision = createHash('sha256').update(svg).digest('hex').slice(0, 16);

    expect(published.floorData.floor.mapAsset).toBe(`/maps/B03/GF/master.svg?v=${sourceRevision}`);
    expect(published.graph.adminAuthoring).toBeUndefined();
    expect(publicNavigationRevision(published)).toMatch(/^[a-f0-9]{64}$/);
  });

  it('keeps non-B03 map paths unchanged', () => {
    const bundle = publicNavigationBundle({
      floorData: { ...floor, building: { ...floor.building, id: 'OTHER' } },
      graph,
      contents: content,
    } as unknown as FloorBundle);
    expect(bundle.floorData.floor.mapAsset).toBe('/maps/B03/GF/master.svg');
  });

  it('keeps only transition nodes in the initial map bundle', () => {
    const mapBundle = publicMapBundle(bundle);
    expect(mapBundle.graph.nodes.every(node => node.type === 'elevator' || node.type === 'escalator')).toBe(true);
    expect(mapBundle.graph.edges).toEqual([]);
    expect(mapBundle.graph.walls).toEqual([]);
    expect(mapBundle.graph.navigableAreas).toEqual([]);
    expect(mapBundle.floorData.rooms).toHaveLength(floor.rooms.length);
  });

  it('keeps the own landing of each lift and escalator of the First Floor', () => {
    const firstFloorBundle = publicMapBundle({ floorData: firstFloor, graph: firstGraph, contents: [] } as unknown as FloorBundle);
    expect(firstFloorBundle.graph.nodes.filter(node => node.type === 'elevator' || node.type === 'escalator').map(node => node.id)).toEqual([
      'B03-01-admin-node-lift-4',
      'B03-01-admin-node-lift-5',
      'B03-01-admin-node-escalator-1',
      'B03-01-admin-node-escalator-2',
    ]);
    expect(firstFloorBundle.graph.nodes.find(node => node.id === 'B03-01-admin-node-lift-5')).toMatchObject({
      floorId: '01',
      type: 'elevator',
      transitionId: 'B03-transition-lift-5',
      point: [2538.09, 1313.59],
    });
  });

  // D058: walls are sent at 0.1 drawing units; navigable areas keep full precision.
  describe('wall rounding', () => {
    const sources = [
      { floorData: floor, graph, contents: content },
      { floorData: firstFloor, graph: firstGraph, contents: [] },
      { floorData: secondFloor, graph: secondGraph, contents: [] },
    ] as unknown as FloorBundle[];
    const published = sources.map(publicNavigationBundle);

    it('rounds wall points only', () => {
      const scale = 10 ** PUBLIC_WALL_DECIMALS;
      published.forEach((bundle, index) => {
        const source = sources[index].graph;
        expect(bundle.graph.walls).toHaveLength(source.walls.length);
        bundle.graph.walls.forEach((wall, w) => wall.forEach((point, p) => {
          expect(Math.abs(point[0] * scale - Math.round(point[0] * scale))).toBeLessThan(1e-6);
          expect(Math.abs(point[0] - source.walls[w][p][0])).toBeLessThanOrEqual(0.5 / scale + 1e-9);
          expect(Math.abs(point[1] - source.walls[w][p][1])).toBeLessThanOrEqual(0.5 / scale + 1e-9);
        }));
        expect(bundle.graph.navigableAreas).toBe(source.navigableAreas);
        expect(bundle.graph.nodes).toBe(source.nodes);
        expect(bundle.graph.edges).toBe(source.edges);
      });
    });

    // Every 199th door pair by default (about 80 routes, some across floors); WALL_ROUNDING_STEP=1 compares all of them (slow).
    const step = Number(process.env.WALL_ROUNDING_STEP ?? 199);
    it('keeps every sampled room-to-room route and its smoothed line', () => {
      const exact = multiFloorNavigation(sources), rounded = multiFloorNavigation(published);
      const doors = [...new Set(sources.flatMap(bundle => bundle.floorData.rooms.map(room => room.doorNodeId)).filter(Boolean))] as string[];
      const floorOf = new Map(exact.nodes.map(node => [node.id, node.floorId]));
      const smoothers = (bundles: FloorBundle[]) => new Map(bundles.map(bundle => [bundle.floorData.floor.id, createRouteSmoother(bundle.graph, { preservePolyline: bundle.floorData.floor.id === '02' })]));
      const exactSmooth = smoothers(sources), roundedSmooth = smoothers(published);
      let compared = 0;
      doors.forEach((start, i) => doors.forEach((end, j) => {
        if (start === end || (i * doors.length + j) % step) return;
        compared++;
        const a = findRoute(exact, start, end), b = findRoute(rounded, start, end);
        expect([b.status, b.edgeIds]).toEqual([a.status, a.edgeIds]);
        const floorId = floorOf.get(start)!;
        if (a.status !== 'ok' || floorId !== floorOf.get(end)) return;
        const sa = exactSmooth.get(floorId)!(a.points).points, sb = roundedSmooth.get(floorId)!(b.points).points;
        expect(sb).toHaveLength(sa.length);
        sa.forEach((point, k) => expect(Math.hypot(point[0] - sb[k][0], point[1] - sb[k][1])).toBeLessThan(1e-6));
      }));
      expect(compared).toBeGreaterThan(Math.min(50, 5000 / step));
    }, 3_600_000);
  });
});

