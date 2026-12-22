// The 3D floor under the blocks (D130): the outlines agree with the routing data, and the model is one light mesh with a colour for every theme.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { GROUND_KINDS, FLOOR_Y, buildGround, paintGround, type GroundData } from '../../apps/web/components/map-render/groundModel';
import { DARK_PALETTE, YELLOW_PALETTE } from '../../apps/web/components/a11y/colour-modes';
import { contrastRatio } from '../../apps/web/components/map-render/roofInk';
import { highContrastMapPalette, mapPalette } from '../../apps/web/components/palette';

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
type P = readonly [number, number];
const ring = (flat: readonly number[]): P[] => Array.from({ length: flat.length / 2 }, (_, i) => [flat[i * 2], flat[i * 2 + 1]] as const);
const inside = ([x, y]: P, polygon: readonly P[]) => { let hit = false; for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) { const [xi, yi] = polygon[i], [xj, yj] = polygon[j]; if (yi > y !== yj > y && x < (xj - xi) * (y - yi) / (yj - yi) + xi) hit = !hit; } return hit; };
/** Every path of a graph, sampled every 5 units. */
function* along(edges: { geometry: P[] }[]) { for (const { geometry } of edges) for (let i = 1; i < geometry.length; i++) { const [a, b] = [geometry[i - 1], geometry[i]]; const steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 5) || 1; for (let s = 0; s <= steps; s++) yield [a[0] + (b[0] - a[0]) * s / steps, a[1] + (b[1] - a[1]) * s / steps] as P; } }

describe.each(['GF', '01', '02'])('ground of floor %s', id => {
  const data = JSON.parse(read(`data/buildings/B03/${id}.ground.json`)) as GroundData & { source: { master: string; sha256: string } };
  const { floor } = JSON.parse(read(`data/buildings/B03/${id}.json`)) as { floor: { viewBox: number[] } };
  const { edges } = JSON.parse(read(`data/buildings/B03/${id}.graph.json`)) as { edges: { geometry: P[] }[] };
  const [x, y, width, height] = floor.viewBox;
  const model = buildGround(data, [x + width / 2, y + height / 2]);

  it('was made from the drawing that is in the repository', () => {
    expect(createHash('sha256').update(read(data.source.master).replaceAll('\r\n', '\n')).digest('hex')).toBe(data.source.sha256);
  });
  it('has floor under every route path, and no void or closed area across one', () => {
    const outline = data.outline.map(shape => ring(shape[0])); const holes = [...data.voids, ...data.closed].map(shape => ring(shape[0]));
    const lost: P[] = [];
    for (const point of along(edges)) if (!outline.some(o => inside(point, o)) || holes.some(h => inside(point, h))) lost.push(point);
    expect(lost).toEqual([]);
  });
  it('is a small mesh with whole triangles that stays under the blocks', () => {
    const positions = model.geometry.getAttribute('position');
    expect(model.vertexCount % 3).toBe(0); expect(model.withoutTrees % 3).toBe(0);
    expect(model.vertexCount).toBeLessThan(12_000); expect(model.withoutTrees).toBeLessThan(5_000);
    let top = -Infinity; for (let i = 0; i < model.withoutTrees; i++) { top = Math.max(top, positions.getY(i)); expect(Number.isFinite(positions.getX(i) + positions.getZ(i))).toBe(true); }
    expect(top).toBeGreaterThanOrEqual(FLOOR_Y); expect(top).toBeLessThan(0);
  });
  it('takes its colours from the theme', () => {
    paintGround(model, DARK_PALETTE); const dark = [...model.geometry.getAttribute('color').array.slice(0, 3)];
    paintGround(model, mapPalette); expect([...model.geometry.getAttribute('color').array.slice(0, 3)]).not.toEqual(dark);
  });
});

it('only the ground floor has a garden, so only it has trees to leave out', () => {
  const kinds = (id: string) => { const model = buildGround(JSON.parse(read(`data/buildings/B03/${id}.ground.json`)), [0, 0]); return { trees: model.vertexCount - model.withoutTrees, grass: model.kinds.includes(GROUND_KINDS.indexOf('grass')) }; };
  expect(kinds('GF').trees).toBeGreaterThan(0); expect(kinds('GF').grass).toBe(true);
  for (const id of ['01', '02']) expect(kinds(id)).toEqual({ trees: 0, grass: false });
});

it('the route stands out from the floor in every theme, and voids and edges from the floor', () => {
  for (const palette of [mapPalette, highContrastMapPalette, DARK_PALETTE, YELLOW_PALETTE]) {
    expect(contrastRatio(palette.route, palette.floor)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(palette.route, palette.paving)).toBeGreaterThanOrEqual(4);
    expect(contrastRatio(palette.door, palette.floor)).toBeGreaterThanOrEqual(3);
  }
  for (const palette of [mapPalette, highContrastMapPalette]) { expect(contrastRatio(palette.floorVoid, palette.floor)).toBeGreaterThanOrEqual(3); expect(contrastRatio(palette.floorEdge, palette.floor)).toBeGreaterThanOrEqual(2.5); }
  for (const palette of [DARK_PALETTE, YELLOW_PALETTE]) expect(contrastRatio(palette.floorEdge, palette.floor)).toBeGreaterThanOrEqual(3);
});
