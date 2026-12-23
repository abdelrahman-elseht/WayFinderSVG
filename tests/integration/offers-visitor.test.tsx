// @vitest-environment jsdom
// Offers as a visitor meets them (feature 8), through the real WayfindingApp with the published maps (map stubbed): the tab, one touch to the route, another floor, a closure,
// Low reach, the mark in lists and on the card, no trace without a live offer, and the end of a day by the server's clock. Names are samples. The phone is in tests/e2e/offers.qa.spec.ts.
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import type { FloorBundle, RoomContent } from '@wayfinding/map-engine';
import { WayfindingApp } from '../../apps/web/components/WayfindingApp';
import { VenueProvider } from '../../apps/web/components/venue/VenueProvider';
import { a11yStore } from '../../apps/web/components/a11y/a11y-store';
import { publishedFloorBundles } from '../../apps/web/lib/published-floors';
import { emptyVenue, publicVenue, type VenueClosure, type VenueData, type VenueOffer, type VenueResponse } from '../../apps/web/lib/venue';

import { openPlaces, otherLanguage } from '../fixtures/main-screen';
const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('next/dynamic', () => ({ default: () => () => <div data-testid="floor-map" /> }));
vi.mock('@react-three/drei', () => ({ Html: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.setConfig({ testTimeout: 30_000 });
let bundles: FloorBundle[]; beforeAll(async () => { bundles = await publishedFloorBundles(); });
let answer: VenueResponse;
beforeEach(() => {
  a11yStore._resetForTests();
  vi.stubGlobal('requestAnimationFrame', () => 1); vi.stubGlobal('cancelAnimationFrame', () => {}); vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.stubGlobal('fetch', vi.fn(async () => Response.json(answer)));
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
});
afterEach(() => { cleanup(); vi.useRealTimers(); a11yStore._resetForTests(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const LAB = 'B03-GF-G-43', UP = 'B03-01-F-31', TOP = 'B03-02-S-11'; const PICTURE = `/api/media/${'d'.repeat(64)}.webp`;
const offer = (id: string, roomId: string, patch: Partial<VenueOffer> = {}): VenueOffer => ({ id, roomId, title: { en: `SAMPLE ${id}`, ar: `عينة ${id}` }, details: { en: '', ar: '' }, image: null, firstDay: '2026-12-10', lastDay: '2026-12-20', ...patch });
const allow = (...rooms: string[]) => ({ ...emptyVenue().roomTags, ...Object.fromEntries(rooms.map(id => [id, { offers: true }])) });
const NOON = Date.parse('2026-12-15T10:00:00Z');
function mount(data: Partial<VenueData>, { serverTime = NOON, closures = [] as VenueClosure[] } = {}) {
  answer = { revision: 'r', build: 'dev', floors: { GF: '', '01': '', '02': '' }, kioskSettings: '', venue: publicVenue({ ...emptyVenue(), ...data }, closures) };
  return render(<VenueProvider initial={answer} serverTime={serverTime}><WayfindingApp floorData={bundles[0].floorData} graph={bundles[0].graph} contents={bundles[0].contents as RoomContent[]} floorBundles={bundles}
    floorOptions={bundles.map(bundle => bundle.floorData.floor)} audioService={{ speak: vi.fn(), stop: vi.fn(), setMuted: vi.fn(), isSupported: () => true }} /></VenueProvider>);
}
const chosen = () => (screen.getByTestId('destination-select') as HTMLSelectElement).value;
const routeText = async () => { await waitFor(() => expect(screen.getByTestId('route-card').className).toContain('ok')); return screen.getByTestId('route-steps').textContent; };
const openTab = () => fireEvent.click(screen.getAllByTestId('quick-offers')[0]);

it('asks for no picture before the tab opens, and one touch gives the same route as "Go there"', async () => {
  mount({ offers: [offer('one', LAB, { image: PICTURE, details: { en: 'Until noon', ar: '' } })], roomTags: allow(LAB) });
  expect(document.querySelector(`img[src="${PICTURE}"]`)).toBeNull(); openTab();
  const card = screen.getByTestId('offer'); expect(card.querySelector('img')!.getAttribute('src')).toBe(PICTURE); expect(card.textContent).toContain('SAMPLE one'); expect(card.textContent).toContain('Until noon'); expect(card.textContent).toContain('G-43 · Ground Floor');
  fireEvent.click(card); expect(chosen()).toBe(LAB); const fromOffer = await routeText();
  fireEvent.click(screen.getByTestId('route-end')); expect(chosen()).toBe('');
  openPlaces(); fireEvent.click(document.querySelector(`[data-testid="room-directory"] [data-room-id="${LAB}"]`)!);
  fireEvent.click(within(await screen.findByTestId('room-details')).getByRole('button', { name: 'Go there' }));
  expect(await routeText()).toBe(fromOffer);
});

it('leaves no trace without a live offer: no tab, no mark, no Low reach section', () => {
  const states: Partial<VenueData>[] = [
    {}, { offers: [offer('off', LAB)] }, { offers: [offer('ended', LAB, { lastDay: '2026-12-14' }), offer('coming', LAB, { firstDay: '2026-12-16' })], roomTags: allow(LAB) },
    { offers: [offer('shut', LAB)], roomTags: allow(LAB), places: [{ roomId: LAB, floorId: 'GF', name: { en: 'SAMPLE', ar: '' }, category: 'public', logo: null, photo: null, description: { en: '', ar: '' }, status: 'coming-soon' }] },
  ];
  for (const state of states) {
    mount(state); expect(screen.queryByTestId('offers-title')).toBeNull(); expect(screen.queryAllByTestId('quick-offers')).toHaveLength(0); expect(document.querySelector('#directory [data-testid="offer-list"]')).toBeNull();
    openPlaces(); expect(screen.queryAllByTestId('offer-mark')).toHaveLength(0);
    fireEvent.click(screen.getByTestId('low-reach-toggle')); expect(screen.queryByTestId('quick-offers')).toBeNull(); cleanup(); a11yStore._resetForTests();
  }
});

it('has a button in the bottom row that opens the list at once, and one in the Low reach strip that opens the list there', async () => {
  mount({ offers: [offer('one', LAB)], roomTags: allow(LAB) }); const button = screen.getAllByTestId('quick-offers')[0]; expect(button.textContent).toBe('Offers');
  expect(screen.getByTestId('search-open').getAttribute('aria-expanded')).toBe('false'); fireEvent.click(button);
  expect(screen.getByTestId('search-open').getAttribute('aria-expanded')).toBe('true'); expect(document.activeElement).toBe(screen.getByTestId('offers-title'));
  fireEvent.click(screen.getByTestId('offer')); expect(chosen()).toBe(LAB); await routeText();
  fireEvent.click(screen.getByTestId('low-reach-toggle')); const strip = screen.getByTestId('low-reach-strip');
  fireEvent.click(screen.getByTestId('route-end')); fireEvent.click(within(strip).getByTestId('quick-offers'));
  expect(strip.getAttribute('data-view')).toBe('offers'); expect(within(strip).getByTestId('offer')).toBeTruthy();
  within(strip).getByTestId('lr-back').focus(); fireEvent.click(within(strip).getByTestId('lr-back')); expect(strip.getAttribute('data-view')).toBe('find'); expect(document.activeElement).toBe(within(strip).getByTestId('quick-offers'));
});

it('marks the shop in the list, the keyboard search and on its card, with the name the mall gave the tab', async () => {
  mount({ offers: [offer('one', LAB)], roomTags: allow(LAB), settings: { ...emptyVenue().settings, offersLabel: { en: 'Events', ar: 'الفعاليات' } } });
  openTab(); expect(screen.getByTestId('offers-title').textContent).toBe('Events');
  openPlaces(); const marks = screen.getAllByTestId('offer-mark'); expect(marks).toHaveLength(1);
  const row = marks[0].closest('button')!; expect(row.dataset.roomId).toBe(LAB); expect(marks[0].textContent).toBe('Events');
  fireEvent.change(document.querySelector('.kb-nav input')!, { target: { value: 'g-43' } }); expect(document.querySelector('.kb-match')!.textContent).toMatch(/, Events$/);
  fireEvent.click(row); expect(within(await screen.findByTestId('room-details')).getByTestId('offer-mark').textContent).toBe('Events');
  fireEvent.click(otherLanguage()); openTab(); expect(screen.getByTestId('offers-title').textContent).toBe('الفعاليات');
});

it('opens the lift choice first for another floor, and says so when a closure cuts the shop off', async () => {
  mount({ offers: [offer('up', UP)], roomTags: allow(UP) }); openTab(); fireEvent.click(screen.getByTestId('offer'));
  fireEvent.click(await screen.findByTestId('way-elevator')); await routeText(); expect(chosen()).toBe(UP); cleanup();
  const lifts = [4, 5].map((n): VenueClosure => ({ id: `lift-${n}`, kind: 'lift', transitionId: `B03-transition-lift-${n}`, reason: { en: 'Maintenance', ar: 'صيانة' }, expectedEnd: '2026-12-30', createdAt: '2026-12-15T00:00:00Z' }));
  mount({ offers: [offer('top', TOP)], roomTags: allow(TOP) }, { closures: lifts }); openTab(); fireEvent.click(screen.getByTestId('offer'));
  const dialog = await screen.findByTestId('closure-dialog'); expect(dialog.textContent).toContain('Not available now because of maintenance');
  expect(await within(dialog).findAllByTestId('closure-place')).toHaveLength(3);
});

it('works from the Low reach strip, also for the shop that is already the destination', async () => {
  mount({ offers: [offer('one', LAB)], roomTags: allow(LAB) }); fireEvent.click(screen.getByTestId('low-reach-toggle'));
  for (let i = 0; i < 2; i += 1) {
    fireEvent.click(screen.queryByTestId('quick-offers') ?? screen.getByTestId('route-end')); fireEvent.click(screen.queryByTestId('offer') ?? screen.getByTestId('quick-offers')); if (screen.queryByTestId('offer')) fireEvent.click(screen.getByTestId('offer'));
    await waitFor(() => expect(screen.getByTestId('low-reach-strip').getAttribute('data-view')).toBe('way')); expect(chosen()).toBe(LAB);
  }
});

it('ends at midnight in the venue by the server\'s clock, though the device clock is years off and nobody touches it', async () => {
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'], now: Date.parse('2020-01-01T00:00:00Z') });
  mount({ offers: [offer('one', LAB)], roomTags: allow(LAB) }, { serverTime: Date.parse('2026-12-20T21:59:00Z') }); openTab(); expect(screen.getByTestId('offer')).toBeTruthy();
  await act(async () => { vi.advanceTimersByTime(40_000); }); expect(screen.getByTestId('offer')).toBeTruthy();
  await act(async () => { vi.advanceTimersByTime(40_000); }); expect(screen.queryByTestId('offer')).toBeNull(); expect(screen.queryByTestId('offers-title')).toBeNull();
  expect(screen.getByTestId('destination-select')).toBeTruthy(); // the panel falls back to Navigate, never to an empty tab
});
