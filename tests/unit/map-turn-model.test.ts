// D173: the pure maths of turning the map: the twist threshold, wrap-around, and roof names and logos turning over with a margin.
import { describe, expect, it } from 'vitest';
import { DEFAULT_AZIMUTH, FLIP_MARGIN, TWIST_START, createTwist, nextFlip, nextQuarter, turnQuad, turnRoofQuads, wrapAngle } from '../../apps/web/components/map-render/mapTurn';
import type { RoofLabelLayout } from '../../apps/web/components/map-render/roofTextLayout';

const deg = Math.PI / 180;
const at = (turn: number) => DEFAULT_AZIMUTH + turn * deg;

describe('map turn maths', () => {
  it('wraps an angle the shorter way round', () => {
    expect(wrapAngle(190 * deg)).toBeCloseTo(-170 * deg);
    expect(Math.abs(wrapAngle(-540 * deg))).toBeCloseTo(Math.PI);
    expect(wrapAngle(10 * deg - 350 * deg)).toBeCloseTo(20 * deg);
  });
  it('turns nothing until the twist passes the threshold, then only what is new, also across 180 degrees', () => {
    const twist = createTwist(175 * deg);
    expect(twist.move(175 * deg + TWIST_START * .9)).toBe(0);
    expect(twist.move(175 * deg + TWIST_START * 1.1)).toBe(0); // engaged: no jump
    expect(twist.move(-170 * deg)).toBeCloseTo(15 * deg - TWIST_START * 1.1);
    const pinch = createTwist(0); for (const angle of [3, -4, 5, -5, 2]) expect(pinch.move(angle * deg)).toBe(0);
  });
  it('turns a name over only past upside down by the margin, and back the same way', () => {
    const across: [number, number] = [Math.cos(DEFAULT_AZIMUTH), -Math.sin(DEFAULT_AZIMUTH)]; // reads straight across in the default view
    const flip = (state: boolean, turn: number) => nextFlip(state, ...across, at(turn));
    const margin = FLIP_MARGIN / deg;
    expect(flip(false, 80)).toBe(false);
    expect(flip(false, 90 + margin - 4)).toBe(false);
    expect(flip(false, 90 + margin + 4)).toBe(true);
    expect(flip(true, 90 - margin + 4)).toBe(true); // inside the margin it stays
    expect(flip(true, 90 - margin - 4)).toBe(false);
    expect(flip(false, 180)).toBe(true); expect(flip(false, -180)).toBe(true);
    expect(flip(true, 360)).toBe(false); expect(flip(true, 0)).toBe(false);
  });
  it('keeps a logo upright by quarter turns', () => {
    const x = Math.cos(DEFAULT_AZIMUTH); const z = -Math.sin(DEFAULT_AZIMUTH);
    expect(nextQuarter(0, x, z, at(40))).toBe(0);
    expect([90, 180, 270].map(turn => nextQuarter(0, x, z, at(turn)))).toEqual([3, 2, 1]);
  });
  it('mirrors a label about its own centre and puts it back exactly', () => {
    const layout = { center: [100, 200], baseline: [Math.cos(DEFAULT_AZIMUTH), -Math.sin(DEFAULT_AZIMUTH)] } as unknown as RoofLabelLayout;
    const position = new Float32Array([.5, 1, 1.5, 1.5, 1, 1.5, 1.5, 1, 2.5, .5, 1, 2.5]); const start = position.slice();
    const quads = [turnQuad(position, 0, layout)];
    expect(turnRoofQuads(position, quads, at(180), [0, 0], 100)).toBe(true);
    expect([...position.slice(0, 3)]).toEqual([1.5, 1, 2.5]);
    expect(turnRoofQuads(position, quads, at(181), [0, 0], 100)).toBe(false);
    turnRoofQuads(position, quads, at(0), [0, 0], 100);
    expect(position).toEqual(start);
  });
});
