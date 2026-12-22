// @vitest-environment jsdom
// D061 through the real WayfindingApp (GF + 01 data, map stubbed): lists offer destinations only while the map keeps every block tappable, the
// floor is chosen in one place per UI (the side panel's Browse tab, the Low reach Rooms section) and stays in sync with the map's switch, and
// room names are written by the one formatter.
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FloorBundle, RoomContent } from '@wayfinding/map-engine';
import { validateFloorBundle } from '@wayfinding/map-engine';
import { WayfindingApp } from '../../apps/web/components/WayfindingApp';
import { a11yStore } from '../../apps/web/components/a11y/a11y-store';
import { multiFloorNavigation } from '../../apps/web/lib/multi-floor-navigation';
import { isListedDestination } from '../../apps/web/lib/listing-visibility';
import gf from '../../data/buildings/B03/GF.json'; import gfGraph from '../../data/buildings/B03/GF.graph.json'; import gfContent from '../../content/B03/GF.json';
import first from '../../data/buildings/B03/01.json'; import firstGraph from '../../data/buildings/B03/01.graph.json'; import firstContent from '../../content/B03/01.json';

type MapProps = { floor: { id: string }; onSelect: (id: string) => void };
const browser = vi.hoisted(() => ({ map: {} as MapProps }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock('next/dynamic', () => ({ default: () => (props: MapProps) => { browser.map = props; return <div data-testid="floor-map" />; } }));
vi.mock('@react-three/drei', () => ({ Html: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
beforeEach(() => {
  a11yStore._resetForTests();
  vi.stubGlobal('requestAnimationFrame', () => 1); vi.stubGlobal('cancelAnimationFrame', () => {}); vi.stubGlobal('matchMedia', () => ({ matches: false }));
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
});
afterEach(() => { cleanup(); a11yStore._resetForTests(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const GF_ROOMS = (gf as unknown as { rooms: { id: string; code: string; name: { en: string }; public: boolean }[] }).rooms.filter(room => room.public);
const F1_ROOMS = (first as unknown as { rooms: { id: string; code: string; name: { en: string }; public: boolean }[] }).rooms.filter(room => room.public);
const HIDDEN = [...GF_ROOMS, ...F1_ROOMS].filter(room => !isListedDestination(room));

function mount() {
  const bundles: FloorBundle[] = [
    validateFloorBundle(structuredClone(gf), structuredClone(gfGraph), structuredClone(gfContent), { allowUnsafeGeometry: true }),
    validateFloorBundle(structuredClone(first), structuredClone(firstGraph), structuredClone(firstContent), { allowUnsafeGeometry: true }),
  ];
  const ground = bundles[0];
  return render(<WayfindingApp floorData={ground.floorData} graph={ground.graph} contents={ground.contents as RoomContent[]} floorBundles={bundles}
    routeGraph={multiFloorNavigation(bundles)} floorOptions={bundles.map(bundle => bundle.floorData.floor)}
    audioService={{ speak: vi.fn(), stop: vi.fn(), setMuted: vi.fn(), isSupported: () => true }} />);
}
const listedIds = () => [...screen.getByTestId('room-directory').querySelectorAll('[data-room-id]')].map(node => node.getAttribute('data-room-id')!);
const optionValues = (testId: string) => [...(screen.getByTestId(testId) as HTMLSelectElement).options].map(option => option.value);
const browse = () => fireEvent.click(screen.getByRole('button', { name: 'Browse' }));
const navigate = () => fireEvent.click(screen.getByRole('button', { name: 'Navigate' }));
const floorValue = () => (screen.getByTestId('floor-select') as HTMLSelectElement).value;

describe('hidden rooms are not offered in lists', () => {
  it('has the expected hidden rooms on the two floors', () => { expect(HIDDEN).toHaveLength(24 + 23); });

  it('Browse lists 30 rooms on GF and 31 on 01, none of them hidden, and the count and categories follow the list', async () => {
    mount(); browse();
    const ground = listedIds(); expect(ground).toHaveLength(30);
    for (const room of HIDDEN) expect(ground).not.toContain(room.id);
    expect(screen.getByText('30 spaces')).toBeTruthy();
    const categories = [...(document.getElementById('category-filter') as HTMLSelectElement).options].map(option => option.value);
    expect(categories).toContain('circulation'); // Main Entrance
    fireEvent.click(screen.getByTestId('browse-floor-01')); await waitFor(() => expect(floorValue()).toBe('01'));
    const level = listedIds(); expect(level).toHaveLength(31); for (const room of HIDDEN) expect(level).not.toContain(room.id);
  });

  it('search never returns a hidden room, and matches in any letter case', () => {
    mount(); browse();
    const search = document.getElementById('room-search') as HTMLInputElement;
    fireEvent.change(search, { target: { value: 'storage' } }); expect(listedIds()).toEqual([]);
    for (const query of ['lobby', 'stairs', 'corridor', 'IT ROOM']) { fireEvent.change(search, { target: { value: query } }); for (const id of listedIds()) expect(HIDDEN.map(room => room.id)).not.toContain(id); }
    for (const query of ['vip salon', 'VIP SALON', 'Vip Salon', 'vip']) { fireEvent.change(search, { target: { value: query } }); expect(listedIds()).toContain('B03-GF-G-07'); }
  });

  it('the Navigate start and destination selects offer only listed rooms of both floors (plus the default option)', () => {
    mount(); navigate();
    const hidden = HIDDEN.map(room => room.id);
    for (const testId of ['start-select', 'destination-select']) {
      const values = optionValues(testId); expect(values).toHaveLength(1 + 30 + 31);
      for (const id of hidden) expect(values).not.toContain(id);
    }
    expect(optionValues('start-select')).toContain('B03-GF-G-01'); // Main Entrance stays
  });

  it('a hidden block still opens its card on a tap, and a hidden start chosen there stays shown in the select', async () => {
    mount();
    act(() => browser.map.onSelect('B03-GF-G-08')); // Stairs 3
    const details = await screen.findByTestId('room-details');
    expect(within(details).getByRole('heading', { name: 'Stairs 3' })).toBeTruthy();
    fireEvent.click(within(details).getByRole('button', { name: 'Start from there' }));
    const start = screen.getByTestId('start-select') as HTMLSelectElement;
    expect(start.value).toBe('B03-GF-G-08');
    expect(start.selectedOptions[0].textContent).toContain('Stairs 3');
    expect(optionValues('start-select')).toHaveLength(1 + 30 + 31 + 1);
    expect(optionValues('destination-select')).not.toContain('B03-GF-G-08');
    // Choosing another start drops it from the select again.
    fireEvent.change(start, { target: { value: 'B03-GF-G-05' } });
    expect(optionValues('start-select')).not.toContain('B03-GF-G-08');
  });

  it('a hidden destination chosen by a block tap and Go there stays shown in the destination select', async () => {
    mount();
    act(() => browser.map.onSelect('B03-GF-G-14')); // Lobby
    const details = await screen.findByTestId('room-details');
    fireEvent.click(within(details).getByRole('button', { name: 'Go there' }));
    const destination = await screen.findByTestId('destination-select') as HTMLSelectElement;
    expect(destination.value).toBe('B03-GF-G-14'); expect(destination.selectedOptions[0].textContent).toContain('Lobby');
  });

  it('a route to a listed room on the other floor still opens the transition dialog', async () => {
    mount(); navigate();
    fireEvent.change(screen.getByTestId('destination-select'), { target: { value: 'B03-01-F-31' } });
    expect(await screen.findByRole('dialog')).toBeTruthy();
    expect(screen.getByTestId('transition-choice-escalator')).toBeTruthy();
  });

  it('the keyboard search does not offer hidden rooms, and lists listed ones', () => {
    mount();
    fireEvent.click(screen.getByRole('link', { name: 'Search destination' }));
    const input = screen.getByLabelText('Find destination');
    for (const query of ['stairs', 'storage', 'lobby', 'corridor']) { fireEvent.change(input, { target: { value: query } }); expect(document.getElementById('kb-count')!.textContent).toBe('No matches'); }
    fireEvent.change(input, { target: { value: 'vip' } });
    expect(within(screen.getByRole('list', { name: 'Matches' })).getAllByRole('button').map(button => button.textContent)).toContain('VIP Salon, G-07');
  });
});

describe('room names are written by the formatter', () => {
  it('the directory, the card, the live status and the selects show VIP, AV, Physical Disability, Stairs N', async () => {
    mount(); browse();
    const row = (id: string) => screen.getByTestId('room-directory').querySelector(`[data-room-id="${id}"]`)!.textContent!;
    expect(row('B03-GF-G-07')).toContain('VIP Salon'); expect(row('B03-GF-G-44')).toContain('AV Control Room');
    expect(row('B03-GF-G-49')).toContain('HVAC Cabinet'); expect(row('B03-GF-G-45')).toContain('Physical Disability');
    fireEvent.click(screen.getByTestId('room-directory').querySelector('[data-room-id="B03-GF-G-07"]')!);
    expect(within(await screen.findByTestId('room-details')).getByRole('heading', { name: 'VIP Salon' })).toBeTruthy();
    expect(screen.getByTestId('live-status').textContent).toContain('VIP Salon, G-07');
    navigate();
    expect([...(screen.getByTestId('start-select') as HTMLSelectElement).options].some(option => option.textContent!.startsWith('AV Control Room'))).toBe(true);
  });

  it('Arabic names are untouched', () => {
    mount(); fireEvent.click(screen.getByTestId('language-toggle')); fireEvent.click(screen.getByRole('button', { name: 'استكشاف' }));
    const ar = (gf as unknown as { rooms: { id: string; name: { ar: string } }[] }).rooms.find(room => room.id === 'B03-GF-G-07')!.name.ar;
    expect(screen.getByTestId('room-directory').querySelector('[data-room-id="B03-GF-G-07"]')!.textContent).toContain(ar);
  });
});

describe('the floor is chosen in one place per UI', () => {
  it('the Browse tab has GF / 01 / 02-style buttons that follow, and drive, the map floor switch', async () => {
    mount(); browse();
    const group = screen.getByTestId('browse-floors'); expect(group.getAttribute('role')).toBe('group');
    const buttons = within(group).getAllByRole('button'); expect(buttons.map(button => button.textContent)).toEqual(['Ground FloorGF', 'First Floor01']);
    expect(screen.getByTestId('browse-floor-GF').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('browse-floor-01').getAttribute('aria-pressed')).toBe('false');
    // The panel buttons change the floor the map switch shows ...
    fireEvent.click(screen.getByTestId('browse-floor-01')); await waitFor(() => expect(floorValue()).toBe('01'));
    expect(screen.getByTestId('browse-floor-01').getAttribute('aria-pressed')).toBe('true'); expect(screen.getByTestId('browse-floor-GF').getAttribute('aria-pressed')).toBe('false');
    expect(browser.map.floor.id).toBe('01');
    // ... and the map switch changes the panel buttons.
    fireEvent.change(screen.getByTestId('floor-select'), { target: { value: 'GF' } });
    await waitFor(() => expect(screen.getByTestId('browse-floor-GF').getAttribute('aria-pressed')).toBe('true'));
    expect(browser.map.floor.id).toBe('GF');
    // The map's own switch is still there.
    expect(screen.getByTestId('floor-name')).toBeTruthy();
  });

  it('a floor change from the panel clears the destination like the map switch (D051 keeps an explicit start)', async () => {
    mount(); navigate();
    fireEvent.change(screen.getByTestId('start-select'), { target: { value: 'B03-GF-G-05' } });
    fireEvent.change(screen.getByTestId('destination-select'), { target: { value: 'B03-GF-G-24' } });
    browse(); fireEvent.click(screen.getByTestId('browse-floor-01')); await waitFor(() => expect(floorValue()).toBe('01'));
    navigate();
    expect((screen.getByTestId('destination-select') as HTMLSelectElement).value).toBe('');
    expect((screen.getByTestId('start-select') as HTMLSelectElement).value).toBe('B03-GF-G-05');
  });

  it('Low reach: the floor buttons are in the Rooms section, not in the Map section, and change the floor', async () => {
    mount(); fireEvent.click(screen.getByTestId('low-reach-toggle'));
    const rooms = screen.getByTestId('lr-pane-rooms');
    const floors = within(rooms).getByTestId('lr-floors'); expect(floors.contains(within(rooms).getByTestId('lr-floor-GF'))).toBe(true);
    expect(within(rooms).getByTestId('lr-floor-GF').getAttribute('aria-pressed')).toBe('true');
    expect(within(rooms).getByTestId('lr-count').textContent).toBe('30 rooms');
    fireEvent.click(within(rooms).getByTestId('lr-floor-01')); await waitFor(() => expect(within(screen.getByTestId('lr-pane-rooms')).getByTestId('lr-floor-01').getAttribute('aria-pressed')).toBe('true'));
    expect(browser.map.floor.id).toBe('01'); expect(within(screen.getByTestId('lr-pane-rooms')).getByTestId('lr-count').textContent).toBe('31 rooms');
    const ids = [...screen.getByTestId('lr-room-list').querySelectorAll('[data-room-id]')].map(node => node.getAttribute('data-room-id')!);
    for (const room of HIDDEN) expect(ids).not.toContain(room.id);
    fireEvent.click(screen.getByTestId('lr-tab-map'));
    const map = screen.getByTestId('lr-pane-map');
    expect(within(map).queryByTestId('lr-floors')).toBeNull(); expect(map.querySelector('[data-testid^="lr-floor-"]')).toBeNull();
    expect(within(map).getByTestId('step-next')).toBeTruthy(); // the pad and the stepper stay
    expect(screen.getByTestId('lr-tab-map')).toBeTruthy();
  });
});
