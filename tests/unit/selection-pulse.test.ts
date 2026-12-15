// D050: the destination pulse. The value function (range, period, reduced motion) and the block batch behaviour: the selected block's own
// vertices are tinted between the selection colour and a lighter tint, other blocks are untouched, and turning the pulse off restores the plain colour.
import { describe, expect, it } from 'vitest';
import { Color } from 'three';
import { BlockBatchMesh } from '../../apps/web/components/map-render/BlockBatch';
import { blockBatchLayoutFor } from '../../apps/web/components/map-render/blockBatchModel';
import { PULSE_PERIOD_MS, PULSE_TINT, selectionPulse } from '../../apps/web/components/map-render/selectionPulse';
import { mapThemeFor } from '../../apps/web/components/a11y/colour-modes';
import type { MapBlock } from '../../apps/web/components/mapBlocks';

describe('selectionPulse', () => {
  it('stays within 0..1, starts and ends each cycle at the plain selection colour and peaks mid-cycle', () => {
    expect(selectionPulse(0, false)).toBeCloseTo(0, 10);
    expect(selectionPulse(PULSE_PERIOD_MS / 2, false)).toBeCloseTo(1, 10);
    for (let t = 0; t < 5000; t += 37) { const v = selectionPulse(t, false); expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); }
  });
  it('repeats every period, which is between 1.2 and 1.6 s', () => {
    expect(PULSE_PERIOD_MS).toBeGreaterThanOrEqual(1200); expect(PULSE_PERIOD_MS).toBeLessThanOrEqual(1600);
    for (const t of [0, 123, 700, 999]) expect(selectionPulse(t + PULSE_PERIOD_MS, false)).toBeCloseTo(selectionPulse(t, false), 9);
  });
  it('is smooth: no step between neighbouring samples is larger than a quarter of the range', () => {
    let previous = selectionPulse(0, false);
    for (let t = 10; t <= PULSE_PERIOD_MS; t += 10) { const v = selectionPulse(t, false); expect(Math.abs(v - previous)).toBeLessThan(.25); previous = v; }
  });
  it('reduced motion is constant (steady selection colour)', () => {
    for (const t of [0, 350, 700, 1234, 99999]) expect(selectionPulse(t, true)).toBe(0);
  });
});

const square = (x: number): [number, number][] => [[x, 0], [x + 100, 0], [x + 100, 100], [x, 100]];
const blocks: MapBlock[] = [
  { id: 'room-a', polygon: square(0), category: 'classroom', geometryStatus: 'candidate', height: 40 } as MapBlock,
  { id: 'room-b', polygon: square(200), category: 'classroom', geometryStatus: 'candidate', height: 40 } as MapBlock,
];
const theme = mapThemeFor('default', 'default');
const colourOf = (batch: BlockBatchMesh, id: string, kind: 'cap' | 'side') => {
  const index = batch.layout.indexOf.get(id)!; const start = kind === 'cap' ? batch.layout.capStart[index] : batch.layout.sideStart[index];
  const array = (batch.mesh.geometry.getAttribute('color').array as Float32Array);
  return new Color(array[start * 3], array[start * 3 + 1], array[start * 3 + 2]);
};
const hex = (c: Color) => c.getHexString();
const expected = (base: string, amount: number) => new Color(base).lerp(new Color(1, 1, 1), amount * PULSE_TINT);

describe('BlockBatchMesh pulse', () => {
  const make = () => { const batch = new BlockBatchMesh(blockBatchLayoutFor(blocks, [0, 0]), blocks); batch.paint(false, theme); return batch; };
  it('tints only the selected block between the selection colour and the lighter tint, and restores it when turned off', () => {
    const batch = make(); batch.setSelected(['room-a']);
    const plain = hex(colourOf(batch, 'room-a', 'cap')); const other = hex(colourOf(batch, 'room-b', 'cap'));
    expect(plain).toBe(hex(new Color(theme.palette.selection)));
    expect(batch.setPulse(true)).toBe(true); expect(batch.isPulsing).toBe(true);
    expect(batch.applyPulse(1)).toBe(true);
    expect(hex(colourOf(batch, 'room-a', 'cap'))).toBe(hex(expected(theme.palette.selection, 1)));
    expect(hex(colourOf(batch, 'room-a', 'side'))).toBe(hex(expected(theme.palette.selectionSide, 1)));
    expect(hex(colourOf(batch, 'room-a', 'cap'))).not.toBe(plain);
    expect(hex(colourOf(batch, 'room-b', 'cap'))).toBe(other);
    expect(batch.applyPulse(0)).toBe(true); expect(hex(colourOf(batch, 'room-a', 'cap'))).toBe(plain);
    batch.applyPulse(1); expect(batch.setPulse(false)).toBe(true);
    expect(hex(colourOf(batch, 'room-a', 'cap'))).toBe(plain); expect(batch.applyPulse(.5)).toBe(false);
  });
  it('uploads only the selected block range during the pulse, and everything after another colour write', () => {
    const batch = make(); batch.setSelected(['room-a']); batch.setPulse(true);
    const attribute = batch.mesh.geometry.getAttribute('color') as import('three').BufferAttribute;
    batch.applyPulse(.1); expect(attribute.updateRanges.length).toBe(0); // first write after a repaint uploads the whole buffer
    batch.applyPulse(.4); expect(attribute.updateRanges.length).toBe(2);
    const total = attribute.updateRanges.reduce((sum, range) => sum + range.count, 0); expect((attribute.array as Float32Array).length).toBeGreaterThan(total);
    batch.setHovered('room-b'); batch.applyPulse(.8); expect(attribute.updateRanges.length).toBe(0); // whole buffer: the hover write must reach the GPU
  });
  it('follows the selection: set during playback, moved with another room, cleared on reset', () => {
    const batch = make(); batch.setSelected(['room-a']); batch.setPulse(true); batch.applyPulse(1);
    const lit = hex(colourOf(batch, 'room-a', 'cap'));
    batch.setSelected(['room-b']); batch.applyPulse(1);
    expect(hex(colourOf(batch, 'room-a', 'cap'))).not.toBe(lit); expect(hex(colourOf(batch, 'room-b', 'cap'))).toBe(lit.length ? hex(expected(theme.palette.selection, 1)) : '');
    batch.setSelected([]); batch.setPulse(false); expect(batch.applyPulse(1)).toBe(false);
    expect(hex(colourOf(batch, 'room-b', 'cap'))).not.toBe(hex(expected(theme.palette.selection, 1)));
  });
  it('does not pulse in forced colors', () => {
    const batch = make(); batch.paint(true, theme); batch.setSelected(['room-a']); batch.setPulse(true);
    expect(batch.applyPulse(1)).toBe(false);
  });
});
