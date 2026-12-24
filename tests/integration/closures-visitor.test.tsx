// @vitest-environment jsdom
// Closures as a visitor meets them, through the real WayfindingApp with the published maps (map stubbed): the message with places to go to instead (also by
// keyboard, in Low reach and aloud), the choice between lift and escalator, the note on the card, and a closure that lands on a route already on screen.
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import type { FloorBundle, RoomContent } from '@wayfinding/map-engine';
import { WayfindingApp } from '../../apps/web/components/WayfindingApp';
import { RoomPopupCard } from '../../apps/web/components/room-popup/RoomPopupCard';
import { VenueProvider } from '../../apps/web/components/venue/VenueProvider';
import { a11yStore } from '../../apps/web/components/a11y/a11y-store';
import { publishedFloorBundles } from '../../apps/web/lib/published-floors';
import { emptyVenue, publicVenue, type PublicClosure, type VenueClosure, type VenueResponse } from '../../apps/web/lib/venue';

type MapProps = { closureMarks?: { id: string }[] };
const browser = vi.hoisted(() => ({ map: {} as MapProps }));
const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('next/dynamic', () => ({ default: () => (props: MapProps) => { browser.map = props; return <div data-testid="floor-map" />; } }));
vi.mock('@react-three/drei', () => ({ Html: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.setConfig({ testTimeout: 30_000 });
let bundles: FloorBundle[]; beforeAll(async () => { bundles = await publishedFloorBundles(); });
let answered: PublicClosure[] = [];
beforeEach(() => {
  a11yStore._resetForTests(); answered = [];
  vi.stubGlobal('requestAnimationFrame', () => 1); vi.stubGlobal('cancelAnimationFrame', () => {}); vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.stubGlobal('fetch', vi.fn(async () => Response.json(response(answered))));
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
});
afterEach(() => { cleanup(); a11yStore._resetForTests(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const reason = { en: 'Maintenance', ar: 'صيانة' };
const lift = (n: 4 | 5): PublicClosure => ({ id: `lift-${n}`, kind: 'lift', transitionId: `B03-transition-lift-${n}`, reason });
const up: PublicClosure = { id: 'up', kind: 'escalator', transitionId: 'B03-transition-escalator-east', reason };
const response = (closures: PublicClosure[]): VenueResponse => ({ revision: JSON.stringify(closures), build: 'dev', floors: { GF: '', '01': '', '02': '' }, kioskSettings: '', venue: publicVenue(emptyVenue(), closures as VenueClosure[]) });
const speak = vi.fn();
const mount = (closures: PublicClosure[]) => { answered = closures; return render(<VenueProvider initial={response(closures)}><WayfindingApp floorData={bundles[0].floorData} graph={bundles[0].graph} contents={bundles[0].contents as RoomContent[]} floorBundles={bundles}
  floorOptions={bundles.map(bundle => bundle.floorData.floor)} audioService={{ speak, stop: vi.fn(), setMuted: vi.fn(), isSupported: () => true }} /></VenueProvider>); };
const goTo = (id: string) => fireEvent.change(screen.getByTestId('destination-select'), { target: { value: id } });
const chosen = () => (screen.getByTestId('destination-select') as HTMLSelectElement).value;
const S11 = 'B03-02-S-11', F31 = 'B03-01-F-31', G30 = 'B03-GF-G-30';

it('says why a place cannot be reached, aloud too, and leads to a similar one', async () => {
  mount([lift(4), lift(5)]); goTo(S11);
  const dialog = await screen.findByTestId('closure-dialog'); expect(dialog.textContent).toContain('Not available now because of maintenance');
  const offered = await within(dialog).findAllByTestId('closure-place'); expect(offered).toHaveLength(3); expect(offered.every(item => item.textContent!.includes('Ground Floor'))).toBe(true);
  await waitFor(() => expect(speak.mock.calls.some(([words]) => /^Not available now because of maintenance Similar places/.test(words))).toBe(true));
  // The place stays in the lists.
  expect([...(screen.getByTestId('destination-select') as HTMLSelectElement).options].find(item => item.value === S11)!.disabled).toBe(false);
  fireEvent.click(offered[0]); await waitFor(() => expect(screen.queryByTestId('closure-dialog')).toBeNull());
  expect(chosen()).not.toBe(S11); await waitFor(() => expect(screen.getByTestId('route-card').className).toContain('ok'));
});

it('a place with nothing like it gets the message alone, at once, and its card does not promise similar places', async () => {
  mount([lift(4), lift(5)]); goTo('B03-02-S-18');
  const dialog = await screen.findByTestId('closure-dialog'); expect(dialog.textContent).toContain('Not available now because of maintenance');
  expect(dialog.textContent).not.toMatch(/similar/i); expect(within(dialog).queryAllByTestId('closure-place')).toHaveLength(0);
  await waitFor(() => expect(speak.mock.calls.some(([words]) => words === 'Not available now because of maintenance')).toBe(true));
  cleanup();
  const room = bundles[2].floorData.rooms.find(item => item.id === 'B03-02-S-18')!;
  for (const hasSimilar of [false, true]) {
    render(<RoomPopupCard room={room} floor={bundles[2].floorData.floor} language="en" closureNote="Not available now" hasSimilar={hasSimilar} onDestination={() => {}} />);
    expect(screen.getByTestId('room-closure').textContent).toBe('Not available now'); expect(!!screen.queryByRole('button', { name: 'Similar places' })).toBe(hasSimilar); cleanup();
  }
});

it('is a dialog for the keyboard: focus goes in, Escape closes it', async () => {
  vi.stubGlobal('cancelAnimationFrame', clearTimeout); vi.stubGlobal('requestAnimationFrame', (run: () => void) => setTimeout(run, 0));
  mount([lift(4), lift(5)]); goTo(S11); const dialog = await screen.findByTestId('closure-dialog');
  await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
  fireEvent.keyDown(document.activeElement!, { key: 'Escape' }); await waitFor(() => expect(screen.queryByTestId('closure-dialog')).toBeNull());
});

it('works from the Low reach strip as well', async () => {
  mount([lift(4), lift(5)]); fireEvent.click(screen.getByTestId('low-reach-toggle')); goTo(S11);
  expect(await screen.findByTestId('closure-dialog')).toBeTruthy(); expect(document.querySelector('.wayfinding-app')!.hasAttribute('data-low-reach')).toBe(true);
});

it('with one lift closed the lift stays on offer and says which one to use; a closed escalator is shown but cannot be chosen', async () => {
  mount([lift(4), up]); goTo(F31);
  const elevator = await screen.findByTestId('way-elevator') as HTMLButtonElement; const escalator = screen.getByTestId('way-escalator') as HTMLButtonElement;
  expect(escalator.disabled).toBe(true); expect(escalator.textContent).toContain('Not available now because of maintenance'); expect(elevator.disabled).toBe(false);
  fireEvent.click(elevator); await waitFor(() => expect(screen.getByTestId('route-card').className).toContain('ok'));
  expect(screen.getByTestId('route-card').textContent).toMatch(/right (elevator|lift)/);
});

it('marks what is closed on the map, and tells the visitor whose route has just been cut', async () => {
  mount([]); goTo(G30); await waitFor(() => expect(screen.getByTestId('route-card').className).toContain('ok')); expect(browser.map.closureMarks ?? []).toHaveLength(0);
  answered = [{ id: 'hall', kind: 'corridor', floorId: 'GF', area: [[1978, 1428], [2022, 1428], [2022, 1472], [1978, 1472]], reason }];
  document.dispatchEvent(new Event('visibilitychange'));
  // Starting a route asks the server as well; two questions within 2 s are one.
  await waitFor(() => { document.dispatchEvent(new Event('visibilitychange')); expect(screen.queryByTestId('closure-dialog')).not.toBeNull(); }, { timeout: 8000, interval: 500 });
  expect(screen.getByTestId('closure-dialog').textContent).toContain('Part of your route has just closed because of maintenance.'); expect(browser.map.closureMarks?.map(mark => mark.id)).toEqual(['hall']);
  fireEvent.click(screen.getByTestId('closure-new-route')); await waitFor(() => expect(screen.queryByTestId('closure-dialog')).toBeNull());
  expect(chosen()).toBe(G30); expect(screen.getByText('Another way, because of maintenance')).toBeTruthy();
});

// The wheelchair card's lift rule (a11y/cards-model.ts).
const wheelchair = () => act(() => { a11yStore.toggleCard('wheelchair'); });
const onRoute = () => waitFor(() => expect(screen.getByTestId('route-card').className).toContain('ok'));

it('with the wheelchair card on, a route to another floor takes the lift without asking, and switching the card off does not ask in the middle of it', async () => {
  mount([]); wheelchair(); goTo(F31);
  // Low reach is on with the card, so the route stands in the strip.
  await waitFor(() => expect(screen.getByTestId('low-reach-strip')).toBeTruthy());
  // Closing Low reach also takes the card off (D175).
  act(() => { a11yStore.set({ lowReach: false }); }); expect(a11yStore.getCards().on).not.toContain('wheelchair'); await onRoute();
  expect(screen.queryByTestId('way-choice')).toBeNull();
  expect(screen.getByTestId('route-card').textContent).toMatch(/elevator|lift/i); expect(screen.getByTestId('route-card').textContent).not.toMatch(/escalator/i);
  wheelchair(); act(() => { a11yStore.toggleCard('wheelchair'); }); await onRoute(); expect(screen.queryByTestId('way-choice')).toBeNull();
});

it('Low reach alone still asks lift or escalator', async () => {
  mount([]); act(() => { a11yStore.set({ lowReach: true }); }); goTo(F31);
  expect(await screen.findByTestId('way-choice')).toBeTruthy();
});

it('with the wheelchair card on and the lifts closed, says the lift is closed and never offers the escalator instead', async () => {
  mount([lift(4), lift(5)]); act(() => { a11yStore.toggleCard('wheelchair', true); }); goTo(F31); // as on a phone: the lift rule without Low reach (D175)
  const dialog = await screen.findByTestId('closure-dialog'); expect(dialog.textContent).toContain('The lift is closed because of maintenance');
  expect(screen.queryByTestId('way-choice')).toBeNull();
  expect(screen.queryByTestId('route-card')?.className ?? '').not.toContain('ok');
});
