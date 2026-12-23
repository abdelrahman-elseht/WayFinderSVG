// Covers apps/web/components/room-popup/popupModel.ts (placement, Follow approach growth, smoothing).
import { describe, expect, it } from 'vitest';
import type { FloorData, Room } from '@wayfinding/map-engine';
import { roomBlock } from '../../apps/web/components/mapBlocks';
import gf from '../../data/buildings/B03/GF.json'; import first from '../../data/buildings/B03/01.json'; import second from '../../data/buildings/B03/02.json';
import { POPUP, approachGrowth, cardRect, damperSettled, fitZoom, floorBadge, growDown, placeCard, placeFree, popupLook, smoothDamp, smoothstep, type Bounds, type Extents, type Rect } from '../../apps/web/components/room-popup/popupModel';

const bounds: Bounds = { left: 0, top: 0, right: 1500, bottom: 950 };
const card = { w: 600, h: 400 };
const block = (x: number, y: number, w = 100, h = 80): Extents => ({ minX: x - w / 2, maxX: x + w / 2, minY: y, maxY: y + h });

describe('placeCard', () => {
  it('goes above the block top, tail tip on the top centre', () => {
    const place = placeCard(block(750, 600), card, bounds);
    expect(place.side).toBe('above'); expect(place.fits).toBe(true);
    expect(place.ax).toBe(750); expect(place.ay).toBe(600);
    expect(place.oy).toBe(-(POPUP.tail + card.h)); // card bottom sits one tail length above the block
    expect(place.ox).toBe(-card.w / 2);            // centred on the block
  });
  it('flips below when there is no room above, and never overlaps the block', () => {
    const ext = block(750, 200);
    const place = placeCard(ext, card, bounds);
    expect(place.side).toBe('below');
    expect(place.ay).toBe(ext.maxY); expect(place.oy).toBe(POPUP.tail);
  });
  it('goes beside the block when neither above nor below fits, reading side first', () => {
    const ext = block(750, 450, 200, 160);
    expect(placeCard(ext, { w: 600, h: 700 }, bounds).side).toBe('right');
    expect(placeCard(ext, { w: 600, h: 700 }, bounds, { rtl: true }).side).toBe('left');
    const right = placeCard(ext, { w: 600, h: 700 }, bounds);
    expect(right.ax).toBe(ext.maxX); expect(right.ox).toBe(POPUP.tail);
    const left = placeCard(ext, { w: 600, h: 700 }, bounds, { rtl: true });
    expect(left.ax).toBe(ext.minX); expect(left.ox).toBe(-(POPUP.tail + 600));
  });
  it('keeps the card inside the bounds near the left edge while the tail stays on the block and inside the card', () => {
    const place = placeCard(block(60, 600), card, bounds);
    expect(place.side).toBe('above');
    const cardLeft = place.ax + place.ox;
    expect(cardLeft).toBeGreaterThanOrEqual(bounds.left + POPUP.margin - 1e-6);
    expect(place.ax - cardLeft).toBeGreaterThanOrEqual(POPUP.tailInset - 1e-6); // tail tip at least tailInset from the card's left edge
  });
  it('keeps the card inside the bounds near the right edge', () => {
    const place = placeCard(block(1480, 600), card, bounds);
    const cardRight = place.ax + place.ox + card.w;
    expect(cardRight).toBeLessThanOrEqual(bounds.right - POPUP.margin + 1e-6);
    expect(place.ax - (place.ax + place.ox)).toBeLessThanOrEqual(card.w - POPUP.tailInset + 1e-6);
  });
  it('keeps the previous side while it still fits, so the card does not flip at a boundary', () => {
    const ext = block(750, 430); // 430 - 10 - 400 = 20 >= margin: above fits
    expect(placeCard(ext, card, bounds).side).toBe('above');
    const tight = block(750, 405); // above now overflows by 7 px; below fits
    expect(placeCard(tight, card, bounds).side).toBe('below');
    expect(placeCard(tight, card, bounds, { previous: 'below' }).side).toBe('below');
    expect(placeCard(ext, card, bounds, { previous: 'below' }).side).toBe('below');
    const near = block(750, 420); // card top 9 px from the bound: 3 px over the margin, still inside the bound
    expect(placeCard(near, card, bounds).side).toBe('below');
    expect(placeCard(near, card, bounds, { previous: 'above' }).side).toBe('above');
    expect(placeCard(block(750, 380), card, bounds, { previous: 'above' }).side).toBe('below'); // 43 px over the margin: flips
  });
  it.each([false, true])('never leaves the bounds for a block beyond any edge, and drops the tail (rtl: %s)', rtl => {
    const beyond = { right: block(2300, 400), left: block(-500, 400), bottom: block(700, 1400), top: block(700, -600) };
    for (const [edge, ext] of Object.entries(beyond)) for (const previous of [null, 'above', 'below', 'left', 'right'] as const) {
      const place = placeCard(ext, card, bounds, { rtl, previous });
      const rect = cardRect(place, card); const at = `${edge}, previous ${previous}`;
      expect(rect.left, at).toBeGreaterThanOrEqual(bounds.left); expect(rect.right, at).toBeLessThanOrEqual(bounds.right);
      expect(rect.top, at).toBeGreaterThanOrEqual(bounds.top); expect(rect.bottom, at).toBeLessThanOrEqual(bounds.bottom);
      expect(place.fits, at).toBe(false);
    }
  });
  it('uses the side with least overflow and reports it does not fit when nothing does', () => {
    const place = placeCard(block(750, 450, 1400, 800), { w: 1400, h: 900 }, bounds);
    expect(place.fits).toBe(false);
  });
  it('widens the tail gap and the tail inset with the card zoom (4K, text size)', () => {
    const one = placeCard(block(750, 600), card, bounds);
    const two = placeCard(block(750, 600), card, bounds, { unit: 1.75 });
    expect(one.oy).toBe(-(POPUP.tail + card.h)); expect(two.oy).toBeCloseTo(-(POPUP.tail * 1.75 + card.h), 6);
    const edge = placeCard(block(60, 600), card, bounds, { unit: 1.75 });
    expect(edge.ax - (edge.ax + edge.ox)).toBeGreaterThanOrEqual(POPUP.tailInset * 1.75 - 1e-6);
  });
  it('shrinks the footprint with the scale (Follow growth)', () => {
    const small = placeCard(block(750, 600), card, bounds, { scale: .5 });
    expect(small.side).toBe('above');
    // On-screen card bottom is one scaled tail length above the block top: shell scale multiplies the offsets.
    expect(small.ay + (small.oy + card.h) * .5).toBeCloseTo(600 - POPUP.tail * .5, 6);
  });
});

describe('approachGrowth and popupLook', () => {
  it('is 0 far away, 1 close, monotonic and smooth (no step bigger than the slope allows)', () => {
    expect(approachGrowth(5000, 8000)).toBe(0);
    expect(approachGrowth(0, 8000)).toBe(1);
    let previous = -1; let biggest = 0;
    for (let remaining = 1000; remaining >= 0; remaining -= 1) {
      const value = approachGrowth(remaining, 8000);
      expect(value).toBeGreaterThanOrEqual(previous); biggest = Math.max(biggest, value - Math.max(previous, 0)); previous = value;
    }
    expect(biggest).toBeLessThan(.01); // per plan unit of travel: no jump
  });
  it('is fully grown at growNear and untouched beyond growFar', () => {
    expect(approachGrowth(POPUP.growNear, 8000)).toBe(1);
    expect(approachGrowth(POPUP.growFar, 8000)).toBe(0);
  });
  it('starts a short route as a label, not as a half-grown card', () => {
    expect(approachGrowth(300, 300)).toBe(0);
    expect(approachGrowth(0, 300)).toBe(1);
  });
  it('grows from the label scale to 1 while content fades in later than the label fades out', () => {
    const start = popupLook(0, false); const end = popupLook(1, false);
    expect(start).toEqual({ scale: POPUP.minScale, plateOpacity: 0, contentOpacity: 0, labelOpacity: 1, labelScale: 1, rise: POPUP.rise });
    expect(end).toEqual({ scale: 1, plateOpacity: 1, contentOpacity: 1, labelOpacity: 0, labelScale: POPUP.labelGrow, rise: 0 });
    expect(POPUP.minScale).toBe(.36);
    let last = popupLook(0, false);
    for (let g = .01; g <= 1.0001; g += .01) {
      const look = popupLook(Math.min(1, g), false);
      expect(look.scale).toBeGreaterThanOrEqual(last.scale); expect(look.plateOpacity).toBeGreaterThanOrEqual(last.plateOpacity); expect(look.contentOpacity).toBeGreaterThanOrEqual(last.contentOpacity); expect(look.labelOpacity).toBeLessThanOrEqual(last.labelOpacity);
      expect(look.scale - last.scale).toBeLessThan(.03); expect(look.plateOpacity - last.plateOpacity).toBeLessThan(.09); expect(look.contentOpacity - last.contentOpacity).toBeLessThan(.06);
      expect(look.labelScale).toBeGreaterThanOrEqual(last.labelScale); expect(look.rise).toBeLessThanOrEqual(last.rise);
      last = look;
    }
    expect(popupLook(.3, false).contentOpacity).toBe(0); // content is still hidden while the label hands over to the plate
    expect(popupLook(.4, false).plateOpacity).toBe(1); expect(popupLook(.6, false).contentOpacity).toBeGreaterThan(0);
    // The mockup order: the card is full size (growth 1/1.133) before the content is fully in.
    expect(popupLook(1 / POPUP.morphEnd, false).scale).toBeCloseTo(1, 9); expect(popupLook(1 / POPUP.morphEnd, false).contentOpacity).toBeLessThan(1);
  });
  it('reduced motion: never scales, only cross-fades label and card around the approach point', () => {
    for (let g = 0; g <= 1.0001; g += .05) expect(popupLook(Math.min(1, g), true).scale).toBe(1);
    expect(popupLook(.2, true)).toEqual({ scale: 1, plateOpacity: 0, contentOpacity: 0, labelOpacity: 1, labelScale: 1, rise: 0 });
    expect(popupLook(.8, true)).toEqual({ scale: 1, plateOpacity: 1, contentOpacity: 1, labelOpacity: 0, labelScale: 1, rise: 0 });
    const mid = popupLook(.5, true);
    expect(mid.plateOpacity + mid.labelOpacity).toBeCloseTo(1, 10);
  });
});

describe('floorBadge', () => {
  it('is G on the ground floor, the level above it and B below', () => { expect(floorBadge(0)).toBe('G'); expect(floorBadge(2)).toBe('2'); expect(floorBadge(-1)).toBe('B'); });
});

describe('smoothDamp', () => {
  it('converges to a moving target without overshoot and without lag beyond a few frames', () => {
    const state = { value: 0, velocity: 0 };
    for (let i = 0; i < 120; i++) smoothDamp(state, 100, POPUP.smoothTime, 1 / 60);
    expect(state.value).toBeLessThanOrEqual(100.0001); expect(damperSettled(state, 100)).toBe(true);
  });
  it('tracks a constant-speed target with a lag of about speed * smoothTime * 2', () => {
    const state = { value: 0, velocity: 0 }; let target = 0;
    for (let i = 0; i < 300; i++) { target += 5; smoothDamp(state, target, POPUP.smoothTime, 1 / 60); }
    expect(target - state.value).toBeGreaterThan(0); expect(target - state.value).toBeLessThan(5 * 60 * POPUP.smoothTime * 2.2);
  });
  it('is stable for a long frame', () => {
    const state = { value: 0, velocity: 0 };
    smoothDamp(state, 50, POPUP.smoothTime, .05);
    expect(state.value).toBeGreaterThan(0); expect(state.value).toBeLessThan(50);
  });
  it('smoothstep is clamped', () => { expect(smoothstep(0, 1, -1)).toBe(0); expect(smoothstep(0, 1, 2)).toBe(1); expect(smoothstep(0, 1, .5)).toBe(.5); });
});

describe('placeCard crowd cost (D042)', () => {
  const ext = block(750, 400);
  it('prefers the fitting side that covers fewer blocks over the reading order', () => {
    // Above is the first choice by order; a crowd on the above side moves the card below.
    const crowd = (rect: { top: number; bottom: number }) => rect.bottom <= ext.minY ? 3e6 : 0;
    expect(placeCard(ext, { w: 600, h: 300 }, bounds).side).toBe('above');
    expect(placeCard(ext, { w: 600, h: 300 }, bounds, { crowd }).side).toBe('below');
  });
  it('keeps the reading order on a tie and when no crowd function is given', () => {
    expect(placeCard(ext, { w: 600, h: 300 }, bounds, { crowd: () => 0 }).side).toBe('above');
  });
  it('keeps the previous side while it is within the tolerance of the best', () => {
    const crowd = (rect: { bottom: number }) => rect.bottom <= ext.minY ? 1e6 : 0;
    expect(placeCard(ext, { w: 600, h: 300 }, bounds, { crowd, previous: 'above', keepTolerance: 1e6 }).side).toBe('above');
    expect(placeCard(ext, { w: 600, h: 300 }, bounds, { crowd, previous: 'above', keepTolerance: 0 }).side).toBe('below');
  });
  it('cardRect is the rectangle the placement draws', () => {
    const place = placeCard(ext, { w: 600, h: 300 }, bounds);
    const rect = cardRect(place, { w: 600, h: 300 });
    expect(rect.bottom).toBe(ext.minY - POPUP.tail); expect(rect.right - rect.left).toBe(600);
  });
});

describe('fitZoom', () => {
  it('is 1 at 1080 px of height and follows the height up to a quarter of the width', () => {
    expect(fitZoom(1920, 1080)).toBe(1); expect(fitZoom(2560, 1440)).toBeCloseTo(1.333, 2); expect(fitZoom(3840, 2160)).toBe(2);
  });
  it('never takes more than 22% of the width and never goes below .8', () => {
    expect(320 * fitZoom(1200, 1080)).toBeLessThanOrEqual(264.1); expect(fitZoom(1000, 1080)).toBe(.8); expect(fitZoom(1920, 400)).toBe(.8);
  });
});

describe('placeFree (D042)', () => {
  const size = { w: 320, h: 400 };
  const area = (a: { left: number; top: number; right: number; bottom: number }, b: { left: number; top: number; right: number; bottom: number }) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
  const cost = (others: { left: number; top: number; right: number; bottom: number }[]) => (rect: { left: number; top: number; right: number; bottom: number }) => others.reduce((sum, other) => sum + area(rect, other), 0);
  const bounds: Bounds = { left: 0, top: 0, right: 1600, bottom: 1000 };
  it('takes the nearest free spot: just above an unobstructed block', () => {
    const placed = placeFree(block(800, 600), size, bounds, { cost: cost([]) })!;
    expect(placed.side).toBe('above');
    const rect = cardRect(placed, size);
    expect(rect.bottom).toBeCloseTo(600 - POPUP.tail, 5);
  });
  const touches = (placed: ReturnType<typeof placeFree> & object, ext: Extents) => {
    const rect = cardRect(placed, size);
    expect(placed).not.toHaveProperty('leader');
    const gap = placed.side === 'above' ? ext.minY - rect.bottom : placed.side === 'below' ? rect.top - ext.maxY : placed.side === 'right' ? rect.left - ext.maxX : ext.minX - rect.right;
    expect(gap).toBeCloseTo(POPUP.tail, 5);
    // the tail tip lies on the block edge and inside the card's span, away from its corners
    if (placed.side === 'above' || placed.side === 'below') { expect(placed.ax).toBeGreaterThanOrEqual(Math.max(ext.minX, rect.left + POPUP.tailInset) - 1e-6); expect(placed.ax).toBeLessThanOrEqual(Math.min(ext.maxX, rect.right - POPUP.tailInset) + 1e-6); }
    else { expect(placed.ay).toBeGreaterThanOrEqual(Math.max(ext.minY, rect.top + POPUP.tailInset) - 1e-6); expect(placed.ay).toBeLessThanOrEqual(Math.min(ext.maxY, rect.bottom - POPUP.tailInset) + 1e-6); }
  };
  it('slides or switches side around a neighbour but always stays against the block edge', () => {
    const wall = { left: 0, top: 150, right: 1600, bottom: 560 }; // a full-width band above the block
    const ext = block(800, 600);
    const placed = placeFree(ext, size, bounds, { cost: cost([wall]) })!;
    touches(placed, ext);
    const rect = cardRect(placed, size);
    expect(placed.side).not.toBe('above');
    expect(rect.left).toBeGreaterThanOrEqual(POPUP.margin); expect(rect.bottom).toBeLessThanOrEqual(1000 - POPUP.margin);
  });
  it('never goes far: in a crowded field every card still touches its block, whatever it overlaps', () => {
    const crowd = [{ left: 0, top: 0, right: 1600, bottom: 1000 }]; // everything is covered, so only the distance rule can pick
    for (const [x, y, bw, bh] of [[800, 600, 40, 30], [200, 400, 30, 30], [1500, 900, 60, 40], [800, 520, 100, 80], [60, 500, 50, 50]] as const) {
      const ext = block(x, y, bw, bh);
      const placed = placeFree(ext, size, bounds, { cost: cost(crowd) });
      expect(placed).not.toBeNull(); touches(placed!, ext);
    }
  });
  it('slides a card back into the bounds near an edge and keeps the tail on the block', () => {
    const ext = block(1560, 300, 60, 50);
    const placed = placeFree(ext, size, bounds, { cost: cost([]) })!;
    touches(placed, ext);
    const rect = cardRect(placed, size);
    expect(rect.right).toBeLessThanOrEqual(1600 - POPUP.margin);
  });
  it('keeps the card inside the bounds near the left edge while the tail stays on the block and inside the card', () => {
    const place = placeCard(block(60, 600), card, bounds);
    expect(place.side).toBe('above');
    const cardLeft = place.ax + place.ox;
    expect(cardLeft).toBeGreaterThanOrEqual(bounds.left + POPUP.margin - 1e-6);
    expect(place.ax - cardLeft).toBeGreaterThanOrEqual(POPUP.tailInset - 1e-6); // tail tip at least tailInset from the card's left edge
  });
  it('keeps the card inside the bounds near the right edge', () => {
    const place = placeCard(block(1480, 600), card, bounds);
    const cardRight = place.ax + place.ox + card.w;
    expect(cardRight).toBeLessThanOrEqual(bounds.right - POPUP.margin + 1e-6);
    expect(place.ax - (place.ax + place.ox)).toBeLessThanOrEqual(card.w - POPUP.tailInset + 1e-6);
  });
  it('keeps the previous side while it still fits, so the card does not flip at a boundary', () => {
    const ext = block(750, 430); // 430 - 10 - 400 = 20 >= margin: above fits
    expect(placeCard(ext, card, bounds).side).toBe('above');
    const tight = block(750, 405); // above now overflows by 7 px; below fits
    expect(placeCard(tight, card, bounds).side).toBe('below');
    expect(placeCard(tight, card, bounds, { previous: 'below' }).side).toBe('below');
    expect(placeCard(ext, card, bounds, { previous: 'below' }).side).toBe('below');
    const near = block(750, 420); // card top 9 px from the bound: 3 px over the margin, still inside the bound
    expect(placeCard(near, card, bounds).side).toBe('below');
    expect(placeCard(near, card, bounds, { previous: 'above' }).side).toBe('above');
    expect(placeCard(block(750, 380), card, bounds, { previous: 'above' }).side).toBe('below'); // 43 px over the margin: flips
  });
  it('uses the side with least overflow and reports it does not fit when nothing does', () => {
    const place = placeCard(block(750, 450, 1400, 800), { w: 1400, h: 900 }, bounds);
    expect(place.fits).toBe(false);
  });
  it('widens the tail gap and the tail inset with the card zoom (4K, text size)', () => {
    const one = placeCard(block(750, 600), card, bounds);
    const two = placeCard(block(750, 600), card, bounds, { unit: 1.75 });
    expect(one.oy).toBe(-(POPUP.tail + card.h)); expect(two.oy).toBeCloseTo(-(POPUP.tail * 1.75 + card.h), 6);
    const edge = placeCard(block(60, 600), card, bounds, { unit: 1.75 });
    expect(edge.ax - (edge.ax + edge.ox)).toBeGreaterThanOrEqual(POPUP.tailInset * 1.75 - 1e-6);
  });
  it('shrinks the footprint with the scale (Follow growth)', () => {
    const small = placeCard(block(750, 600), card, bounds, { scale: .5 });
    expect(small.side).toBe('above');
    // On-screen card bottom is one scaled tail length above the block top: shell scale multiplies the offsets.
    expect(small.ay + (small.oy + card.h) * .5).toBeCloseTo(600 - POPUP.tail * .5, 6);
  });
});

describe('approachGrowth and popupLook', () => {
  it('is 0 far away, 1 close, monotonic and smooth (no step bigger than the slope allows)', () => {
    expect(approachGrowth(5000, 8000)).toBe(0);
    expect(approachGrowth(0, 8000)).toBe(1);
    let previous = -1; let biggest = 0;
    for (let remaining = 1000; remaining >= 0; remaining -= 1) {
      const value = approachGrowth(remaining, 8000);
      expect(value).toBeGreaterThanOrEqual(previous); biggest = Math.max(biggest, value - Math.max(previous, 0)); previous = value;
    }
    expect(biggest).toBeLessThan(.01); // per plan unit of travel: no jump
  });
  it('is fully grown at growNear and untouched beyond growFar', () => {
    expect(approachGrowth(POPUP.growNear, 8000)).toBe(1);
    expect(approachGrowth(POPUP.growFar, 8000)).toBe(0);
  });
  it('starts a short route as a label, not as a half-grown card', () => {
    expect(approachGrowth(300, 300)).toBe(0);
    expect(approachGrowth(0, 300)).toBe(1);
  });
  it('grows from the label scale to 1 while content fades in later than the label fades out', () => {
    const start = popupLook(0, false); const end = popupLook(1, false);
    expect(start).toEqual({ scale: POPUP.minScale, plateOpacity: 0, contentOpacity: 0, labelOpacity: 1, labelScale: 1, rise: POPUP.rise });
    expect(end).toEqual({ scale: 1, plateOpacity: 1, contentOpacity: 1, labelOpacity: 0, labelScale: POPUP.labelGrow, rise: 0 });
    expect(POPUP.minScale).toBe(.36);
    let last = popupLook(0, false);
    for (let g = .01; g <= 1.0001; g += .01) {
      const look = popupLook(Math.min(1, g), false);
      expect(look.scale).toBeGreaterThanOrEqual(last.scale); expect(look.plateOpacity).toBeGreaterThanOrEqual(last.plateOpacity); expect(look.contentOpacity).toBeGreaterThanOrEqual(last.contentOpacity); expect(look.labelOpacity).toBeLessThanOrEqual(last.labelOpacity);
      expect(look.scale - last.scale).toBeLessThan(.03); expect(look.plateOpacity - last.plateOpacity).toBeLessThan(.09); expect(look.contentOpacity - last.contentOpacity).toBeLessThan(.06);
      expect(look.labelScale).toBeGreaterThanOrEqual(last.labelScale); expect(look.rise).toBeLessThanOrEqual(last.rise);
      last = look;
    }
    expect(popupLook(.3, false).contentOpacity).toBe(0); // content is still hidden while the label hands over to the plate
    expect(popupLook(.4, false).plateOpacity).toBe(1); expect(popupLook(.6, false).contentOpacity).toBeGreaterThan(0);
    // The mockup order: the card is full size (growth 1/1.133) before the content is fully in.
    expect(popupLook(1 / POPUP.morphEnd, false).scale).toBeCloseTo(1, 9); expect(popupLook(1 / POPUP.morphEnd, false).contentOpacity).toBeLessThan(1);
  });
  it('reduced motion: never scales, only cross-fades label and card around the approach point', () => {
    for (let g = 0; g <= 1.0001; g += .05) expect(popupLook(Math.min(1, g), true).scale).toBe(1);
    expect(popupLook(.2, true)).toEqual({ scale: 1, plateOpacity: 0, contentOpacity: 0, labelOpacity: 1, labelScale: 1, rise: 0 });
    expect(popupLook(.8, true)).toEqual({ scale: 1, plateOpacity: 1, contentOpacity: 1, labelOpacity: 0, labelScale: 1, rise: 0 });
    const mid = popupLook(.5, true);
    expect(mid.plateOpacity + mid.labelOpacity).toBeCloseTo(1, 10);
  });
});

describe('floorBadge', () => {
  it('is G on the ground floor, the level above it and B below', () => { expect(floorBadge(0)).toBe('G'); expect(floorBadge(2)).toBe('2'); expect(floorBadge(-1)).toBe('B'); });
});

describe('smoothDamp', () => {
  it('converges to a moving target without overshoot and without lag beyond a few frames', () => {
    const state = { value: 0, velocity: 0 };
    for (let i = 0; i < 120; i++) smoothDamp(state, 100, POPUP.smoothTime, 1 / 60);
    expect(state.value).toBeLessThanOrEqual(100.0001); expect(damperSettled(state, 100)).toBe(true);
  });
  it('tracks a constant-speed target with a lag of about speed * smoothTime * 2', () => {
    const state = { value: 0, velocity: 0 }; let target = 0;
    for (let i = 0; i < 300; i++) { target += 5; smoothDamp(state, target, POPUP.smoothTime, 1 / 60); }
    expect(target - state.value).toBeGreaterThan(0); expect(target - state.value).toBeLessThan(5 * 60 * POPUP.smoothTime * 2.2);
  });
  it('is stable for a long frame', () => {
    const state = { value: 0, velocity: 0 };
    smoothDamp(state, 50, POPUP.smoothTime, .05);
    expect(state.value).toBeGreaterThan(0); expect(state.value).toBeLessThan(50);
  });
  it('smoothstep is clamped', () => { expect(smoothstep(0, 1, -1)).toBe(0); expect(smoothstep(0, 1, 2)).toBe(1); expect(smoothstep(0, 1, .5)).toBe(.5); });
});

describe('placeCard crowd cost (D042)', () => {
  const ext = block(750, 400);
  it('prefers the fitting side that covers fewer blocks over the reading order', () => {
    // Above is the first choice by order; a crowd on the above side moves the card below.
    const crowd = (rect: { top: number; bottom: number }) => rect.bottom <= ext.minY ? 3e6 : 0;
    expect(placeCard(ext, { w: 600, h: 300 }, bounds).side).toBe('above');
    expect(placeCard(ext, { w: 600, h: 300 }, bounds, { crowd }).side).toBe('below');
  });
  it('keeps the reading order on a tie and when no crowd function is given', () => {
    expect(placeCard(ext, { w: 600, h: 300 }, bounds, { crowd: () => 0 }).side).toBe('above');
  });
  it('keeps the previous side while it is within the tolerance of the best', () => {
    const crowd = (rect: { bottom: number }) => rect.bottom <= ext.minY ? 1e6 : 0;
    expect(placeCard(ext, { w: 600, h: 300 }, bounds, { crowd, previous: 'above', keepTolerance: 1e6 }).side).toBe('above');
    expect(placeCard(ext, { w: 600, h: 300 }, bounds, { crowd, previous: 'above', keepTolerance: 0 }).side).toBe('below');
  });
  it('cardRect is the rectangle the placement draws', () => {
    const place = placeCard(ext, { w: 600, h: 300 }, bounds);
    const rect = cardRect(place, { w: 600, h: 300 });
    expect(rect.bottom).toBe(ext.minY - POPUP.tail); expect(rect.right - rect.left).toBe(600);
  });
});

describe('fitZoom', () => {
  it('is 1 at 1080 px of height and follows the height up to a quarter of the width', () => {
    expect(fitZoom(1920, 1080)).toBe(1); expect(fitZoom(2560, 1440)).toBeCloseTo(1.333, 2); expect(fitZoom(3840, 2160)).toBe(2);
  });
  it('never takes more than 22% of the width and never goes below .8', () => {
    expect(320 * fitZoom(1200, 1080)).toBeLessThanOrEqual(264.1); expect(fitZoom(1000, 1080)).toBe(.8); expect(fitZoom(1920, 400)).toBe(.8);
  });
});

describe('placeFree (D042)', () => {
  const size = { w: 320, h: 400 };
  const area = (a: { left: number; top: number; right: number; bottom: number }, b: { left: number; top: number; right: number; bottom: number }) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
  const cost = (others: { left: number; top: number; right: number; bottom: number }[]) => (rect: { left: number; top: number; right: number; bottom: number }) => others.reduce((sum, other) => sum + area(rect, other), 0);
  const bounds: Bounds = { left: 0, top: 0, right: 1600, bottom: 1000 };
  it('takes the nearest free spot: just above an unobstructed block', () => {
    const placed = placeFree(block(800, 600), size, bounds, { cost: cost([]) })!;
    expect(placed.side).toBe('above');
    const rect = cardRect(placed, size);
    expect(rect.bottom).toBeCloseTo(600 - POPUP.tail, 5);
  });
  it('moves beside or away from a neighbour that the nearest spot would cover, and joins it with a leader when away', () => {
    const wall = { left: 0, top: 150, right: 1600, bottom: 560 }; // a full-width band above the block
    const placed = placeFree(block(800, 600), size, bounds, { cost: cost([wall]) })!;
    const rect = cardRect(placed, size);
    expect(area(rect, wall)).toBe(0);
    expect(rect.left).toBeGreaterThanOrEqual(POPUP.margin); expect(rect.bottom).toBeLessThanOrEqual(1000 - POPUP.margin);
  });
  it('keeps the card inside the bounds, and returns null when nothing fits', () => {
    const placed = placeFree(block(800, 600), size, bounds, { cost: cost([]) })!;
    const rect = cardRect(placed, size);
    expect(rect.left).toBeGreaterThanOrEqual(bounds.left + POPUP.margin); expect(rect.right).toBeLessThanOrEqual(bounds.right - POPUP.margin);
    expect(placeFree(block(100, 100), size, { left: 0, top: 0, right: 300, bottom: 300 }, { cost: cost([]) })).toBeNull();
  });
  it('is stable: the same input gives the same card, and the previous candidate is kept within the tolerance', () => {
    const first = placeFree(block(800, 600), size, bounds, { cost: cost([]) })!;
    expect(placeFree(block(800, 600), size, bounds, { cost: cost([]) })).toEqual(first);
    const wall = { left: 700, top: 0, right: 900, bottom: 300 };
    const moved = placeFree(block(800, 600), size, bounds, { cost: cost([wall]), previousKey: first.key, keepTolerance: 1e9 })!;
    expect(moved.key).toBe(first.key);
  });
  it('mirrors the reading order in RTL when two spots cost the same', () => {
    const ltr = placeFree(block(800, 200, 100, 80), size, { left: 0, top: 0, right: 1600, bottom: 500 }, { cost: cost([]) })!;
    const rtl = placeFree(block(800, 200, 100, 80), size, { left: 0, top: 0, right: 1600, bottom: 500 }, { cost: cost([]), rtl: true })!;
    expect(ltr.side).toBe('right'); expect(rtl.side).toBe('left');
  });
});

describe('More opens the card where it is (growDown)', () => {
  const screen: Bounds = { left: 48, top: 0, right: 1920, bottom: 1000 };
  const size = { w: 320, h: 530 }; // the card with the identity row and the action row under the main button
  const places = [['middle', 960, 500], ['top', 960, 30], ['bottom', 960, 930], ['left', 90, 500], ['right', 1860, 500], ['top-left', 90, 40], ['bottom-right', 1860, 930]] as const;
  const decide = (ext: Extents, rtl: boolean, cost: (rect: Rect) => number = () => 0) => placeFree(ext, size, screen, { rtl, cost }) ?? placeCard(ext, size, screen, { rtl });
  /** Checks one opened card against its closed one; returns the placement's side. */
  function check(ext: Extents, rtl: boolean, open: number, cost?: (rect: Rect) => number) {
    const closed = decide(ext, rtl, cost);
    const before = cardRect(closed, size);
    const grown = growDown(closed, ext, { w: size.w, h: open }, size.h, screen);
    const after = cardRect(grown.placement, { w: size.w, h: open });
    expect(after.left).toBeCloseTo(before.left, 6);
    const limit = screen.bottom - POPUP.margin;
    if (before.top + open <= limit) expect(after.top).toBeCloseTo(before.top, 6); // not a pixel
    else expect(after.top).toBeCloseTo(Math.max(screen.top + POPUP.margin, limit - open), 6); // up only as much as needed
    expect(grown.placement.side).toBe(closed.side);
    // The tail is kept only while it still touches the card and the card leaves its block clear of it.
    const T = POPUP.tail; const covers = after.left < ext.maxX && after.right > ext.minX && after.top < ext.maxY && after.bottom > ext.minY;
    if (!grown.tail) expect(open).toBeGreaterThan(size.h);
    else if (open > size.h && closed.fits) {
      expect(covers).toBe(false);
      if (closed.side === 'above') expect(after.bottom).toBeLessThanOrEqual(closed.ay - T + .5);
      if (closed.side === 'below') expect(after.top).toBeGreaterThanOrEqual(closed.ay + T - .5);
      if (closed.side === 'left' || closed.side === 'right') { expect(closed.ay).toBeGreaterThanOrEqual(after.top); expect(closed.ay).toBeLessThanOrEqual(after.bottom); }
    }
    // Less: exactly the old rect.
    expect(cardRect(growDown(closed, ext, size, size.h, screen).placement, size)).toEqual(before);
    return closed.side;
  }
  it.each([false, true])('keeps the top-left on every side and near every screen edge (rtl %s)', rtl => {
    const sides = new Set<string>();
    for (const [, x, y] of places) for (const open of [size.h, size.h + 40, size.h + 260, 1400]) sides.add(check(block(x, y), rtl, open));
    // A crowd above and below pushes the card beside the block, on both sides.
    for (const band of [[{ left: 0, top: 0, right: 1920, bottom: 480 }], [{ left: 0, top: 600, right: 1920, bottom: 1000 }], [{ left: 0, top: 0, right: 900, bottom: 1000 }], [{ left: 1020, top: 0, right: 1920, bottom: 1000 }]]) {
      const cost = (rect: Rect) => band.reduce((sum, other) => sum + Math.max(0, Math.min(rect.right, other.right) - Math.max(rect.left, other.left)) * Math.max(0, Math.min(rect.bottom, other.bottom) - Math.max(rect.top, other.top)), 0);
      sides.add(check(block(960, 500), rtl, size.h + 260, cost));
    }
    expect([...sides].sort()).toEqual(['above', 'below', 'left', 'right']);
  });
  it.each([['GF', gf], ['01', first], ['02', second]] as const)('holds for every real block of floor %s', (_, data) => {
    const rooms = (data as unknown as FloorData).rooms;
    const blocks = rooms.map((room: Room) => roomBlock(room)).filter(block => !!block);
    expect(blocks.length).toBeGreaterThan(10);
    const points = blocks.flatMap(block => block!.polygon);
    const minX = Math.min(...points.map(p => p[0])); const maxX = Math.max(...points.map(p => p[0]));
    const minY = Math.min(...points.map(p => p[1])); const maxY = Math.max(...points.map(p => p[1]));
    const zoom = Math.min(1824 / (maxX - minX), 904 / (maxY - minY));
    const all = blocks.map(block => {
      const xs = block!.polygon.map(p => 48 + (p[0] - minX) * zoom); const ys = block!.polygon.map(p => 48 + (p[1] - minY) * zoom);
      return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
    });
    const rects = all.map(e => ({ left: e.minX, top: e.minY, right: e.maxX, bottom: e.maxY }));
    for (const rtl of [false, true]) all.forEach((ext, i) => {
      const cost = (rect: Rect) => rects.reduce((sum, other, j) => i === j ? sum : sum + Math.max(0, Math.min(rect.right, other.right) - Math.max(rect.left, other.left)) * Math.max(0, Math.min(rect.bottom, other.bottom) - Math.max(rect.top, other.top)), 0);
      check(ext, rtl, size.h + 180, cost);
    });
  });
});
