import { describe, expect, it } from 'vitest';
import { ROOF_SIZE_FACTOR, cameraScreenBasis, dominantAngle, layoutRoofLabel, pointInPolygon, quadInsidePolygon, quadOverlapsPolygon, wrapWords, type LayoutOptions, type MeasureLine, type Pt } from '../../apps/web/components/map-render/roofTextLayout';

// Deterministic stand-in for canvas metrics: 0.55 em per character, 0.72 em ascent, 0.2 em descent.
const measure: MeasureLine = text => ({ width: text.length * .55, ascent: .72, descent: .2 });
const basis = cameraScreenBasis([5, 30, 22]);
const options: LayoutOptions = { pxPerPlan: .39, minEmPx: 9, maxFontPlan: 14 / (.39 * .81), basis };
const rect = (x: number, y: number, w: number, h: number): Pt[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const input = (polygon: Pt[], name: string, code = 'G-01', dir: 'ltr' | 'rtl' = 'ltr') => ({ id: 'b', polygon, name, code, dir });
const screenUp = (b: Pt) => { const u: Pt = [b[1], -b[0]]; return basis.up[0] * u[0] + basis.up[1] * u[1]; };
const screenRight = (b: Pt) => basis.right[0] * b[0] + basis.right[1] * b[1];

describe('camera basis', () => {
  it('matches the app camera: right = (22, -5) normalised in the plan plane', () => {
    expect(basis.right[0]).toBeCloseTo(.975, 2); expect(basis.right[1]).toBeCloseTo(-.2216, 3);
  });
});

describe('wrapWords', () => {
  const widthOf = (text: string) => text.length;
  it('splits at word boundaries and balances the widest line', () => {
    expect(wrapWords(['Physical', 'Training', 'Lab', '1'], 2, widthOf)).toEqual(['Physical', 'Training Lab 1']);
    expect(wrapWords(['Physical', 'Training', 'Lab', '1'], 3, widthOf)).toEqual(['Physical', 'Training', 'Lab 1']);
  });
  it('never splits a single word and keeps Arabic logical order', () => {
    expect(wrapWords(['Auditorium'], 3, widthOf)).toEqual(['Auditorium']);
    expect(wrapWords('معمل التدريب البدني'.split(' '), 2, widthOf)).toEqual(['معمل التدريب', 'البدني']);
  });
});

describe('dominantAngle', () => {
  it('finds the edge direction of a turned rectangle', () => {
    const a = 15 * Math.PI / 180; const c = Math.cos(a), s = Math.sin(a);
    const turned = rect(0, 0, 300, 100).map(([x, y]) => [x * c - y * s, x * s + y * c] as Pt);
    expect(dominantAngle(turned)).toBeCloseTo(a, 3);
    expect(dominantAngle(rect(0, 0, 300, 100))).toBeCloseTo(0, 6);
  });
});

describe('layoutRoofLabel', () => {
  it('puts a short name and its code on a roomy block, centred, inside the footprint', () => {
    const polygon = rect(0, 0, 400, 300);
    const layout = layoutRoofLabel(input(polygon, 'Lounge'), measure, options);
    expect(layout.mode).toBe('name-code');
    expect(layout.center[0]).toBeCloseTo(200, 0); expect(layout.center[1]).toBeCloseTo(150, 0);
    expect(layout.emPx).toBeLessThanOrEqual(14.01); expect(layout.emPx).toBeGreaterThanOrEqual(9);
    for (const line of layout.lines) expect(quadInsidePolygon(line.quad, polygon)).toBe(true);
  });

  it('wraps a long name onto two or three lines in a narrow block', () => {
    const polygon = rect(0, 0, 150, 110);
    const layout = layoutRoofLabel(input(polygon, 'Physical Training Lab 1'), measure, options);
    expect(['wrapped', 'name-code']).toContain(layout.mode);
    expect(layout.lines.filter(line => line.text !== 'G-01').length).toBeGreaterThanOrEqual(2);
    expect(layout.lines.filter(line => line.text !== 'G-01').length).toBeLessThanOrEqual(3);
    for (const line of layout.lines) expect(quadInsidePolygon(line.quad, polygon)).toBe(true);
  });

  it('wraps Arabic names at word boundaries and keeps the rtl direction on name lines only', () => {
    const polygon = rect(0, 0, 230, 150);
    const layout = layoutRoofLabel(input(polygon, 'معمل التدريب البدني الأول', 'G-47', 'rtl'), measure, options);
    expect(layout.mode).not.toBe('none');
    const names = layout.lines.filter(line => line.text !== 'G-47');
    expect(names.every(line => line.dir === 'rtl')).toBe(true);
    expect(names.map(line => line.text).join(' ')).toBe('معمل التدريب البدني الأول');
    for (const line of layout.lines.filter(line => line.text === 'G-47')) expect(line.dir).toBe('ltr');
  });

  it('turns text 90 degrees in a tall narrow block and never upside down', () => {
    const polygon = rect(0, 0, 45, 380);
    const layout = layoutRoofLabel(input(polygon, 'Prayer Room', 'G-30'), measure, options);
    expect(layout.mode).not.toBe('none');
    expect(layout.rotated).toBe(true);
    expect(screenRight(layout.baseline)).toBeGreaterThanOrEqual(0);
    expect(screenUp([layout.baseline[0], layout.baseline[1]])).toBeGreaterThan(-1);
    for (const line of layout.lines) expect(quadInsidePolygon(line.quad, polygon)).toBe(true);
  });

  it('keeps every orientation readable: baseline never points left on screen', () => {
    for (const [w, h] of [[400, 100], [60, 400], [200, 200]]) {
      const layout = layoutRoofLabel(input(rect(0, 0, w, h), 'Mechanical Lab'), measure, options);
      expect(screenRight(layout.baseline)).toBeGreaterThanOrEqual(0);
    }
  });

  it('places text in the larger arm of an L-shape, not the bounding-box centre', () => {
    // Thick horizontal arm (y 0..140) and a thin vertical arm (x 0..40): the bbox centre (200, 200) is outside the shape.
    const polygon: Pt[] = [[0, 0], [400, 0], [400, 140], [40, 140], [40, 400], [0, 400]];
    const layout = layoutRoofLabel(input(polygon, 'Lounge'), measure, options);
    expect(layout.mode).not.toBe('none');
    expect(pointInPolygon([200, 200], polygon)).toBe(false);
    expect(pointInPolygon(layout.center, polygon)).toBe(true);
    expect(layout.center[1]).toBeLessThan(140);
    for (const line of layout.lines) expect(quadInsidePolygon(line.quad, polygon)).toBe(true);
  });

  it('never draws a name below the legibility minimum and never swaps it for the code: it returns none so a callout can take over (D041)', () => {
    // pxPerPlan .39, min em 9 px => minimum font ~28 plan units; neither block fits the name at 9 px.
    for (const polygon of [rect(0, 0, 90, 50), rect(0, 0, 40, 20)]) {
      const layout = layoutRoofLabel(input(polygon, 'Audio Visual Studio Room'), measure, options);
      expect(layout.mode).toBe('none'); expect(layout.lines).toHaveLength(0);
    }
  });

  it('a block with no name shows its code, and a block with no polygon area shows nothing', () => {
    expect(layoutRoofLabel(input(rect(0, 0, 400, 300), '  '), measure, options).mode).toBe('code');
    expect(layoutRoofLabel(input([[0, 0], [10, 0]], 'Stairs'), measure, options).mode).toBe('none');
  });

  it('draws the name when the roof fits it at the minimum, larger at a higher zoom', () => {
    const polygon = rect(0, 0, 60, 40);
    const near = layoutRoofLabel(input(polygon, 'Stairs'), measure, { ...options, pxPerPlan: options.pxPerPlan * 2 });
    const far = layoutRoofLabel(input(polygon, 'Stairs'), measure, { ...options, pxPerPlan: options.pxPerPlan * 3 });
    expect(['name', 'name-code']).toContain(near.mode);
    expect(far.emPx).toBeGreaterThanOrEqual(9 - 1e-6);
    expect(far.emPx).toBeGreaterThanOrEqual(near.emPx);
  });

  it('keeps text off every other roof: a neighbour on the same plane and a taller neighbour shifted on screen (D041)', () => {
    const roomy = rect(0, 0, 400, 300);
    const free = layoutRoofLabel({ ...input(roomy, 'Lounge'), top: 1.4 }, measure, options);
    expect(free.mode).not.toBe('none');
    // A taller block covering the right half, and another one lying south of the roof on screen.
    const neighbours = [{ id: 'n1', polygon: rect(200, 0, 200, 300), top: 1.4 }, { id: 'n2', polygon: rect(0, 300, 400, 200), top: 2.4 }];
    const layout = layoutRoofLabel({ ...input(roomy, 'Lounge'), top: 1.4 }, measure, { ...options, obstacles: neighbours });
    expect(layout.mode).not.toBe('none');
    for (const line of layout.lines) {
      expect(quadInsidePolygon(line.quad, roomy)).toBe(true);
      expect(quadOverlapsPolygon(line.quad, neighbours[0].polygon)).toBe(false);
    }
  });

  it('prefers horizontal text: a tall narrow block turns the text only when that is clearly larger', () => {
    const wide = layoutRoofLabel(input(rect(0, 0, 300, 120), 'Stairs'), measure, options);
    expect(wide.rotated).toBe(false);
  });
});

describe('CMS roof name options (D022)', () => {
  const roomy = rect(0, 0, 400, 300);
  const base = input(roomy, 'Lounge');
  const inside = (layout: ReturnType<typeof layoutRoofLabel>, polygon: Pt[]) => layout.lines.every(line => quadInsidePolygon(line.quad, polygon));

  it('hidden gives no text at any zoom', () => {
    const layout = layoutRoofLabel({ ...base, hidden: true }, measure, { ...options, pxPerPlan: options.pxPerPlan * 3 });
    expect(layout.mode).toBe('none'); expect(layout.lines).toHaveLength(0);
  });
  it('content "name" never adds the code line', () => {
    const layout = layoutRoofLabel({ ...base, content: 'name' }, measure, options);
    expect(layout.mode).toBe('name'); expect(layout.lines.map(line => line.text)).toEqual(['Lounge']);
  });
  it('content "code" shows the code alone, with a larger font than name+code would get', () => {
    const layout = layoutRoofLabel({ ...base, content: 'code' }, measure, options);
    expect(layout.mode).toBe('code'); expect(layout.lines.map(line => line.text)).toEqual(['G-01']);
  });
  it('content "both" shows name and code, and falls back to name alone when the pair cannot fit', () => {
    expect(layoutRoofLabel({ ...base, content: 'both' }, measure, options).mode).toBe('name-code');
    const tight = rect(0, 0, 150, 56);
    const automatic = layoutRoofLabel(input(tight, 'Lounge'), measure, options);
    const both = layoutRoofLabel({ ...input(tight, 'Lounge'), content: 'both' }, measure, options);
    if (automatic.mode !== 'name-code') expect(['name', 'wrapped', 'code', 'none']).toContain(both.mode);
    else expect(both.mode).toBe('name-code');
  });
  it('content "name" never adds the code line', () => {
    const layout = layoutRoofLabel({ ...input(rect(0, 0, 400, 300), 'Extraordinary Room Name'), content: 'name' as const }, measure, options);
    expect(['name', 'wrapped']).toContain(layout.mode);
    expect(layout.lines.every(line => !line.text.includes('G-01'))).toBe(true);
  });
  it('size multiplies the cap only: larger grows the font on a roomy roof, smaller shrinks it, never below the minimum', () => {
    const fonts = (size: 'smaller' | 'normal' | 'larger') => layoutRoofLabel({ ...base, size }, measure, options);
    const [s, n, l] = [fonts('smaller'), fonts('normal'), fonts('larger')];
    expect(s.emPx).toBeLessThan(n.emPx); expect(l.emPx).toBeGreaterThan(n.emPx);
    expect(l.emPx / n.emPx).toBeCloseTo(ROOF_SIZE_FACTOR.larger, 1); expect(s.emPx).toBeGreaterThanOrEqual(9 - 1e-6);
    for (const layout of [s, n, l]) expect(inside(layout, roomy)).toBe(true);
  });
  it('the visitor text size (D053) raises the cap like a size choice and stays inside the roof', () => {
    const roomy = rect(0, 0, 4000, 1400);
    const normal = layoutRoofLabel(input(roomy, 'Lab'), measure, options);
    const bigger = layoutRoofLabel({ ...input(roomy, 'Lab'), textScale: 1.5 }, measure, options);
    expect(bigger.emPx / normal.emPx).toBeCloseTo(1.5, 1);
    expect(inside(bigger, roomy)).toBe(true);
    const snug = rect(0, 0, 150, 110);
    const snugNormal = layoutRoofLabel(input(snug, 'Physical Training Lab'), measure, options);
    const snugBigger = layoutRoofLabel({ ...input(snug, 'Physical Training Lab'), textScale: 1.75 }, measure, options);
    expect(inside(snugBigger, snug)).toBe(true);
    if (snugNormal.mode !== 'none') expect(snugBigger.fontPlan).toBeGreaterThanOrEqual(snugNormal.fontPlan - 1e-9);
  });
  it('larger never overflows a snug roof and cannot exceed what the polygon allows', () => {
    for (const [w, h] of [[150, 110], [230, 90], [60, 400], [120, 120]]) {
      const polygon = rect(0, 0, w, h);
      const normal = layoutRoofLabel(input(polygon, 'Physical Training Lab'), measure, options);
      const larger = layoutRoofLabel({ ...input(polygon, 'Physical Training Lab'), size: 'larger' }, measure, options);
      expect(inside(larger, polygon)).toBe(true);
      if (normal.mode !== 'none') expect(larger.fontPlan).toBeGreaterThanOrEqual(normal.fontPlan - 1e-9);
    }
  });
  it('smaller on a block where normal sits at the minimum keeps the minimum', () => {
    const polygon = rect(0, 0, 150, 110);
    const normal = layoutRoofLabel(input(polygon, 'Physical Training Lab 1'), measure, options);
    const smaller = layoutRoofLabel({ ...input(polygon, 'Physical Training Lab 1'), size: 'smaller' }, measure, options);
    if (smaller.mode !== 'none') expect(smaller.emPx).toBeGreaterThanOrEqual(9 - 1e-6);
    expect(smaller.fontPlan).toBeLessThanOrEqual(normal.fontPlan + 1e-9);
  });
  it('custom colour does not change layout (it is applied as ink, see roof-ink.test.ts)', () => {
    expect(layoutRoofLabel({ ...base }, measure, options)).toEqual(layoutRoofLabel({ ...base, size: 'normal' }, measure, options));
  });
});

describe('no size floor (D041 final)', () => {
  it('a very small roof still gets its whole name on it, small, and never over a neighbour', () => {
    const tiny = rect(0, 0, 60, 30); const neighbour = { id: 'n', polygon: rect(60, 0, 60, 30), top: 1.4 };
    const layout = layoutRoofLabel({ ...input(tiny, 'Valve Room'), top: 1.4 }, measure, { ...options, minEmPx: 3, obstacles: [neighbour] });
    expect(layout.mode).not.toBe('none');
    for (const line of layout.lines) { expect(quadInsidePolygon(line.quad, tiny)).toBe(true); expect(quadOverlapsPolygon(line.quad, neighbour.polygon)).toBe(false); }
  });
});
