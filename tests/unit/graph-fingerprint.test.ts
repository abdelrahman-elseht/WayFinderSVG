// Ownership: collision-class tests for the routing graph fingerprint (cache key of findRoute).
// Covers sign flips, swaps and moves that cancelled in the old XOR-of-halves hash. Not a routing-output test.
import { describe, expect, it } from 'vitest';
import { findRoute, graphFingerprint } from '@wayfinding/routing';
import { syntheticCorner } from '../fixtures/routing';

const base = () => {
  const graph = syntheticCorner();
  graph.nodes[0].point[0] = 3.5; graph.nodes[0].point[1] = 7.25;
  graph.nodes[1].point[1] = 0.125;
  for (const edge of graph.edges) edge.geometry = edge.geometry?.map(point => [point[0], point[1]] as [number, number]);
  return graph;
};
const fp = (mutate: (graph: ReturnType<typeof base>) => void) => {
  const graph = base();
  mutate(graph);
  return graphFingerprint(graph);
};
const reference = graphFingerprint(base());

describe('graph fingerprint collision classes', () => {
  it('is stable for equal graphs', () => {
    expect(graphFingerprint(base())).toBe(reference);
    expect(reference).toMatch(/^[0-9a-f]{16}$/);
  });

  it('changes for one, two and many sign flips', () => {
    const flip = (graph: ReturnType<typeof base>, count: number) => {
      let left = count;
      for (const node of graph.nodes) for (const axis of [0, 1] as const) if (left > 0 && node.point[axis] !== 0) { node.point[axis] = -node.point[axis]; left--; }
    };
    const seen = new Set([reference]);
    for (const count of [1, 2, 3, 4, 5, 6]) {
      const value = fp(graph => flip(graph, count));
      expect(seen.has(value), `flip ${count}`).toBe(false);
      seen.add(value);
    }
  });

  it('gives every one of the 1024 sign-flip subsets of 10 wall coordinates a distinct fingerprint', () => {
    const seen = new Set<string>();
    for (let mask = 0; mask < 1024; mask++) {
      const graph = base();
      const wall = [[1, 2], [3, 4], [5, 6], [7, 8], [9, 11]] as [number, number][];
      for (let bit = 0; bit < 10; bit++) if (mask & (1 << bit)) wall[bit >> 1][bit & 1] *= -1;
      graph.walls = [[wall[0], wall[1]], [wall[2], wall[3]], [wall[4], wall[0]]];
      seen.add(graphFingerprint(graph));
    }
    expect(seen.size).toBe(1024);
  });

  it('changes when two sign flips are applied to a pair of coordinates', () => {
    expect(fp(graph => { graph.nodes[0].point = [-3.5, -7.25]; })).not.toBe(reference);
    expect(fp(graph => { graph.nodes[0].point = [-3.5, 7.25]; graph.nodes[1].point = [-10, 0.125]; })).not.toBe(reference);
  });

  it('changes when x and y swap, or two nodes swap coordinates', () => {
    expect(fp(graph => { graph.nodes[0].point = [7.25, 3.5]; })).not.toBe(reference);
    expect(fp(graph => { const [a, b] = [graph.nodes[0].point, graph.nodes[1].point]; graph.nodes[0].point = b; graph.nodes[1].point = a; })).not.toBe(reference);
  });

  it('changes when a value moves between fields', () => {
    expect(fp(graph => { graph.nodes[0].point = [3.5, 7.25]; graph.nodes[1].point = [0.125, 10]; })).not.toBe(reference);
    expect(fp(graph => { graph.edges[0].distance = graph.edges[1].distance + 1; graph.edges[1].distance = graph.edges[0].distance - 1; })).not.toBe(reference);
  });

  it('invalidates the findRoute cache after in-place sign flips', () => {
    const graph = syntheticCorner();
    expect(findRoute(graph, 'a', 'c').points).toEqual([[0, 0], [10, 0], [10, 10]]);
    // Node and edge geometry share point arrays, so two in-place flips move the whole corridor.
    graph.nodes[1].point[0] = -10;
    graph.nodes[2].point[0] = -10;
    expect(findRoute(graph, 'a', 'c').points).toEqual([[0, 0], [-10, 0], [-10, 10]]);
  });
});
