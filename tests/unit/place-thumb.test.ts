// A place thumbnail's pure parts (apps/web/lib/place-thumb.ts): the cover picture and the piece of the floor drawing.
import { describe, expect, it } from 'vitest';
import type { Room } from '@wayfinding/map-engine';
import { mapCrop, THUMB_RATIO } from '../../apps/web/lib/place-thumb';

const room = (id: string, x: number, patch: Partial<Room> = {}) => ({ id, category: 'office', centroid: [x + 50, 50], polygon: [[x, 0], [x + 100, 0], [x + 100, 100], [x, 100]], ...patch }) as unknown as Room;


describe('mapCrop', () => {
  const floor = [room('a', 0), room('b', 120), room('far', 5000), room('hall', 100, { category: 'circulation' })];
  it('centres the box on the room in the thumbnail shape, with its neighbours only', () => {
    const crop = mapCrop(floor[0], floor);
    expect(crop.box.x + crop.box.width / 2).toBe(50); expect(crop.box.y + crop.box.height / 2).toBe(50);
    expect(crop.box.width / crop.box.height).toBeCloseTo(THUMB_RATIO);
    expect(crop.shapes.map(shape => [shape.id, shape.self])).toEqual([['a', true], ['b', false]]); expect(crop.dot).toBeNull();
  });
  it('marks a place without an outline with a dot at its centroid', () => {
    const crop = mapCrop({ id: 'pt', centroid: [60, 60] }, floor);
    expect(crop.dot).toEqual([60, 60]); expect(crop.shapes.every(shape => !shape.self)).toBe(true);
  });
});
