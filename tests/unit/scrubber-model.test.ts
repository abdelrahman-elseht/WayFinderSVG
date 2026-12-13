import { describe, expect, it } from 'vitest';
import type { RoutePlaybackPart } from '../../apps/web/components/routePlayback';
import { floorAtProgress, floorMarks, partIndexAt, percentOf, progressFromPixel, stepForKey, trackFraction } from '../../apps/web/components/scrubberModel';

const parts: RoutePlaybackPart[] = [
  { kind: 'floor', floorId: 'GF', points: [[0, 0], [1, 0]], duration: 6000 },
  { kind: 'transition', floorId: '01', points: [[1, 0]], framePoints: [], fromNodeId: 'a', duration: 200 },
  { kind: 'floor', floorId: '01', points: [[1, 0], [2, 0]], duration: 3800 },
];

describe('scrubber model', () => {
  it('maps pixels to progress, clamped', () => {
    expect(progressFromPixel(150, 100, 200, false)).toBe(.25);
    expect(progressFromPixel(50, 100, 200, false)).toBe(0);
    expect(progressFromPixel(900, 100, 200, false)).toBe(1);
    expect(progressFromPixel(100, 100, 0, false)).toBe(0);
  });
  it('runs right to left in RTL, consistently with the thumb position', () => {
    expect(progressFromPixel(150, 100, 200, true)).toBe(.75);
    expect(trackFraction(.75, true)).toBe(.25);
    expect(trackFraction(.25, false)).toBe(.25);
    for (const p of [0, .2, .8, 1]) expect(progressFromPixel(100 + trackFraction(p, true) * 200, 100, 200, true)).toBeCloseTo(p);
  });
  it('marks the floor change where the transition part starts', () => {
    expect(floorMarks(parts)).toEqual([{ progress: .6, floorId: '01' }]);
    expect(floorMarks([parts[0]])).toEqual([]);
    expect(floorMarks([])).toEqual([]);
  });
  it('reports the floor and part at a progress value on both sides of the boundary', () => {
    expect(floorAtProgress(parts, .2)).toBe('GF');
    expect(floorAtProgress(parts, .59)).toBe('GF');
    expect(floorAtProgress(parts, .61)).toBe('01');
    expect(floorAtProgress(parts, .8)).toBe('01');
    expect(partIndexAt(parts, .3)).toBe(0);
    expect(partIndexAt(parts, .8)).toBe(2);
    expect(partIndexAt([], .5)).toBe(-1);
  });
  it('steps by 2% and 10%, and jumps with Home and End', () => {
    expect(stepForKey(.4, 'ArrowRight', false)).toBeCloseTo(.42);
    expect(stepForKey(.4, 'ArrowLeft', false)).toBeCloseTo(.38);
    expect(stepForKey(.4, 'ArrowUp', false)).toBeCloseTo(.42);
    expect(stepForKey(.4, 'ArrowDown', false)).toBeCloseTo(.38);
    expect(stepForKey(.4, 'PageUp', false)).toBeCloseTo(.5);
    expect(stepForKey(.4, 'PageDown', false)).toBeCloseTo(.3);
    expect(stepForKey(.4, 'Home', false)).toBe(0);
    expect(stepForKey(.4, 'End', false)).toBe(1);
    expect(stepForKey(.99, 'ArrowRight', false)).toBe(1);
    expect(stepForKey(.01, 'ArrowLeft', false)).toBe(0);
    expect(stepForKey(.4, 'a', false)).toBeNull();
  });
  it('makes Left/Right follow the screen in RTL', () => {
    expect(stepForKey(.4, 'ArrowRight', true)).toBeCloseTo(.38);
    expect(stepForKey(.4, 'ArrowLeft', true)).toBeCloseTo(.42);
    expect(stepForKey(.4, 'ArrowUp', true)).toBeCloseTo(.42);
  });
  it('rounds the percent', () => { expect(percentOf(.404)).toBe(40); expect(percentOf(2)).toBe(100); });
});
