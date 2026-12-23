// Ownership: the Low reach map pad maths (apps/web/components/map-render/padModel.ts, D036): limits, pan basis, clamping, easing.
import { describe, expect, it } from 'vitest';
import { MAP_MAX_ZOOM, MAP_MIN_ZOOM, PAD_COMMANDS, applyCommand, blendPose, clampPose, easeOut, holdRates, inComfortableView, panBasis, type PadPose, type PadView } from '../../apps/web/components/map-render/padModel';

const azimuth = Math.atan2(5, 22);
const view: PadView = { viewWidth: 1000, viewHeight: 500, elevation: Math.atan2(30, Math.hypot(5, 22)), defaultAzimuth: azimuth, halfWidth: 40, halfDepth: 20 };
const start: PadPose = { x: 0, z: 0, zoom: 25, azimuth };

describe('pad model', () => {
  it('pans along the screen axes: up goes away from the camera, right is perpendicular', () => {
    const basis = panBasis(azimuth);
    expect(Math.hypot(basis.up.x, basis.up.z)).toBeCloseTo(1);
    expect(basis.up.x * Math.sin(azimuth) + basis.up.z * Math.cos(azimuth)).toBeCloseTo(-1);
    expect(basis.up.x * basis.right.x + basis.up.z * basis.right.z).toBeCloseTo(0);
    // The default camera offset is (5, 30, 22): the camera sits at +x +z, so screen right on the ground is +x and a little -z (matches FloorMap's routeFrame basis).
    expect(basis.right.x).toBeGreaterThan(0.9); expect(basis.right.z).toBeLessThan(0);
  });
  it('one pan step moves a quarter of the visible map; the opposite command undoes it', () => {
    const right = applyCommand(start, 'pan-right', view);
    expect(Math.hypot(right.x - start.x, right.z - start.z)).toBeCloseTo(view.viewWidth / start.zoom * .25, 5);
    const back = applyCommand(right, 'pan-left', view);
    expect(back.x).toBeCloseTo(0); expect(back.z).toBeCloseTo(0);
    const up = applyCommand(start, 'pan-up', view);
    expect(Math.hypot(up.x, up.z)).toBeCloseTo(view.viewHeight / start.zoom / Math.sin(view.elevation) * .25, 5);
  });
  it('zoom steps by 1.25 and never leaves the map limits; panning never leaves the floor', () => {
    expect(applyCommand(start, 'zoom-in', view).zoom).toBeCloseTo(31.25);
    expect(applyCommand(start, 'zoom-out', view).zoom).toBeCloseTo(20);
    let pose = start; for (let i = 0; i < 40; i++) pose = applyCommand(pose, 'zoom-in', view);
    expect(pose.zoom).toBe(MAP_MAX_ZOOM);
    for (let i = 0; i < 40; i++) pose = applyCommand(pose, 'zoom-out', view);
    expect(pose.zoom).toBe(MAP_MIN_ZOOM);
    pose = start; for (let i = 0; i < 80; i++) pose = applyCommand(pose, 'pan-right', view);
    expect(Math.abs(pose.x)).toBeLessThanOrEqual(view.halfWidth); expect(Math.abs(pose.z)).toBeLessThanOrEqual(view.halfDepth);
  });
  it('turns 15 degrees a step, all the way round, keeping the angle in (-180, 180] (D-academy-5: names turn over, so no limit)', () => {
    expect(applyCommand(start, 'rotate-right', view).azimuth - azimuth).toBeCloseTo(Math.PI / 12);
    let pose = start; for (let i = 0; i < 6; i++) pose = applyCommand(pose, 'rotate-left', view);
    expect(azimuth - pose.azimuth).toBeCloseTo(Math.PI / 2); // past the old 60 degrees
    for (let i = 0; i < 18; i++) pose = applyCommand(pose, 'rotate-left', view);
    expect(Math.cos(pose.azimuth - azimuth)).toBeCloseTo(1); // once round
    expect(Math.abs(pose.azimuth)).toBeLessThanOrEqual(Math.PI);
  });
  it('blends the shorter way round across 180 degrees', () => {
    const from = { ...start, azimuth: 170 * Math.PI / 180 }; const to = { ...start, azimuth: -170 * Math.PI / 180 };
    expect(blendPose(from, to, .5).azimuth).toBeCloseTo(Math.PI);
  });
  it('every command changes the pose, and a held command scales with the elapsed time', () => {
    for (const command of PAD_COMMANDS) expect(applyCommand(start, command, view)).not.toEqual(start);
    const short = applyCommand(start, 'zoom-in', view, .1, holdRates); const long = applyCommand(start, 'zoom-in', view, .2, holdRates);
    expect(long.zoom / start.zoom).toBeCloseTo((short.zoom / start.zoom) ** 2, 5);
  });
  it('eases out from 0 to 1 and blends poses without overshoot', () => {
    expect(easeOut(0)).toBe(0); expect(easeOut(1)).toBe(1); expect(easeOut(.5)).toBeGreaterThan(.5); expect(easeOut(2)).toBe(1);
    const to = applyCommand(start, 'pan-right', view);
    const mid = blendPose(start, to, easeOut(.4));
    expect(mid.x).toBeGreaterThan(start.x); expect(mid.x).toBeLessThan(to.x);
    expect(clampPose(to, view)).toEqual(to);
  });
  it('knows when a point is comfortably in the picture', () => {
    expect(inComfortableView(0, 0)).toBe(true); expect(inComfortableView(.9, 0)).toBe(false); expect(inComfortableView(0, -.8)).toBe(false);
  });
});
