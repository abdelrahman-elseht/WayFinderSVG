// Covers apps/web/components/map-render/followCameraModel.ts (Follow view chase camera maths).
import { describe, expect, it } from 'vitest';
import type { VisualRoute } from '../../packages/routing/src/visual-route';
import { FOLLOW_PARAMS, blendPose, blocksSight, chasePose, createOccluder, createPose, dampAngle, dampFactor, overviewPose, pointAtArc, routeHeading, smoothstep, wrapAngle } from '../../apps/web/components/map-render/followCameraModel';

const route: VisualRoute = { points: [[0, 0], [100, 0], [100, 100], [200, 100]], sourceDistances: [0, 100, 200, 300], sourceLength: 300 };

describe('damping', () => {
  it('is frame-rate independent', () => {
    const once = 1 - (1 - dampFactor(4, .016)) ** 2; // two 16 ms steps
    expect(once).toBeCloseTo(dampFactor(4, .032), 10);
    expect(dampFactor(4, 0)).toBe(0);
  });
  it('turns the short way round and never overshoots', () => {
    expect(wrapAngle(3 * Math.PI)).toBeCloseTo(-Math.PI, 6);
    const next = dampAngle(Math.PI - .1, -Math.PI + .1, 3, .1);
    expect(next).toBeGreaterThan(Math.PI - .1); // moves up through pi, not back down through 0
    let angle = 0;
    for (let i = 0; i < 300; i++) angle = dampAngle(angle, 1, 3.2, 1 / 60);
    expect(angle).toBeLessThanOrEqual(1); expect(angle).toBeGreaterThan(.99);
  });
});

describe('route sampling and heading', () => {
  it('interpolates by arc length and clamps', () => {
    const out = { x: 0, y: 0 };
    expect(pointAtArc(route, 150, out)).toEqual({ x: 100, y: 50 });
    expect(pointAtArc(route, -5, out)).toEqual({ x: 0, y: 0 });
    expect(pointAtArc(route, 999, out)).toEqual({ x: 200, y: 100 });
  });
  it('looks ahead so a corner is anticipated, and uses the final stretch at the end', () => {
    expect(routeHeading(route, 10, 5, 9)).toBeCloseTo(0, 6); // along +x
    expect(routeHeading(route, 95, 30, 9)).toBeGreaterThan(0); // already turning toward +z
    expect(routeHeading(route, 300, 30, 9)).toBeCloseTo(0, 6); // last stretch runs along +x
    expect(routeHeading({ points: [[1, 1]], sourceDistances: [0], sourceLength: 0 }, 0, 5, 2.5)).toBe(2.5);
  });
});

describe('poses', () => {
  it('chase pose sits behind and above the arrow at the configured pitch', () => {
    const pose = chasePose(5, 3, 0, createPose());
    expect(pose.pz).toBeCloseTo(pose.tz, 6);
    expect(pose.px).toBeLessThan(5); // behind a +x heading
    expect(pose.tx).toBeCloseTo(5 + FOLLOW_PARAMS.focusAhead, 6);
    const pitch = Math.atan2(pose.py - pose.ty, pose.tx - pose.px) * 180 / Math.PI;
    expect(pitch).toBeCloseTo(FOLLOW_PARAMS.pitchDeg, 4);
    const turned = chasePose(5, 3, Math.PI / 2, createPose());
    expect(turned.pz).toBeLessThan(3); expect(turned.px).toBeCloseTo(turned.tx, 6);
  });
  it('the visitor zoom (D053) backs the chase camera off along the same line, aim and pitch unchanged', () => {
    const near = chasePose(5, 3, .4, createPose());
    const far = chasePose(5, 3, .4, createPose(), FOLLOW_PARAMS, 2.5);
    expect([far.tx, far.ty, far.tz]).toEqual([near.tx, near.ty, near.tz]);
    const length = (p: ReturnType<typeof createPose>) => Math.hypot(p.px - p.tx, p.py - p.ty, p.pz - p.tz);
    expect(length(near)).toBeCloseTo(FOLLOW_PARAMS.distance, 6);
    expect(length(far)).toBeCloseTo(FOLLOW_PARAMS.distance * 2.5, 6);
    expect((far.py - far.ty) / length(far)).toBeCloseTo((near.py - near.ty) / length(near), 6);
  });
  it('overview pose frames the same visible height as the orthographic camera', () => {
    const pose = overviewPose([1, 0, 2], [0, .6, .8], 12, createPose());
    const distance = Math.hypot(pose.px - 1, pose.py, pose.pz - 2);
    expect(2 * distance * Math.tan(pose.fov * Math.PI / 360)).toBeCloseTo(12, 6);
    expect([pose.tx, pose.ty, pose.tz]).toEqual([1, 0, 2]);
  });
  it('blends endpoints exactly and smoothstep eases', () => {
    const a = createPose(); const b = chasePose(1, 1, 0, createPose());
    expect(blendPose(a, b, 0, createPose())).toEqual(a);
    expect(blendPose(a, b, 1, createPose())).toEqual(b);
    expect(smoothstep(.5)).toBe(.5); expect(smoothstep(2)).toBe(1);
  });
});

describe('sight line occlusion', () => {
  // 2 x 2 block, 0.65 high, centred at the origin (plan units /100 with centre 0,0).
  const block = createOccluder([[-100, -100], [100, -100], [100, 100], [-100, 100]], .65, [0, 0]);
  it('blocks when the line passes through the block below its roof', () => {
    expect(blocksSight(block, -3, 1.6, 0, 3, .1, 0)).toBe(true);
  });
  it('does not block when the line passes over the roof, beside it, or ends at the near side', () => {
    expect(blocksSight(block, -3, 4, 0, 3, 3.5, 0)).toBe(false);
    expect(blocksSight(block, -3, 1.6, 3, 3, .1, 3)).toBe(false);
    expect(blocksSight(block, -3, 1.6, 0, -1.2, .1, 0)).toBe(false); // arrow in front of the block
  });
  it('works for concave footprints (an L shape does not block through its notch)', () => {
    const ell = createOccluder([[0, 0], [200, 0], [200, 100], [100, 100], [100, 200], [0, 200]], .65, [0, 0]);
    expect(blocksSight(ell, 3, 1.6, 1.5, 1.7, .1, 1.5)).toBe(false); // empty corner (x 1..2, z 1..2)
    expect(blocksSight(ell, -1, 1.6, .5, 3, .1, .5)).toBe(true);
  });
});
