// @vitest-environment jsdom
// Ownership: the main screen (D-main 1A): the two-part language switch, opening and closing the place panel with focus, and a home for everything the
// old side panel and header held (components/search/, components/language/, WayfindingApp.tsx).
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { FloorData, RoomContent } from '@wayfinding/map-engine';
import { WayfindingApp } from '../../apps/web/components/WayfindingApp';
import { a11yStore } from '../../apps/web/components/a11y/a11y-store';
import { syntheticCorner } from '../fixtures/routing';
import floorJson from '../../data/buildings/B03/GF.json';
import contentJson from '../../content/B03/GF.json';

import { otherLanguage } from '../fixtures/main-screen';
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
const layout = vi.hoisted(() => ({ phone: false }));
vi.mock('../../apps/web/components/phone/usePhoneLayout', () => ({ usePhoneLayout: () => layout.phone }));
// The map and other lazy parts are stubs; the phone's sheet is the real one.
vi.mock('next/dynamic', async () => {
  const { PhoneSheet } = await import('../../apps/web/components/phone/PhoneSheet');
  return { default: (load: () => unknown) => String(load).includes('PhoneSheet') ? PhoneSheet : () => <div /> };
});
beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); a11yStore.set({ lowReach: false }); layout.phone = false; });

const mount = () => render(<WayfindingApp floorData={structuredClone(floorJson) as unknown as FloorData} graph={syntheticCorner()} contents={contentJson as RoomContent[]} audioService={{ speak: vi.fn(), stop: vi.fn(), setMuted: vi.fn(), isSupported: () => true }} />);
const app = () => document.querySelector<HTMLElement>('.wayfinding-app')!;
const field = () => screen.getByTestId('search-open');
const panel = () => document.getElementById('directory')!;
const isOpen = () => app().hasAttribute('data-directory-open');
const open = () => fireEvent.click(field());

describe('language switch', () => {
  it('shows both names in their own language, the shown one pressed, in a labelled group', () => {
    mount();
    const group = within(screen.getByRole('banner')).getByRole('group', { name: 'Language' });
    const [en, ar] = within(group).getAllByRole('button');
    expect([en.textContent, en.getAttribute('lang'), en.getAttribute('aria-pressed')]).toEqual(['English', 'en', 'true']);
    expect([ar.textContent, ar.getAttribute('lang'), ar.getAttribute('aria-pressed')]).toEqual(['العربية', 'ar', 'false']);
    fireEvent.click(ar);
    expect(app().dataset.language).toBe('ar'); expect(ar.getAttribute('aria-pressed')).toBe('true'); expect(screen.getByRole('group', { name: 'اللغة' })).toBeTruthy();
    fireEvent.click(ar); expect(app().dataset.language).toBe('ar'); // pressing the shown language changes nothing
    fireEvent.click(en); expect(app().dataset.language).toBe('en');
  });
  it('is the only one on the page in Low reach, in the strip', () => {
    a11yStore.set({ lowReach: true }); mount();
    expect(screen.getAllByTestId('language-switch')).toHaveLength(1);
    expect(screen.getByTestId('low-reach-strip').contains(screen.getByTestId('language-switch'))).toBe(true);
    expect(screen.queryByTestId('lr-language')).toBeNull();
  });
});

describe('search field and place panel', () => {
  it('opens from the field or All places with the keyboard in the search box, on the browse list', async () => {
    mount(); expect(isOpen()).toBe(false); expect(field().getAttribute('aria-expanded')).toBe('false');
    expect(field().textContent).toContain('Where would you like to go?');
    for (const opener of [field, () => screen.getByTestId('all-places')]) {
      await act(async () => { fireEvent.click(opener()); });
      expect(isOpen()).toBe(true); expect(document.activeElement).toBe(document.getElementById('room-search')); expect(within(panel()).getByTestId('room-directory')).toBeTruthy();
      await act(async () => { fireEvent.click(screen.getByTestId('search-close')); });
      expect(isOpen()).toBe(false); expect(document.activeElement).toBe(field());
    }
  });
  it('closes on Escape and on a tap on the map, and gives focus back to the field', async () => {
    mount();
    await act(async () => { open(); }); await act(async () => { fireEvent.keyDown(document.getElementById('room-search')!, { key: 'Escape' }); });
    expect(isOpen()).toBe(false); expect(document.activeElement).toBe(field());
    await act(async () => { open(); }); await act(async () => { fireEvent.pointerDown(screen.getByTestId('floor-map')); });
    expect(isOpen()).toBe(false); expect(document.activeElement).toBe(field());
  });
  it('closes when a place is chosen, and the card takes over', async () => {
    mount(); await act(async () => { open(); });
    await act(async () => { fireEvent.click(within(panel()).getByTestId('room-directory').querySelector('[data-room-id="B03-GF-G-28"]')!); });
    expect(isOpen()).toBe(false); expect(screen.getByTestId('room-details')).toBeTruthy();
  });
  it('shows no tinted icon tile in the results', () => {
    mount(); fireEvent.click(screen.getByTestId('panel-back')); expect(panel().querySelector('.room-symbol')).toBeNull();
  });
  it('opens from the skip link', async () => {
    mount(); await act(async () => { fireEvent.click(screen.getByText('Skip to room directory')); });
    expect(isOpen()).toBe(true);
  });
});

describe('everything keeps a home', () => {
  it('in the header: mute and language, and reset once there is something to reset', async () => {
    mount(); const header = within(screen.getByRole('banner'));
    expect(header.queryByTestId('reset-kiosk')).toBeNull();
    await act(async () => { open(); });
    await act(async () => { fireEvent.click(panel().querySelector('[data-room-id="B03-GF-G-28"]')!); });
    expect(header.getByTestId('reset-kiosk')).toBeTruthy(); expect(header.getByLabelText('Mute audio')).toBeTruthy(); expect(header.getByTestId('language-switch')).toBeTruthy();
  });
  it('in the panel: categories, floor browsing, route planning, building and directory notice', async () => {
    mount(); await act(async () => { open(); }); const inside = within(panel());
    expect(inside.getAllByRole('tab').length).toBeGreaterThan(0);
    expect(panel().querySelector('.directory-footer p')!.textContent).toContain('Building B03');
    expect(panel().querySelector('.directory-footer p')!.textContent!.length).toBeGreaterThan(30);
    fireEvent.click(inside.getByTestId('start-change'));
    for (const id of ['start-select', 'destination-select']) expect(inside.getByTestId(id)).toBeTruthy();
    expect(inside.getByRole('checkbox')).toBeTruthy();
  });
  it('on the map: accessibility with its word, Low reach, zoom, floor switch, skip links', () => {
    mount();
    expect(screen.getByTestId('a11y-button').textContent).toContain('Accessibility');
    expect(screen.getByTestId('low-reach-toggle')).toBeTruthy();
    for (const name of ['Zoom in', 'Zoom out', 'Reset map view']) expect(screen.getByRole('button', { name })).toBeTruthy();
    const floors = screen.getByTestId('floor-switch');
    expect(floors.querySelector('[aria-pressed="true"]')!.getAttribute('aria-label')).toBe('Ground Floor');
  });
});

describe('written directions when a route starts', () => {
  const screenOf = (wide: boolean) => vi.stubGlobal('matchMedia', (query: string) => ({ matches: wide && query.includes('min-width: 1024px'), addEventListener() {}, removeEventListener() {} }));
  /** Choose a place from the panel, then "Go there" on its card. */
  const goThere = async () => {
    await act(async () => { open(); });
    await act(async () => { fireEvent.click(panel().querySelector('[data-room-id="B03-GF-G-05"]')!); });
    await act(async () => { fireEvent.click(within(screen.getByTestId('room-details')).getByRole('button', { name: 'Go there' })); });
  };
  const layer = () => document.querySelector<HTMLElement>('.search-layer')!;
  it('opens the docked panel on Go there, and leaves it closed once the visitor closes it', async () => {
    screenOf(true); mount(); await goThere();
    expect(isOpen()).toBe(true); expect(layer().hasAttribute('data-docked')).toBe(true); expect(within(panel()).getByTestId('route-status')).toBeTruthy();
    expect(panel().contains(document.activeElement)).toBe(false); // the keyboard stays where it was
    await act(async () => { fireEvent.click(screen.getByTestId('search-close')); });
    await act(async () => { fireEvent.click(otherLanguage()); });
    expect(isOpen()).toBe(false);
  });
  it('stays closed where the panel would cover the map', async () => {
    screenOf(false); mount(); await goThere(); expect(isOpen()).toBe(false);
  });
  it('does not open on a phone, which has its own sheet', async () => {
    screenOf(true); layout.phone = true; mount();
    await act(async () => { fireEvent.click(screen.getByTestId('phone-where')); });
    await act(async () => { fireEvent.click(screen.getByTestId('phone-search').querySelector('[data-room-id="B03-GF-G-05"]')!); });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Go there' })); });
    expect(app().hasAttribute('data-phone')).toBe(true); expect(isOpen()).toBe(false); expect(panel()).toBeNull();
  });
  it('does not open in Low reach', async () => {
    screenOf(true); mount(); await goThere(); await act(async () => { fireEvent.click(screen.getByTestId('search-close')); });
    act(() => { a11yStore.set({ lowReach: true }); });
    expect(isOpen()).toBe(false);
  });
});
