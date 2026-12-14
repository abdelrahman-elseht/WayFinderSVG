// Owns: unit checks for the display-only master.svg edits (door symbols, drawing under or around raised blocks and lift/escalator footprints) in scripts/integration/map_display_filter.py, through map-raster.mjs.
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { computeDisplayRemovals, editDisplayPaths, rectPolygon } from '../../scripts/integration/map-raster.mjs';

const root = path.resolve(__dirname, '../..');
const block: number[][] = [[0, 0], [100, 0], [100, 100], [0, 100]];
const lift: number[][] = [[300, 0], [340, 0], [340, 40], [300, 40]];
const path_ = (id: string, layer: string, d: string) => `<path id="${id}" data-layer="${layer}" d="${d}"/>`;
const svg = [
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-200 -200 800 800">',
  path_('door-arc', 'A-WALL', 'M100,10 C103,10 106,14 106,20'),
  path_('edge-wall', 'A-WALL', 'M100,0 L100,100'),
  path_('facade', 'A-GLAZING-6700', 'M-50,0 L-50,100'),
  path_('facade-edge', 'A-GLAZING-6700', 'M100,0 L100,100'),
  path_('clip-block', 'A-WALL', 'M80,50 L200,50'),
  path_('clip-lift', 'A-WALL', 'M295,-100 L295,200'),
  path_('far', 'A-WALL', 'M500,500 L600,500'),
  '</svg>',
].join('');

describe('display-only master.svg edits', () => {
  it('removes door arcs and block-edge walls (facade included when it hugs a block), keeps far facade and linework, clips partial overlaps', () => {
    const removal = computeDisplayRemovals(root, svg, { blocks: [block], lifts: [lift], columns: [], sofas: [] }, { arcIds: [], leafIds: [] });
    const removed = Object.fromEntries(removal.removed.map((entry: { id: string; reason: string }) => [entry.id, entry.reason]));
    const clipped = Object.fromEntries(removal.clipped.map((entry: { id: string; reason: string }) => [entry.id, entry.reason]));
    expect(removed['door-arc']).toBe('door-arc-at-block');
    expect(removed['edge-wall']).toBe('block-edge');
    expect(removed).not.toHaveProperty('facade');
    expect(removed['facade-edge']).toBe('block-edge');
    expect(removed).not.toHaveProperty('far');
    expect(clipped['clip-block']).toBe('block-clip');
    expect(clipped['clip-lift']).toBe('lift-escalator-clip');
    expect(removed).not.toHaveProperty('clip-lift');
  });

  it('applies removals and clipped data to the SVG text without touching other paths', () => {
    const removal = computeDisplayRemovals(root, svg, { blocks: [block], lifts: [lift], columns: [], sofas: [] }, { arcIds: [], leafIds: [] });
    const edited = editDisplayPaths(svg, removal);
    expect(edited).not.toContain('id="door-arc"');
    expect(edited).not.toContain('id="edge-wall"');
    expect(edited).toContain('id="facade"');
    expect(edited).toContain('id="far" data-layer="A-WALL" d="M500,500 L600,500"');
    const clip = removal.clipped.find((entry: { id: string }) => entry.id === 'clip-block');
    expect(edited).toContain(`d="${clip.d}"`);
  });

  it('clips drawing under 3D columns (wall margin) and clears the sofa patch exactly', () => {
    const column = rectPolygon([200, 0], [20, 10], 0);
    const sofa = rectPolygon([500, 500], [40, 18], 0);
    const sofaSvg = [
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-200 -200 1000 1000">',
      path_('col-line', 'A-WALL', 'M190,-50 L190,50'),
      path_('sofa-line', 'A-WALL', 'M470,500 L530,500'),
      path_('sofa-outside', 'A-WALL', 'M470,600 L530,600'),
      '</svg>',
    ].join('');
    const removal = computeDisplayRemovals(root, sofaSvg, { blocks: [block], lifts: [], columns: [column], sofas: [sofa] }, { arcIds: [], leafIds: [] });
    const clipped = Object.fromEntries(removal.clipped.map((entry: { id: string; reason: string; d: string }) => [entry.id, entry]));
    expect(clipped['col-line'].reason).toBe('column-clip');
    expect(clipped['sofa-line'].reason).toBe('sofa-patch-clip');
    expect(clipped['sofa-line'].d).toMatch(/^M470\.000,500\.000L480\./);
    expect(clipped['sofa-line'].d).toMatch(/M520\.000,500\.000L530\.000,500\.000$/);
    expect(removal.removed.map((entry: { id: string }) => entry.id)).not.toContain('sofa-outside');
    expect(clipped).not.toHaveProperty('sofa-outside');
  });
});
