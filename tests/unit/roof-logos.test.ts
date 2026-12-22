// Ownership: logos on roofs (D130): whose logo a block shows, where it goes on the real floors, the outline it gets on a roof where it would vanish, the texture grid and the mesh. Logos here are addresses only, no pictures.
// Drawing the pictures needs a real browser: tests/e2e/roof-logos.qa.spec.ts.
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import type { FloorBundle, Language } from '@wayfinding/map-engine';
import gf from '../../data/buildings/B03/GF.json'; import gfContent from '../../content/B03/GF.json';
import f1 from '../../data/buildings/B03/01.json'; import f1Content from '../../content/B03/01.json';
import f2 from '../../data/buildings/B03/02.json'; import f2Content from '../../content/B03/02.json';
import { applyPlaces, roofLogoOf } from '../../apps/web/lib/apply-places';
import { checkVenue, emptyVenue, type RoomTag, type VenuePlace } from '../../apps/web/lib/venue';
import { withRoofLogo } from '../../apps/web/components/admin/venue/roof-logo/roof-logo-model';
import { buildingFit, equipmentBlocksFor, floorCenter, obstaclesFor, roofBlocksFor, roomBlocksFor } from '../../apps/web/components/map-render/sceneModel';
import { CAMERA_OFFSET_XYZ, defaultRefPx, planKey, planRoofLayouts } from '../../apps/web/components/map-render/roofPlan';
import { LOGO_MIN_PX, LOGO_SMALL_PX, blockersFor, cameraScreenBasis, layoutRoofLabel, quadInsidePolygon, quadOverlapsPolygon, type LayoutOptions, type MeasureLine, type Pt } from '../../apps/web/components/map-render/roofTextLayout';
import { restroomMatrix } from '../../apps/web/components/map-render/landmarkPlacement';
import { OUTLINE_DARK, OUTLINE_LIGHT, atlasGrid, cellKey, outlineFor, readLogo } from '../../apps/web/components/map-render/roofLogoAtlas';
import { categoryColors, highContrastMapPalette, mapPalette } from '../../apps/web/components/palette';
import { mapThemeFor } from '../../apps/web/components/a11y/colour-modes';
import { buildRoofLogosModel } from '../../apps/web/components/map-render/roofLogosModel';

const LOGO = `/api/media/${'a'.repeat(64)}.webp`; const OWN = `/api/media/${'b'.repeat(64)}.webp`; const LAB = 'B03-GF-G-43';
const measure: MeasureLine = text => ({ width: text.length * .58, ascent: .74, descent: .2 });
const basis = cameraScreenBasis(CAMERA_OFFSET_XYZ);
const bundleOf = (floorData: unknown, contents: unknown) => ({ floorData, graph: {}, contents }) as unknown as FloorBundle;
const floors = [bundleOf(gf, gfContent), bundleOf(f1, f1Content), bundleOf(f2, f2Content)];
const shop = (patch: Partial<VenuePlace> = {}): VenuePlace => ({ roomId: LAB, floorId: 'GF', name: { en: 'Sample', ar: '' }, category: 'public', logo: LOGO, description: { en: '', ar: '' }, photo: null, status: 'open', ...patch });
const everyLogo = (bundle: FloorBundle): Record<string, RoomTag> => Object.fromEntries(bundle.floorData.rooms.map(room => [room.id, { logo: OWN }]));
function plan(bundle: FloorBundle, language: Language, width: number, height: number) {
  const { rooms, floor, mapFeatures } = bundle.floorData; const blocks = roomBlocksFor(rooms, bundle.contents); const roofs = roofBlocksFor(blocks, rooms, bundle.contents, language);
  const center = floorCenter(floor.viewBox); const refPx = defaultRefPx(buildingFit(blocks, center)!, width, height); const obstacles = obstaclesFor([...blocks, ...equipmentBlocksFor(mapFeatures)]);
  return { blocks, roofs, center, refPx, obstacles, tiers: planRoofLayouts(planKey(floor.id, language, refPx, roofs), roofs, measure, refPx, 3, obstacles) };
}

describe('whose logo stands on a block', () => {
  it('is the shop\'s, or the block\'s own while no shop stands there; never on a vacant block, never when switched off', () => {
    expect(roofLogoOf(shop(), { logo: OWN })).toBe(LOGO); expect(roofLogoOf(undefined, { logo: OWN })).toBe(OWN);
    expect(roofLogoOf(shop({ logo: null }), { logo: OWN })).toBeNull(); expect(roofLogoOf(shop({ status: 'vacant' }), { logo: OWN })).toBeNull();
    expect(roofLogoOf(shop(), { roofLogo: false })).toBeNull(); expect(roofLogoOf(undefined, { logo: OWN, roofLogo: false })).toBeNull(); expect(roofLogoOf(undefined, undefined)).toBeNull();
  });
  it('reaches the roof without a shop, keeps the room as it is, and keeps identity when nothing about logos changed', () => {
    const once = applyPlaces(floors[0], [], { [LAB]: { logo: OWN } }); const room = once.floorData.rooms.find(item => item.id === LAB)!;
    expect(room.roofLogo).toBe(OWN); expect(room.place).toBeUndefined(); expect(room.name).toBe(floors[0].floorData.rooms.find(item => item.id === LAB)!.name);
    expect(once.contents).toBe(floors[0].contents); expect(once.graph).toBe(floors[0].graph);
    expect(applyPlaces(floors[0], [], { [LAB]: { logo: OWN, offers: true } })).toBe(once);
    expect(applyPlaces(floors[0], [], { [LAB]: { facility: 'info' } })).toBe(floors[0]);
    const gone = applyPlaces(floors[0], [shop()], { [LAB]: { roofLogo: false } }).floorData.rooms.find(item => item.id === LAB)!;
    expect(gone.roofLogo).toBeUndefined(); expect(gone.place?.logo).toBe(LOGO); // the card and lists keep it
  });
  it('is stored as little as possible, and the venue file accepts only uploads', () => {
    const on = withRoofLogo({}, LAB, { logo: OWN }); expect(on).toEqual({ [LAB]: { logo: OWN } });
    const off = withRoofLogo(on, LAB, { shown: false }); expect(off).toEqual({ [LAB]: { logo: OWN, roofLogo: false } });
    expect(withRoofLogo(withRoofLogo(off, LAB, { shown: true }), LAB, { logo: null })).toEqual({});
    expect(checkVenue({ ...emptyVenue(), roomTags: off }, { mode: 'published' }).problems).toEqual([]); expect(checkVenue({ ...emptyVenue(), roomTags: off }, { mode: 'published' }).data.roomTags).toEqual(off);
    expect(checkVenue({ ...emptyVenue(), roomTags: { [LAB]: { logo: 'https://example.com/x.png' } } }, { mode: 'draft' }).problems).toMatchObject([{ section: 'roomTags', id: LAB, field: 'logo' }]);
  });
});

describe('where a logo goes', () => {
  for (const bundle of floors) for (const [width, height, screen] of [[1920, 950, 'big screen'], [390, 600, 'phone']] as const) for (const language of ['en', 'ar'] as const) {
    it(`${bundle.floorData.floor.id}, ${screen}, ${language}: inside its roof, clear of the name, other roofs and the toilet sign, and the right way up`, () => {
      const { blocks, roofs, center, refPx, obstacles, tiers } = plan(applyPlaces(bundle, [], everyLogo(bundle)), language, width, height);
      const byId = new Map(roofs.map(item => [item.id, item])); let logos = 0;
      tiers.forEach((layouts, index) => { for (const layout of layouts) {
        const { logo } = layout; if (!logo) continue; logos++;
        const block = byId.get(layout.id)!; const at = `${layout.id} tier ${index}`;
        expect(quadInsidePolygon(logo.quad, block.polygon), at).toBe(true);
        for (const line of layout.lines) expect(quadOverlapsPolygon(logo.quad, line.quad), at).toBe(false);
        for (const roof of blockersFor(layout.id, block.polygon, block.top, { obstacles, basis } as unknown as LayoutOptions)) expect(quadOverlapsPolygon(logo.quad, roof), at).toBe(false);
        const [tl, tr, , bl] = logo.quad; const right: Pt = [tr[0] - tl[0], tr[1] - tl[1]]; const up: Pt = [tl[0] - bl[0], tl[1] - bl[1]];
        const x = right[0] * basis.right[0] + right[1] * basis.right[1]; const slope = right[0] * basis.up[0] + right[1] * basis.up[1];
        expect(x, at).toBeGreaterThan(0); expect(Math.abs(slope), at).toBeLessThanOrEqual(x * 1.01); expect(up[0] * basis.up[0] + up[1] * basis.up[1], at).toBeGreaterThan(0);
        expect(right[0] * up[1] - right[1] * up[0], at).toBeLessThan(0); // not mirrored
        if (block.keepName) expect(layout.lines.length, at).toBeGreaterThan(0);
      } });
      expect(logos).toBeGreaterThan(roofs.length); // most blocks, on most tiers
      for (const block of blocks.filter(item => item.category === 'restroom')) {
        const ink = tiers.flatMap(layouts => layouts.filter(item => item.id === block.id).flatMap(item => [...item.lines.map(line => line.quad), ...(item.logo ? [item.logo.quad] : [])]));
        const e = restroomMatrix(block.polygon, center, ink).elements; const cx = e[12] * 100 + center[0], cy = e[14] * 100 + center[1], r = e[0] * 50;
        const ring = Array.from({ length: 24 }, (_, i): Pt => [cx + r * Math.cos(i * Math.PI / 12), cy + r * Math.sin(i * Math.PI / 12)]);
        expect(r, block.id).toBeGreaterThan(0); for (const quad of ink) expect(quadOverlapsPolygon(ring, quad), block.id).toBe(false);
      }
      expect(refPx).toBeGreaterThan(0);
    });
  }
  it('leaves the names of blocks without a logo exactly where they were', () => {
    const one = plan(applyPlaces(floors[0], [], { [LAB]: { logo: OWN } }), 'en', 1920, 950); const none = plan(floors[0], 'en', 1920, 950);
    one.tiers.forEach((layouts, index) => layouts.forEach((layout, i) => { if (layout.id !== LAB) expect(layout).toEqual(none.tiers[index][i]); else expect(layout.logo).toBeDefined(); }));
  });
  const options: LayoutOptions = { pxPerPlan: .39, minEmPx: 3, maxFontPlan: 28 / (.39 * .81), basis };
  const rect = (w: number, h: number): Pt[] => [[0, 0], [w, 0], [w, h], [0, h]];
  const on = (w: number, h: number, patch: object = {}) => layoutRoofLabel({ id: 'b', polygon: rect(w, h), name: 'Sample Shop', code: 'G-01', dir: 'ltr', logo: LOGO, ...patch }, measure, options);
  it('shows logo and name on a roomy roof, the logo alone on a small one, the name alone on a sliver', () => {
    const roomy = on(500, 350); expect(roomy.logo).toBeDefined(); expect(roomy.lines.map(line => line.text).join(' ')).toBe('Sample Shop');
    const small = on(90, 90); expect(small.mode).toBe('logo'); expect(small.lines).toEqual([]); expect(small.logo!.side * .39 * .8).toBeGreaterThanOrEqual(LOGO_SMALL_PX);
    const sliver = on(420, 40); expect(sliver.logo).toBeUndefined(); expect(sliver.lines).toHaveLength(1);
    expect(LOGO_MIN_PX).toBeGreaterThan(LOGO_SMALL_PX);
  });
  it('puts the logo where reading starts', () => {
    const across = (patch: object) => { const layout = on(700, 110, patch); return layout.logo!.quad[0][0] - layout.lines[0].quad[0][0]; };
    expect(across({})).toBeLessThan(0); expect(across({ dir: 'rtl' })).toBeGreaterThan(0);
  });
  it('never drops "Coming soon", a text staff asked for, or a name that must stay; a hidden name leaves the logo', () => {
    for (const [w, h] of [[90, 90], [120, 90], [200, 120], [500, 350]]) {
      const soon = on(w, h, { content: 'both', code: 'Coming soon' }); if (soon.logo) expect(soon.lines.map(line => line.text)).toContain('Coming soon'); expect(soon.lines.length).toBeGreaterThan(0);
      expect(on(w, h, { content: 'code' }).lines.map(line => line.text)).toEqual(['G-01']); expect(on(w, h, { keepName: true }).lines.length).toBeGreaterThan(0);
      expect(on(w, h, { hidden: true })).toMatchObject({ mode: 'logo', lines: [] });
    }
  });
});

describe('pictures and mesh', () => {
  const picture = (size: number, paint: (x: number, y: number) => readonly [number, number, number] | null) => { const data = new Uint8ClampedArray(size * size * 4); for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const c = paint(x, y); if (c) data.set([...c, 255], (y * size + x) * 4); } return readLogo(data, size, size); };
  const middle = (c: readonly [number, number, number]) => (x: number, y: number) => x >= 4 && x < 28 && y >= 12 && y < 20 && (x + y) % 3 ? c : null;
  const colours = { navy: [11, 53, 111], red: [200, 30, 40], green: [8, 120, 100], black: [0, 0, 0] } as const;
  const solidOf = (c: readonly [number, number, number]) => picture(32, middle(c))!.solid;
  const pale = [...new Set([...Object.values(categoryColors), mapPalette.hover, highContrastMapPalette.room])];
  it('finds the part of a logo that is not transparent', () => {
    expect(picture(32, middle([255, 255, 255]))!.box).toEqual({ x: 4, y: 12, width: 24, height: 8 });
    expect(picture(32, () => [90, 40, 130])!.box).toEqual({ x: 0, y: 0, width: 32, height: 32 }); expect(picture(32, () => null)).toBeNull();
  });
  it('gives a navy, red, green or black logo no outline on any pale roof of the palette, and a white one a dark outline', () => {
    for (const roof of pale) {
      for (const [name, colour] of Object.entries(colours)) expect(outlineFor(solidOf(colour), roof), `${name} on ${roof}`).toBeNull();
      expect(outlineFor(solidOf([255, 255, 255]), roof), roof).toBe(OUTLINE_DARK);
    }
    expect(outlineFor(solidOf([235, 203, 126]), categoryColors.public)).toBe(OUTLINE_DARK); // gold on gold
  });
  it('gives a dark logo a light outline on a dark roof: a selected one, and the dark and yellow colour modes', () => {
    const dark = mapThemeFor('dark', 'default'); const yellow = mapThemeFor('yellow', 'default');
    for (const roof of [mapPalette.selection, yellow.color(categoryColors.public)]) for (const colour of [colours.black, colours.navy]) expect(outlineFor(solidOf(colour), roof), roof).toBe(OUTLINE_LIGHT);
    expect(outlineFor(solidOf(colours.navy), dark.color(categoryColors.public))).toBe(OUTLINE_LIGHT);
    expect(outlineFor(solidOf([255, 255, 255]), mapPalette.selection)).toBeNull();
  });
  it('outlines only when more than a quarter of the solid pixels would be lost', () => {
    const mix = (white: number) => [...Array<number>(white).fill(1), ...Array<number>(100 - white).fill(0)];
    expect(outlineFor(mix(25), categoryColors.office)).toBeNull(); expect(outlineFor(mix(26), categoryColors.office)).toBe(OUTLINE_DARK);
  });
  it('keeps the texture of a floor within 2048 px, and its cells apart', () => {
    for (const count of [1, 2, 7, 45, 100, 140, 200]) {
      const grid = atlasGrid(count); expect(Math.max(grid.width, grid.height), String(count)).toBeLessThanOrEqual(2048);
      const spots = Array.from({ length: count }, (_, i) => grid.at(i)); expect(new Set(spots.map(({ x, y }) => `${x},${y}`)).size).toBe(count);
      for (const { x, y } of spots) { expect(x + grid.size + 8).toBeLessThanOrEqual(grid.width); expect(y + grid.size + 8).toBeLessThanOrEqual(grid.height); }
    }
    expect(atlasGrid(45).size).toBe(192);
  });
  const atlasOf = (url: string, solid: number[], roofs: readonly string[]) => {
    const keys = [...new Set(roofs.map(roof => cellKey(url, outlineFor(solid, roof))))]; const grid = atlasGrid(keys.length);
    return { texture: new THREE.Texture(), cells: new Map(keys.map((key, i) => [key, grid.cell(i)])), solid: new Map([[url, solid]]), line: [.01, .01] as const };
  };
  it('is one mesh with a range per zoom tier, fades with its block, and leaves out a logo that did not load', () => {
    const { tiers, center, roofs } = plan(applyPlaces(floors[2], [], everyLogo(floors[2])), 'en', 1920, 950); const tops = new Map(roofs.map(item => [item.id, item.top])); const roofOf = () => categoryColors.office;
    const model = buildRoofLogosModel(tiers, id => tops.get(id), center, atlasOf(OWN, solidOf(colours.navy), [roofOf()]), roofOf);
    expect(model.tierRanges.map(range => range.count / 6)).toEqual(tiers.map(layouts => layouts.filter(item => item.logo).length)); expect(model.geometry.drawRange.count).toBe(model.tierRanges[0].count);
    const id = tiers[0].find(item => item.logo)!.id; model.setFade(id, .25); const fade = [...model.geometry.getAttribute('aFade').array]; const corners = 4 * tiers.filter(layouts => layouts.some(item => item.id === id && item.logo)).length; expect(fade.filter(value => value === .25)).toHaveLength(corners);
    // The selected roof is navy: this block's logo gets the light outline there (1), and loses it again.
    const ring = () => [...model.geometry.getAttribute('aRing').array].filter(value => value !== 0);
    model.setSelected(id, mapPalette.selection); expect(ring()).toEqual(Array(corners).fill(1)); model.setSelected(null); expect(ring()).toEqual([]);
    expect(buildRoofLogosModel(tiers, id2 => tops.get(id2), center, { texture: new THREE.Texture(), cells: new Map(), solid: new Map(), line: [0, 0] }, roofOf).tierRanges.every(range => range.count === 0)).toBe(true);
    model.dispose();
  });
  it('takes two cells for the same logo on a pale and on a dark roof, and keeps its place and size', () => {
    const { tiers, center, roofs } = plan(applyPlaces(floors[2], [], everyLogo(floors[2])), 'en', 1920, 950); const tops = new Map(roofs.map(item => [item.id, item.top]));
    const [first, second] = tiers[0].filter(item => item.logo); const two = [[first, second]];
    const roofOf = (id: string) => id === first.id ? categoryColors.office : '#101010';
    const atlas = atlasOf(OWN, solidOf(colours.black), [roofOf(first.id), roofOf(second.id)]); expect([...atlas.cells.keys()]).toEqual([cellKey(OWN, null), cellKey(OWN, OUTLINE_LIGHT)]);
    const model = buildRoofLogosModel(two, id => tops.get(id), center, atlas, roofOf);
    const uv = model.geometry.getAttribute('uv'); expect(uv.getX(0)).not.toBe(uv.getX(4));
    const plain = buildRoofLogosModel(two, id => tops.get(id), center, atlas, () => categoryColors.office);
    expect([...plain.geometry.getAttribute('position').array]).toEqual([...model.geometry.getAttribute('position').array]);
  });
});
