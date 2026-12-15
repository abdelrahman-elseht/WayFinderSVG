// Owns: unit checks for the display-only master.svg edits (door symbols, drawing under or around raised blocks and lift/escalator footprints) in scripts/integration/map_display_filter.py, through map-raster.mjs.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { computeDisplayRemovals, editDisplayPaths, rectPolygon } from '../../scripts/integration/map-raster.mjs';

const root = path.resolve(__dirname, '../..');
const VOID_EXEMPTION_REASON = 'void edge, user 2026-12-15';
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

  it('clips drawing under 3D columns and within 16 units of sofa patches, and keeps drawing beyond that', () => {
    const column = rectPolygon([200, 0], [20, 10], 0);
    const sofa = rectPolygon([500, 500], [40, 18], 0);
    const sofaSvg = [
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-200 -200 1000 1000">',
      path_('col-line', 'A-WALL', 'M190,-50 L190,50'),
      path_('sofa-line', 'A-WALL', 'M470,500 L530,500'),
      path_('sofa-part', 'A-WALL', 'M500,500 L600,500'),
      path_('sofa-outside', 'A-WALL', 'M470,600 L530,600'),
      '</svg>',
    ].join('');
    const removal = computeDisplayRemovals(root, sofaSvg, { blocks: [block], lifts: [], columns: [column], sofas: [sofa] }, { arcIds: [], leafIds: [] });
    const clipped = Object.fromEntries(removal.clipped.map((entry: { id: string; reason: string; d: string }) => [entry.id, entry]));
    const removed = Object.fromEntries(removal.removed.map((entry: { id: string; reason: string }) => [entry.id, entry.reason]));
    expect(clipped['col-line'].reason).toBe('column-clip');
    expect(removed['sofa-line']).toBe('sofa-patch');
    expect(clipped['sofa-part'].reason).toBe('sofa-patch-clip');
    expect(clipped['sofa-part'].d).toBe('M536.000,500.000L600.000,500.000');
    expect(removal.removed.map((entry: { id: string }) => entry.id)).not.toContain('sofa-outside');
    expect(clipped).not.toHaveProperty('sofa-outside');
  });

  it('keeps linework within 12 units of the building outline at the 6.5-unit margin and removes the rest within 16 units', () => {
    const wallSvg = [
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-200 -200 800 800">',
      path_('east-wall', 'A-WALL', 'M110,0 L110,100'),
      path_('east-glazing', 'A-GLAZING-6700', 'M110,0 L110,100'),
      path_('east-skin', '02-XA-B03-GROUND FLOOR SKIN$0$A-WALL', 'M110,0 L110,100'),
      path_('east-cladding', 'A-CLADDING-STONE', 'M110,0 L110,100'),
      path_('east-hug', 'A-WALL', 'M104,0 L104,100'),
      path_('west-wall', 'A-WALL', 'M-10,0 L-10,100'),
      '</svg>',
    ].join('');
    const farOutline = [[[-400, -400], [400, -400], [400, 400], [-400, 400]]];
    const nearOutline = [[[-50, -50], [105, -50], [105, 150], [-50, 150]]];
    const run = (outline: number[][][]) => {
      const removal = computeDisplayRemovals(root, wallSvg, { blocks: [block], lifts: [], columns: [], sofas: [], outline }, { arcIds: [], leafIds: [] });
      return Object.fromEntries(removal.removed.map((entry: { id: string; reason: string }) => [entry.id, entry.reason]));
    };
    const far = run(farOutline);
    expect(far['east-wall']).toBe('block-edge');
    expect(far['east-glazing']).toBe('block-edge');
    expect(far['east-skin']).toBe('block-edge');
    expect(far['east-cladding']).toBe('block-edge');
    const near = run(nearOutline);
    expect(near).not.toHaveProperty('east-wall');
    expect(near).not.toHaveProperty('east-skin');
    expect(near).not.toHaveProperty('east-cladding');
    expect(near['east-hug']).toBe('block-edge');
    expect(near['west-wall']).toBe('block-edge');
  });

  it('removes drawing inside the building outline beyond the envelope band, keeps the outer wall and the band', () => {
    const interiorSvg = [
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-200 -200 800 800">',
      path_('envelope', 'A-WALL', 'M-50,-40 L-50,140'),
      path_('inside-band', 'A-WALL', 'M-40,0 L-40,100'),
      path_('partition', 'A-WALL', 'M60,20 L60,80'),
      path_('tick', 'A-WALL', 'M0,0 L5,5'),
      path_('outside', 'A-WALL', 'M200,0 L200,100'),
      '</svg>',
    ].join('');
    const square = [[[-50, -50], [150, -50], [150, 150], [-50, 150]]];
    const removal = computeDisplayRemovals(root, interiorSvg, { blocks: [], lifts: [], columns: [], sofas: [], outline: square }, { arcIds: [], leafIds: [] });
    const reasons = Object.fromEntries(removal.removed.map((entry: { id: string; reason: string }) => [entry.id, entry.reason]));
    expect(reasons.partition).toBe('interior');
    expect(reasons.tick).toBe('interior');
    expect(reasons).not.toHaveProperty('envelope');
    expect(reasons).not.toHaveProperty('inside-band');
    expect(reasons).not.toHaveProperty('outside');
  });

  // Every element removed or clipped in the committed display review (git HEAD) must stay removed or clipped; the new rule only adds removals.
  for (const floor of ['GF', '01', '02']) {
    it(`keeps every HEAD removal on ${floor} (removed set is a superset of HEAD's removed and clipped ids)`, () => {
      const repoPath = `data/buildings/B03/${floor}.display-removed.review.json`;
      let head: { removed: { id: string }[]; clipped: { id: string }[] };
      try {
        head = JSON.parse(execFileSync('git', ['show', `HEAD:${repoPath}`], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
      } catch {
        return; // no committed review file (not a git checkout): nothing to compare against
      }
      const current = JSON.parse(readFileSync(path.join(root, repoPath), 'utf8')) as typeof head & { restored?: { id: string; reason: string }[] };
      const ids = (list: { id: string }[]) => new Set(list.map(entry => entry.id));
      // The only allowed loss: void frame lines restored by the named exemption (listed under restored in the review file).
      const exempt = new Set((current.restored ?? []).filter(entry => entry.reason === VOID_EXEMPTION_REASON).map(entry => entry.id));
      const currentRemoved = ids(current.removed);
      const currentAll = new Set([...currentRemoved, ...ids(current.clipped)]);
      const lostRemoved = [...ids(head.removed)].filter(id => !currentRemoved.has(id) && !exempt.has(id));
      const lostAny = [...ids(head.removed), ...ids(head.clipped)].filter(id => !currentAll.has(id) && !exempt.has(id));
      expect(lostRemoved).toEqual([]);
      expect(lostAny).toEqual([]);
    });
  }

  it('restores only the void frame of floor 01 (restored ids are void source paths, named reason, 02 and GF restore nothing)', () => {
    const void01 = JSON.parse(readFileSync(path.join(root, 'data/buildings/B03/01.void.json'), 'utf8')) as { voids: { sourcePathIds: string[] }[] };
    const voidIds = new Set(void01.voids.flatMap(v => v.sourcePathIds));
    const review01 = JSON.parse(readFileSync(path.join(root, 'data/buildings/B03/01.display-removed.review.json'), 'utf8')) as { restored: { id: string; reason: string }[] };
    expect(review01.restored.length).toBeGreaterThan(0);
    for (const entry of review01.restored) {
      expect(entry.reason).toBe(VOID_EXEMPTION_REASON);
      expect(voidIds.has(entry.id)).toBe(true);
    }
    for (const floor of ['GF', '02']) {
      const review = JSON.parse(readFileSync(path.join(root, `data/buildings/B03/${floor}.display-removed.review.json`), 'utf8')) as { restored?: unknown[] };
      expect(review.restored ?? []).toEqual([]);
    }
  });
});
