// Covers apps/web/components/map-render/routeReveal.ts: must match clipVisualRouteAtProgress (routePlayback.ts) without allocating.
import { describe, expect, it } from 'vitest';
import type { VisualRoute } from '../../packages/routing/src/visual-route';
import { clipVisualRouteAtProgress } from '../../apps/web/components/routePlayback';
import { createReveal, revealRoute } from '../../apps/web/components/map-render/routeReveal';

const route: VisualRoute = { points: [[0, 0], [10, 0], [10, 10], [20, 10]], sourceDistances: [0, 10, 20, 30], sourceLength: 30 };

describe('revealRoute', () => {
  it('shows nothing at 0 and the whole route at 1', () => {
    const out = createReveal();
    expect(revealRoute(route, 0, out)).toMatchObject({ segments: 0, tipX: 0, tipY: 0, tipInterpolated: false });
    expect(revealRoute(route, 1, out)).toMatchObject({ segments: 3, tipX: 20, tipY: 10, tipInterpolated: false });
  });

  it('interpolates the tip inside a segment', () => {
    const out = revealRoute(route, 0.5, createReveal());
    expect(out).toMatchObject({ segments: 2, tipX: 10, tipY: 5, tipInterpolated: true });
  });

  it('ends exactly on a vertex without an interpolated tip', () => {
    const out = revealRoute(route, 1 / 3, createReveal());
    expect(out.tipInterpolated).toBe(false);
    expect([out.tipX, out.tipY]).toEqual([10, 0]);
    expect(out.segments).toBe(1);
  });

  it('matches clipVisualRouteAtProgress at many progress values', () => {
    const out = createReveal();
    for (let i = 0; i <= 40; i++) {
      const p = i / 40; revealRoute(route, p, out);
      const clip = clipVisualRouteAtProgress(route, p);
      const visible = out.tipInterpolated ? [...route.points.slice(0, out.segments), [out.tipX, out.tipY]] : route.points.slice(0, out.segments + 1);
      if (p > 0) expect(visible).toEqual(clip);
      expect([out.tipX, out.tipY]).toEqual(clip.at(-1) ?? [0, 0]);
    }
  });

  it('clamps bad progress and handles empty and single-point routes', () => {
    const out = createReveal();
    expect(revealRoute(route, Number.NaN, out).segments).toBe(0);
    expect(revealRoute(route, 7, out).segments).toBe(3);
    expect(revealRoute({ points: [], sourceDistances: [], sourceLength: 0 }, 0.5, out).segments).toBe(0);
    expect(revealRoute({ points: [[3, 4]], sourceDistances: [0], sourceLength: 0 }, 0.5, out)).toMatchObject({ segments: 0, tipX: 3, tipY: 4 });
  });

  it('writes into the caller object and returns it', () => {
    const out = createReveal();
    expect(revealRoute(route, 0.2, out)).toBe(out);
  });
});
