// @vitest-environment jsdom
// D167: the lift or escalator question stands in the place's own card, on the main screen, on a phone and in the Low reach strip: "Go there" turns
// into the two ways (lift first). Back and Escape return to the card; a closed way is shown and cannot be chosen; a journey started without a card
// opens one to ask. The wheelchair card's no-question lift rule is in closures-visitor.test.tsx.
import React from 'react';
import { existsSync, statSync } from 'node:fs';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FloorBundle, RoomContent } from '@wayfinding/map-engine';
import { WayfindingApp } from '../../apps/web/components/WayfindingApp';
import { VenueProvider } from '../../apps/web/components/venue/VenueProvider';
import { a11yStore } from '../../apps/web/components/a11y/a11y-store';
import { publishedFloorBundles } from '../../apps/web/lib/published-floors';
import { emptyVenue, publicVenue, type PublicClosure, type VenueClosure, type VenueResponse } from '../../apps/web/lib/venue';
import { openPlaces } from '../fixtures/main-screen';

const layout = vi.hoisted(() => ({ phone: false }));
vi.mock('../../apps/web/components/phone/usePhoneLayout', () => ({ usePhoneLayout: () => layout.phone }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }) }));
vi.mock('next/dynamic', async () => {
  const { PhoneSheet } = await import('../../apps/web/components/phone/PhoneSheet');
  return { default: (load: () => unknown) => String(load).includes('PhoneSheet') ? PhoneSheet : () => <div data-testid="floor-map" /> };
});
vi.mock('@react-three/drei', () => ({ Html: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.setConfig({ testTimeout: 30_000 });
let bundles: FloorBundle[]; beforeAll(async () => { bundles = await publishedFloorBundles(); });
beforeEach(() => {
  a11yStore._resetForTests(); layout.phone = false;
  vi.stubGlobal('requestAnimationFrame', () => 1); vi.stubGlobal('cancelAnimationFrame', () => {}); vi.stubGlobal('matchMedia', () => ({ matches: false }));
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
});
afterEach(() => { cleanup(); a11yStore._resetForTests(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const F31 = 'B03-01-F-31', G30 = 'B03-GF-G-30';
const reason = { en: 'Maintenance', ar: 'صيانة' };
const lift = (n: 4 | 5): PublicClosure => ({ id: `lift-${n}`, kind: 'lift', transitionId: `B03-transition-lift-${n}`, reason });
const mount = (closures: PublicClosure[] = []) => {
  const response: VenueResponse = { revision: 'r', build: 'dev', floors: { GF: '', '01': '', '02': '' }, kioskSettings: '', venue: publicVenue(emptyVenue(), closures as VenueClosure[]) };
  vi.stubGlobal('fetch', vi.fn(async () => Response.json(response)));
  return render(<VenueProvider initial={response}><WayfindingApp floorData={bundles[0].floorData} graph={bundles[0].graph} contents={bundles[0].contents as RoomContent[]} floorBundles={bundles}
    floorOptions={bundles.map(bundle => bundle.floorData.floor)} audioService={{ speak: vi.fn(), stop: vi.fn(), setMuted: vi.fn(), isSupported: () => true }} /></VenueProvider>);
};
const plan = (id: string) => fireEvent.change(screen.getByTestId('destination-select'), { target: { value: id } });
/** Find the place on its own floor and open its card, as a visitor does. */
const openCard = (surface: 'card' | 'phone' | 'low reach') => {
  if (surface === 'card') openPlaces();
  if (surface === 'phone') fireEvent.click(screen.getByTestId('phone-where'));
  const search = surface === 'phone' ? screen.getByTestId('phone-search').querySelector('input')! : (surface === 'card' ? document.querySelector('#directory input[type=search]')! : screen.getByTestId('lr-search'));
  fireEvent.change(search, { target: { value: 'F-31' } });
  fireEvent.click(document.querySelector(`[data-room-id="${F31}"]`)!);
};
const details = () => screen.findByTestId('room-details');

describe.each(['card', 'phone', 'low reach'] as const)('the question on the %s', surface => {
  const open = async () => {
    layout.phone = surface === 'phone'; if (surface === 'low reach') a11yStore.set({ lowReach: true });
    mount(); openCard(surface);
    fireEvent.click(await within(await details()).findByRole('button', { name: 'Go there' }));
    return within(await details()).findByTestId('way-choice');
  };
  it('takes the place of "Go there": lift first, the question focused, no dialog', async () => {
    const choice = await open();
    expect(within(choice).getByRole('heading', { name: 'How would you like to go up?' })).toBe(document.activeElement);
    expect([...choice.querySelectorAll('[data-testid^="way-"]:not([data-testid="way-back"])')].map(node => node.getAttribute('data-testid'))).toEqual(['way-elevator', 'way-escalator']);
    expect(within(choice).getByRole('button', { name: 'Lift' })).toBeTruthy(); expect(within(choice).getByRole('button', { name: 'Escalator' })).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(within(screen.getByTestId('room-details')).queryByRole('button', { name: 'Go there' })).toBeNull();
  });
  it('Back keeps the place and returns to "Go there"; Escape does the same before it closes the card', async () => {
    await open();
    fireEvent.click(screen.getByTestId('way-back'));
    await waitFor(() => expect(screen.queryByTestId('way-choice')).toBeNull());
    const go = within(screen.getByTestId('room-details')).getByRole('button', { name: 'Go there' });
    expect(document.activeElement).toBe(go);
    fireEvent.click(go);
    fireEvent.keyDown(await screen.findByTestId('way-choice'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByTestId('way-choice')).toBeNull());
    expect(screen.getByTestId('room-details')).toBeTruthy();
  });
  it('choosing a way starts the route', async () => {
    await open();
    fireEvent.click(screen.getByTestId('way-escalator'));
    await waitFor(() => expect(screen.queryByTestId('way-choice')).toBeNull());
    await waitFor(() => expect(screen.queryByTestId(surface === 'phone' ? 'phone-step' : 'route-card')).not.toBeNull());
  });
});

it('closing the card while it asks withdraws the question', async () => {
  mount(); plan(F31); await screen.findByTestId('way-choice');
  fireEvent.click(within(screen.getByTestId('room-details')).getByRole('button', { name: 'Close' }));
  await waitFor(() => expect(screen.queryByTestId('way-choice')).toBeNull());
  expect((screen.getByTestId('destination-select') as HTMLSelectElement).value).toBe('');
});

it.each([false, true])('a journey started without a card opens the card to ask (Low reach: %s)', async lowReach => {
  mount(); if (lowReach) fireEvent.click(screen.getByTestId('low-reach-toggle'));
  plan(F31);
  const choice = await screen.findByTestId('way-choice');
  expect(screen.getByTestId('room-details').contains(choice)).toBe(true);
});

it('asks "down" for a floor below the start, and nothing for a place on the start floor', async () => {
  mount(); plan(G30);
  await waitFor(() => expect(screen.getByTestId('route-card')).toBeTruthy());
  expect(screen.queryByTestId('way-choice')).toBeNull();
});

it('keeps a closed lift on show, disabled, with the reason', async () => {
  mount([lift(4), lift(5)]); plan(F31);
  const closed = await screen.findByTestId('way-elevator') as HTMLButtonElement;
  expect(closed.disabled).toBe(true); expect(closed.textContent).toContain('Not available now because of maintenance');
  expect((screen.getByTestId('way-escalator') as HTMLButtonElement).disabled).toBe(false);
});

it('the two pictures exist and are small (kiosk CPU and disk)', () => {
  for (const name of ['escalator', 'elevator']) {
    const file = `apps/web/public/transition/${name}.webp`;
    expect(existsSync(file), file).toBe(true); expect(statSync(file).size, file).toBeLessThan(30 * 1024);
  }
});
