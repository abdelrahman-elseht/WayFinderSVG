// @vitest-environment jsdom
// Ownership: the phone's search (D171, components/phone/PhoneSearch.tsx): category buttons first, a category's places and Back, typing, the floor
// choice and the accessible-routes box, on the published floors.
import React from 'react';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FloorBundle, RoomContent } from '@wayfinding/map-engine';
import { WayfindingApp } from '../../apps/web/components/WayfindingApp';
import { VenueProvider } from '../../apps/web/components/venue/VenueProvider';
import { a11yStore } from '../../apps/web/components/a11y/a11y-store';
import { publishedFloorBundles } from '../../apps/web/lib/published-floors';
import { emptyVenue, publicVenue, type VenueCategory, type VenueResponse } from '../../apps/web/lib/venue';

vi.mock('../../apps/web/components/phone/usePhoneLayout', () => ({ usePhoneLayout: () => true }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }) }));
vi.mock('next/dynamic', async () => {
  const { PhoneSheet } = await import('../../apps/web/components/phone/PhoneSheet');
  return { default: (load: () => unknown) => String(load).includes('PhoneSheet') ? PhoneSheet : () => <div data-testid="floor-map" /> };
});
vi.setConfig({ testTimeout: 30_000 });
let bundles: FloorBundle[]; beforeAll(async () => { bundles = await publishedFloorBundles(); });
beforeEach(() => {
  a11yStore._resetForTests();
  vi.stubGlobal('requestAnimationFrame', () => 1); vi.stubGlobal('cancelAnimationFrame', () => {}); vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
});
afterEach(() => { cleanup(); a11yStore._resetForTests(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const GF = 'B03-GF-G-43', F1 = 'B03-01-F-11', LOOSE = 'B03-GF-G-30';
const own: VenueCategory[] = [{ id: 'c-labs', name: { en: 'Workshops', ar: 'ورش' }, places: [GF], groups: [{ id: 'g-bio', name: { en: 'Bionics', ar: 'حيوية' }, places: [F1] }] }];
const mount = async (categories?: VenueCategory[]) => {
  const response: VenueResponse = { revision: 'r', build: 'dev', floors: { GF: '', '01': '', '02': '' }, kioskSettings: '', venue: { ...publicVenue(emptyVenue(), []), ...(categories ? { categories } : {}) } };
  vi.stubGlobal('fetch', vi.fn(async () => Response.json(response)));
  render(<VenueProvider initial={response}><WayfindingApp floorData={bundles[0].floorData} graph={bundles[0].graph} contents={bundles[0].contents as RoomContent[]} floorBundles={bundles}
    floorOptions={bundles.map(bundle => bundle.floorData.floor)} audioService={{ speak: vi.fn(), stop: vi.fn(), setMuted: vi.fn(), isSupported: () => true }} /></VenueProvider>);
  await press(screen.getByTestId('phone-where'));
};
const press = async (element: Element) => { await act(async () => { fireEvent.click(element); }); };
const search = () => screen.getByTestId('phone-search');
const button = (name: string) => within(search()).getByRole('button', { name });
const input = () => search().querySelector<HTMLInputElement>('input[type=search]')!;
const type = async (value: string) => { await act(async () => { fireEvent.change(input(), { target: { value } }); }); };
// Rows that are on screen: not inside a hidden part.
const rows = () => [...search().querySelectorAll<HTMLElement>('[data-room-id]')].filter(row => !row.closest('[hidden]')).map(row => row.dataset.roomId!);
const floorsOf = (ids: string[]) => [...new Set(ids.map(id => id.split('-')[1]))];
const chooseFloor = async (id: string) => { await press(screen.getByTestId('panel-floor')); await press(search().querySelector(`[role=option][data-floor="${id}"]`)!); };

describe('phone search', () => {
  it('opens on the category buttons and All places, with no list and no keyboard', async () => {
    await mount();
    for (const name of ['Labs', 'Offices', 'Toilets', 'All places']) expect(button(name)).toBeTruthy();
    expect(rows()).toEqual([]); expect(document.activeElement).not.toBe(input()); expect(search().contains(document.activeElement)).toBe(true);
    await act(async () => { fireEvent.keyDown(document.activeElement!, { key: 'Escape' }); });
    expect(screen.queryByTestId('phone-search')).toBeNull();
  });
  it('shows a category across floors, this floor first, and Back returns to the pressed button', async () => {
    await mount(); await press(button('Labs'));
    expect(within(search()).getByRole('heading', { level: 3 }).textContent).toBe('Labs'); expect(document.activeElement?.textContent).toBe('Labs');
    expect(floorsOf(rows())).toEqual(['GF', '01', '02'].filter(floor => floorsOf(rows()).includes(floor))); expect(floorsOf(rows()).length).toBeGreaterThan(1);
    expect(search().querySelector(`[data-room-id="${GF}"] small`)!.textContent).toBe('G-43 · Ground Floor');
    await press(screen.getByTestId('phone-category-back'));
    expect(rows()).toEqual([]); expect(document.activeElement).toBe(button('Labs'));
  });
  it('offers a category\'s sub-categories, All first, and keeps the choice while typing', async () => {
    await mount(own); await press(button('Workshops'));
    expect(within(search()).getByRole('group', { name: 'Workshops' }).textContent).toBe('AllBionics'); expect(rows()).toEqual([GF, F1]);
    await press(button('Bionics')); expect(rows()).toEqual([F1]);
    await type('G-30'); expect(rows()).toEqual([LOOSE]);
    await type(''); expect(rows()).toEqual([F1]); expect(button('Bionics').getAttribute('aria-pressed')).toBe('true');
  });
  it('lists every floor under All places, places without a category too', async () => {
    await mount(own); await press(button('All places'));
    expect(floorsOf(rows())).toEqual(['GF', '01', '02']); expect(rows()).toContain(LOOSE);
    await press(screen.getByTestId('phone-category-back')); expect(document.activeElement).toBe(button('All places'));
  });
  it('searches everything while typing, category names too, and clearing returns to the buttons', async () => {
    await mount(); await type('F-11'); expect(rows()).toContain(F1); expect(within(search()).queryByRole('button', { name: 'Labs' })).toBeNull();
    await type('labs'); expect(rows()).toContain(GF); expect(rows()).toContain(F1);
    await type('zzzz'); expect(search().textContent).toContain('No rooms found');
    await type(''); expect(rows()).toEqual([]); expect(button('Labs')).toBeTruthy();
  });
  it('filters lists and results by the floor choice without moving the map', async () => {
    await mount(); const shown = () => screen.getByTestId('phone-search').ownerDocument.querySelector('.wayfinding-app')!.querySelector('select')?.value;
    const before = shown();
    await press(button('Labs')); await chooseFloor('01'); expect(floorsOf(rows())).toEqual(['01']); expect(shown()).toBe(before);
    await type('labs'); expect(floorsOf(rows())).toEqual(['01']);
    await type(''); await chooseFloor('all'); expect(floorsOf(rows()).length).toBeGreaterThan(1);
  });
  it('leaves out a category the chosen floor does not have', async () => {
    await mount(own); await chooseFloor('02');
    expect(within(search()).queryByRole('button', { name: 'Workshops' })).toBeNull(); expect(button('All places')).toBeTruthy();
  });
  it('keeps the accessible-routes box through the lists and a new search', async () => {
    await mount(); const box = () => within(search()).getByRole('checkbox') as HTMLInputElement;
    await press(box()); await press(button('Labs')); expect(box().checked).toBe(true);
    await press(screen.getByTestId('phone-search-close')); await press(screen.getByTestId('phone-where')); expect(box().checked).toBe(true);
  });
  it('closes and opens the place that was chosen', async () => {
    await mount(); await press(button('Labs')); await press(search().querySelector(`[data-room-id="${F1}"]`)!);
    expect(screen.queryByTestId('phone-search')).toBeNull(); expect(screen.getByTestId('room-details').textContent).toContain('F-11');
  });
});
