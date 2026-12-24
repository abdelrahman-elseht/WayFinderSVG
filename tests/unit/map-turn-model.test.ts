// D173: the pure maths of turning the map: the twist threshold, wrap-around, and roof names and logos turning over with a margin.
import { describe, expect, it } from 'vitest';
import { FIT_FILL, buildingFit } from '../../apps/web/components/map-render/sceneModel';
import { defaultRefPx } from '../../apps/web/components/map-render/roofPlan';
import { DEFAULT_AZIMUTH, FLIP_MARGIN, TWIST_START, createTwist, homeView, inHomeView, nextFlip, onlyTurned, nextQuarter, turnQuad, turnRoofQuads, wrapAngle } from '../../apps/web/components/map-render/mapTurn';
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

describe('the whole view of a turned map', () => {
  // A building four times wider than deep.
  const blocks = [{ polygon: [[0, 0], [4000, 0], [4000, 1000], [0, 1000]], height: .5 }] as unknown as Parameters<typeof homeView>[0];
  const center: [number, number] = [2000, 500]; const fallback = { width: 45, height: 25 };
  const areas = [{ width: 1300, height: 600 }, { width: 600, height: 1300 }];
  /** The building's size on screen, in px. */
  const size = (zoom: number, azimuth: number) => { const fit = buildingFit(blocks, center, 100, azimuth)!; return [fit.width * FIT_FILL * zoom, fit.height * FIT_FILL * zoom]; };
  it('is exactly the default view at the default direction, and again a full turn later', () => {
    for (const area of areas) for (const azimuth of [DEFAULT_AZIMUTH, at(360)]) {
      const fit = buildingFit(blocks, center)!;
      expect(homeView(blocks, center, fallback, area, azimuth)).toEqual({ x: fit.x, z: fit.z, zoom: defaultRefPx(fit, area.width, area.height) });
    }
  });
  it('keeps the whole building inside the margin at 45, 90 and 180 degrees, and fills it', () => {
    for (const area of areas) {
      for (const turn of [0, 45, 90, 180]) {
        const { zoom } = homeView(blocks, center, fallback, area, at(turn)); const [width, height] = size(zoom, at(turn));
        expect(width).toBeLessThanOrEqual(area.width * FIT_FILL + 1e-6); expect(height).toBeLessThanOrEqual(area.height * FIT_FILL + 1e-6);
        // Never smaller than needed: one side reaches the margin.
        expect(Math.max(width / area.width, height / area.height)).toBeCloseTo(FIT_FILL);
      }
    }
    // A long building turned upright: smaller on a wide screen, larger on a tall one.
    expect(homeView(blocks, center, fallback, areas[0], at(90)).zoom).toBeLessThan(homeView(blocks, center, fallback, areas[0], at(0)).zoom);
    expect(homeView(blocks, center, fallback, areas[1], at(90)).zoom).toBeGreaterThan(homeView(blocks, center, fallback, areas[1], at(0)).zoom);
  });
  it('refits from the whole view only: not after zooming in or moving', () => {
    const home = homeView(blocks, center, fallback, areas[0], DEFAULT_AZIMUTH);
    expect(inHomeView(home.zoom, home.x, home.z, home)).toBe(true);
    expect(inHomeView(home.zoom * 1.2, home.x, home.z, home)).toBe(false);
    expect(inHomeView(home.zoom, home.x + 1, home.z, home)).toBe(false);
  });
  it('takes a hand turn with a little finger movement as still whole, and a zoom step or a real move as not', () => {
    const from = { x: 0, z: 0, zoom: 20 };
    expect(onlyTurned(20 * 1.06, 1, 1, from, 500)).toBe(true);
    expect(onlyTurned(20 * 1.2, 0, 0, from, 500)).toBe(false);
    expect(onlyTurned(20 / 1.2, 0, 0, from, 500)).toBe(false);
    expect(onlyTurned(20, 5, 0, from, 500)).toBe(false);
  });
});
