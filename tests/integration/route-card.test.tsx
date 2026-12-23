// @vitest-environment jsdom
// Covers apps/web/components/route-card/ (D164) inside WayfindingApp.tsx: what the card says, All steps, the notes of a partial route,
// no route, arrival with Done and Play again, captions off and Arabic.
import React from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { FloorData, NavigationGraph, RoomContent } from '@wayfinding/map-engine';
import { WayfindingApp } from '../../apps/web/components/WayfindingApp';
import { a11yStore } from '../../apps/web/components/a11y/a11y-store';
import { validateFloorBundle } from '@wayfinding/map-engine';
import gfGraph from '../../data/buildings/B03/GF.graph.json';
import { syntheticCorner } from '../fixtures/routing';
import floorJson from '../../data/buildings/B03/GF.json';
import contentJson from '../../content/B03/GF.json';
import { otherLanguage } from '../fixtures/main-screen';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock('next/dynamic', () => ({ default: () => () => <div /> }));

let tick: FrameRequestCallback = () => {};
let now = 0;
beforeEach(() => {
  now = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { tick = callback; return 1; });
  vi.stubGlobal('cancelAnimationFrame', () => {});
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); a11yStore.set({ reducedMotion: false, captions: true }); });

const playback = () => (window as unknown as { __playback: { phase(): string; duration(): number } }).__playback;
const run = (ms: number) => { now = ms; act(() => tick(now)); };
const card = () => screen.getByTestId('route-card');
const choose = (id: string) => fireEvent.change(screen.getByTestId('destination-select'), { target: { value: id } });
const current = () => card().querySelector('[data-testid=route-captions] .caption-current')!.textContent;
const audio = () => ({ speak: vi.fn(), stop: vi.fn(), setMuted: vi.fn(), isSupported: () => true });

/** The real Ground Floor, where a route has several steps. */
function ground(code: string) {
  const bundle = validateFloorBundle(structuredClone(floorJson), structuredClone(gfGraph), structuredClone(contentJson), { allowUnsafeGeometry: true });
  render(<WayfindingApp floorData={bundle.floorData} graph={bundle.graph} contents={bundle.contents as RoomContent[]} floorBundles={[bundle]} audioService={audio()} />);
  const room = bundle.floorData.rooms.find(item => item.code === code)!;
  choose(room.id);
  return room;
}

function corner(edit: (graph: NavigationGraph) => void = () => {}, rooms: (floor: FloorData) => void = () => {}) {
  const floor = structuredClone(floorJson) as unknown as FloorData;
  const graph = syntheticCorner();
  graph.edges[1].pathType = 'corridor';
  graph.navigableAreas = [[[-1, -1], [11, -1], [11, 11], [-1, 11]]];
  floor.kiosks[0].nodeId = 'a'; floor.kiosks[0].status = 'confirmed'; floor.rooms[0].doorNodeId = 'c';
  edit(graph); rooms(floor);
  render(<WayfindingApp floorData={floor} graph={graph} contents={contentJson as RoomContent[]} audioService={audio()} />);
  choose(floor.rooms[0].id);
  return floor;
}

it('shows the place, the step number, the current and the next step, and keeps All steps closed until asked', () => {
  const room = ground('G-05');
  const steps = [...screen.getByTestId('route-steps').querySelectorAll('li')].map(item => item.textContent);
  expect(card().querySelector('.route-meta')!.textContent).toContain(`To ${room.name.en}`);
  expect(screen.getByTestId('route-step-number').textContent).toBe(`Step 1 of ${steps.length}`);
  expect(current()).toBe(steps[0]);
  expect(card().querySelector('[data-testid=route-captions] .caption-next')!.textContent).toBe(`Then:${steps[1]}`);
  expect(screen.getByTestId('route-all').hidden).toBe(true);
  const opener = screen.getByRole('button', { name: 'All steps' });
  expect(opener.getAttribute('aria-expanded')).toBe('false');
  fireEvent.click(opener);
  expect(screen.getByTestId('route-all').hidden).toBe(false); expect(opener.getAttribute('aria-expanded')).toBe('true');
  expect(screen.getByTestId('route-steps').querySelector('[aria-current=step]')!.textContent).toBe(steps[0]);
  fireEvent.keyDown(screen.getByTestId('route-all'), { key: 'Escape' });
  expect(screen.getByTestId('route-all').hidden).toBe(true); expect(document.activeElement).toBe(opener);
});

it('on arrival says so, offers Done and Play again, and Play again starts the route over', () => {
  corner();
  run(playback().duration() + 100);
  expect(current()).toMatch(/^You have arrived/);
  expect(card().hasAttribute('data-arrived')).toBe(true);
  expect(screen.getByTestId('route-toggle').getAttribute('aria-label')).toBe('Done');
  expect(screen.queryByTestId('route-end')).toBeNull();
  fireEvent.click(screen.getByTestId('route-replay'));
  expect(playback().phase()).toBe('playing'); expect(screen.getByTestId('route-step-number').textContent).toContain('Step 1 of');
});

it('without captions keeps the place, the step number and the buttons, with no step sentences', () => {
  a11yStore.set({ captions: false });
  corner();
  expect(screen.queryByTestId('route-captions')).toBeNull();
  expect(screen.getByTestId('route-step-number')).toBeTruthy();
  for (const id of ['route-toggle', 'whole-map-toggle', 'route-end', 'route-all-steps', 'route-scrubber']) expect(within(card()).getByTestId(id)).toBeTruthy();
});

it('speaks Arabic and lays the card out right to left', () => {
  corner();
  fireEvent.click(otherLanguage());
  expect(card().getAttribute('dir')).toBe('rtl');
  expect(card().querySelector('.route-meta')!.textContent).toContain('إلى');
  expect(screen.getByTestId('route-step-number').textContent).toMatch(/^الخطوة 1 من \d+$/);
  expect(screen.getByTestId('route-end').textContent).toBe('إنهاء');
});

it('says there is no route, with End and no playback', () => {
  corner(graph => { graph.edges.splice(1); });
  expect(card().classList.contains('failed')).toBe(true);
  expect(card().textContent).toContain('Route unavailable');
  expect(screen.queryByTestId('route-scrubber')).toBeNull(); expect(screen.queryByTestId('route-toggle')).toBeNull();
  fireEvent.click(screen.getByTestId('route-end'));
  expect(screen.queryByTestId('route-card')).toBeNull();
});

it('keeps the bilingual partial-route note on the card without opening anything, and never says arrived', () => {
  corner(() => {}, floor => { floor.rooms[0].navigationPartial = true; floor.rooms[0].navigationNote = { en: 'Mapped approach only', ar: 'المدخل الموضح فقط' }; });
  const note = screen.getByTestId('partial-route-note');
  expect(note.closest('.route-all')).toBeNull();
  expect(note.textContent!.length).toBeGreaterThan(20);
  const english = note.textContent;
  run(playback().duration() + 100);
  expect(card().querySelector('[data-testid=route-captions]')!.textContent).not.toMatch(/You have arrived/);
  fireEvent.click(otherLanguage());
  expect(screen.getByTestId('partial-route-note').textContent).not.toBe(english);
});

/** "Go there" on the room card that is open, if any. */
const goThere = () => screen.queryByTestId('room-details')?.querySelector<HTMLButtonElement>('.rp-go') ?? null;
const slider = () => screen.getByTestId('route-scrubber-slider');

it('takes "Go there" off the destination card at arrival, and brings it back on Play again, a drag back and Done', async () => {
  corner();
  await screen.findByTestId('room-details');
  run(playback().duration() * .3);
  expect(goThere()).not.toBeNull();
  goThere()!.focus();
  run(playback().duration() + 100);
  expect(card().hasAttribute('data-arrived')).toBe(true);
  expect(goThere()).toBeNull();
  // The keyboard was on the button: it goes to the card's next action, not to the page.
  expect((document.activeElement as HTMLElement).classList.contains('rp-act')).toBe(true);
  fireEvent.click(screen.getByTestId('route-replay'));
  expect(goThere()).not.toBeNull();
  run(now + playback().duration() + 100);
  expect(goThere()).toBeNull();
  fireEvent.keyDown(slider(), { key: 'Home' }); // dragged back
  expect(goThere()).not.toBeNull();
  fireEvent.keyDown(slider(), { key: 'End' });
  expect(goThere()).toBeNull();
  fireEvent.click(screen.getByTestId('route-toggle')); // Done
  expect(screen.queryByTestId('route-card')).toBeNull();
  const open = screen.queryByTestId('room-details');
  if (open) expect(goThere()).not.toBeNull();
});

it('keeps "Go there" on another place\'s card, and leaves it off at the end of a partial route and with reduced motion', async () => {
  const floor = corner(() => {}, data => { data.rooms[0].navigationPartial = true; data.rooms[0].navigationNote = { en: 'Mapped approach only', ar: 'المدخل الموضح فقط' }; });
  run(playback().duration() + 100);
  await screen.findByTestId('room-details');
  expect(goThere()).toBeNull();
  expect(screen.getByTestId('partial-route-note')).toBeTruthy();
  fireEvent.click(screen.getByTestId('search-open'));
  const other = [...document.querySelectorAll<HTMLElement>('#directory [data-room-id]')].find(item => item.dataset.roomId !== floor.rooms[0].id)!;
  fireEvent.click(other);
  await screen.findByText(floor.rooms.find(item => item.id === other.dataset.roomId)!.code, { selector: '.rp-meta bdi' });
  expect(goThere()).not.toBeNull();
  cleanup();
  a11yStore.set({ reducedMotion: true });
  corner();
  await screen.findByTestId('room-details');
  expect(card().hasAttribute('data-arrived')).toBe(true);
  expect(goThere()).toBeNull();
});

it('draws a long sentence smaller, on the shown step and on its unseen sizer alike, and leaves short ones large', () => {
  const long = (selector: string) => [...card().querySelectorAll(selector)].map(item => [item.textContent, item.hasAttribute('data-long')] as const);
  corner(() => {}, floor => { floor.rooms[0].navigationPartial = true; }); // its last sentence carries the "not"
  const sizers = long('.route-sizer .caption-current');
  expect(sizers.length).toBeGreaterThan(0);
  for (const [text, marked] of sizers) expect(marked).toBe(text!.length > 44);
  expect(sizers.some(([text, marked]) => marked && text!.includes('not shown'))).toBe(true);
  expect(sizers.some(([, marked]) => !marked)).toBe(true);
  for (const [text, marked] of long('[data-testid=route-captions] .caption-current')) expect(marked).toBe(text!.length > 44);
});


it('keeps the opened All steps under the header: the list scrolls in what is free, and takes the step\'s place where that is too little', () => {
  // jsdom lays nothing out: the header ends at 100 px, the list is 400 px when not capped, and the card starts where `cardTop` says.
  let cardTop = 58;
  const listHeight = (list: HTMLElement) => list.hidden ? 0 : Math.min(400, parseFloat(list.style.maxHeight || '400'));
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
    return this.classList.contains('route-all') ? listHeight(this) : this.tagName === 'OL' ? 90 * this.children.length : 0;
  });
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    // Without the step group the card is 150 px shorter.
    const top = this.classList.contains('route-card') ? cardTop + (this.hasAttribute('data-list-only') ? 150 : 0) : 0;
    const bottom = this.classList.contains('app-header') ? 100 : 1000;
    return { top, bottom, left: 0, right: 1000, width: 1000, height: bottom - top, x: 0, y: top, toJSON() {} } as DOMRect;
  });
  corner();
  const list = screen.getByTestId('route-all'); const opener = screen.getByTestId('route-all-steps');
  const room = () => document.querySelector<HTMLElement>('.map-workspace')!.style.getPropertyValue('--route-room');
  const closed = room();
  // 50 px over the header: three rows still fit, the step stays.
  fireEvent.click(opener);
  expect(list.style.maxHeight).toBe('350px');
  expect(card().hasAttribute('data-list-only')).toBe(false);
  expect(room()).toBe(closed);
  fireEvent.click(opener);
  expect(list.style.maxHeight).toBe('');
  // 200 px over: fewer than three rows would be left, so the step gives way and the list gets its height back.
  cardTop = -92;
  fireEvent.click(opener);
  expect(card().hasAttribute('data-list-only')).toBe(true);
  expect(list.style.maxHeight).toBe('350px');
  expect(opener.getAttribute('aria-expanded')).toBe('true');
  expect(room()).toBe(closed);
  fireEvent.keyDown(list, { key: 'Escape' });
  expect(card().hasAttribute('data-list-only')).toBe(false);
  expect(document.activeElement).toBe(opener);
  vi.restoreAllMocks();
});
