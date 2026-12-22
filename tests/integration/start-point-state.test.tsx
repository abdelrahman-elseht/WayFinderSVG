// @vitest-environment jsdom
// Start point behaviour with the real GF and 01 data, driven through the UI the way a visitor does it.
// Bug 1: changing the start must stop the playing route and wait for an explicit Go. Bug 2: an explicit start survives floor changes and Go there.
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FloorBundle, RoomContent } from '@wayfinding/map-engine';
import { validateFloorBundle } from '@wayfinding/map-engine';
import { WayfindingApp } from '../../apps/web/components/WayfindingApp';
import { multiFloorNavigation } from '../../apps/web/lib/multi-floor-navigation';
import gf from '../../data/buildings/B03/GF.json'; import gfGraph from '../../data/buildings/B03/GF.graph.json'; import gfContent from '../../content/B03/GF.json';
import first from '../../data/buildings/B03/01.json'; import firstGraph from '../../data/buildings/B03/01.graph.json'; import firstContent from '../../content/B03/01.json';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock('next/dynamic', () => ({ default: () => () => <div data-testid="floor-map" /> }));
vi.mock('@react-three/drei', () => ({ Html: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
beforeEach(() => {
  vi.stubGlobal('requestAnimationFrame', () => 1); vi.stubGlobal('cancelAnimationFrame', () => {}); vi.stubGlobal('matchMedia', () => ({ matches: false }));
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const GF = { lobbyless: 'B03-GF-G-28', exhibition: 'B03-GF-G-24', other: 'B03-GF-G-45' }; const L1 = { lobby: 'B03-01-F-31' }; // the 01 Library (the lobbies are not in the lists, D061); `lobby` is the key the tests below use for it
function mount() {
  const bundles: FloorBundle[] = [
    validateFloorBundle(structuredClone(gf), structuredClone(gfGraph), structuredClone(gfContent), { allowUnsafeGeometry: true }),
    validateFloorBundle(structuredClone(first), structuredClone(firstGraph), structuredClone(firstContent), { allowUnsafeGeometry: true }),
  ];
  const ground = bundles[0];
  render(<WayfindingApp floorData={ground.floorData} graph={ground.graph} contents={ground.contents as RoomContent[]} floorBundles={bundles}
    routeGraph={multiFloorNavigation(bundles)} floorOptions={bundles.map(bundle => bundle.floorData.floor)}
    audioService={{ speak: vi.fn(), stop: vi.fn(), setMuted: vi.fn(), isSupported: () => true }} />);
}
const phase = () => (window as unknown as { __playback: { phase: () => string } }).__playback.phase();
const value = (id: string) => (screen.getByTestId(id) as HTMLSelectElement).value;
const setStart = (id: string) => fireEvent.change(screen.getByTestId('start-select'), { target: { value: id } });
const setDestination = (id: string) => fireEvent.change(screen.getByTestId('destination-select'), { target: { value: id } });
const goFloor = async (id: string) => { fireEvent.change(screen.getByTestId('floor-select'), { target: { value: id } }); await waitFor(() => expect((screen.getByTestId('floor-select') as HTMLSelectElement).value).toBe(id)); await waitFor(() => expect(screen.getByTestId('floor-name').textContent).toContain(id === '01' ? 'First' : 'Ground')); };
const openCard = (roomId: string) => { fireEvent.click(screen.getByRole('button', { name: 'Browse' })); fireEvent.click(screen.getByTestId('room-directory').querySelector(`[data-room-id="${roomId}"]`)!); return screen.findByTestId('room-details'); };
const card = async (roomId: string, action: 'Start from there' | 'Go there') => { const details = await openCard(roomId); fireEvent.click(within(details).getByRole('button', { name: action })); };
const playingSameFloorRoute = async () => { setDestination(GF.exhibition); await waitFor(() => expect(screen.getByTestId('route-status').className).toContain('ok')); await waitFor(() => expect(phase()).toBe('playing')); };
const expectNoRoute = async () => {
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 50)); });
  expect(phase()).not.toBe('playing'); expect(screen.queryByTestId('route-status')).toBeNull(); expect(screen.queryByRole('dialog')).toBeNull();
  expect(value('destination-select')).toBe(GF.exhibition);
};

describe('Bug 1: changing the start does not start a route by itself', () => {
  it('Navigate tab start select stops the route and keeps the destination until Go', async () => {
    mount(); await playingSameFloorRoute();
    setStart(GF.lobbyless); await expectNoRoute();
    fireEvent.click(screen.getByTestId('route-go'));
    await waitFor(() => expect(screen.getByTestId('route-status').className).toContain('ok')); await waitFor(() => expect(phase()).toBe('playing'));
  });
  it('room card Start from there stops the route and waits for Go', async () => {
    mount(); await playingSameFloorRoute();
    await card(GF.other, 'Start from there'); expect(value('start-select')).toBe(GF.other); await expectNoRoute();
    fireEvent.click(screen.getByTestId('route-go')); await waitFor(() => expect(screen.getByTestId('route-status').className).toContain('ok'));
  });
  it('Use default starting point stops the route and waits for Go', async () => {
    mount(); setStart(GF.lobbyless); await playingSameFloorRoute();
    fireEvent.click(screen.getByText('Use default starting point')); expect(value('start-select')).toBe(''); await expectNoRoute();
    fireEvent.click(screen.getByTestId('route-go')); await waitFor(() => expect(screen.getByTestId('route-status').className).toContain('ok'));
  });
  it('a cross-floor start change shows the route choice only after Go', async () => {
    mount(); await playingSameFloorRoute();
    setStart(L1.lobby); await expectNoRoute();
    fireEvent.click(screen.getByTestId('route-go'));
    const dialog = await screen.findByRole('dialog'); expect(dialog.textContent).toContain('Library');
  });
  it('Go there on the already chosen destination also computes the route', async () => {
    mount(); await playingSameFloorRoute(); setStart(GF.lobbyless); await expectNoRoute();
    await card(GF.exhibition, 'Go there'); await waitFor(() => expect(screen.getByTestId('route-status').className).toContain('ok'));
  });
});

describe('Bug 2: an explicit start is kept across floors and Go there', () => {
  const dialogStart = async (name: string) => { const dialog = await screen.findByRole('dialog'); expect(dialog.textContent).toContain(name); return dialog; };
  it('01 Start from there, switch to GF, Go there on a GF room: starts at the 01 room (down)', async () => {
    mount(); await goFloor('01'); await card(L1.lobby, 'Start from there'); await goFloor('GF');
    expect(value('start-select')).toBe(L1.lobby); await card(GF.exhibition, 'Go there');
    expect(value('start-select')).toBe(L1.lobby); await dialogStart('Library');
    fireEvent.click(screen.getByRole('button', { name: /Escalator route/ })); await waitFor(() => expect(screen.getByTestId('route-status').className).toContain('ok'));
    await waitFor(() => expect((window as unknown as { __playback: { floor: () => string } }).__playback.floor()).toBe('01'));
  });
  it('01 start from the select, switch to GF, destination from the select (down)', async () => {
    mount(); setStart(L1.lobby); await goFloor('01'); await goFloor('GF'); expect(value('start-select')).toBe(L1.lobby);
    setDestination(GF.exhibition); expect(value('start-select')).toBe(L1.lobby); await dialogStart('Library');
  });
  it('GF Start from there, switch to 01, Go there on a 01 room: starts at the GF room (up)', async () => {
    mount(); await card(GF.lobbyless, 'Start from there'); await goFloor('01');
    expect(value('start-select')).toBe(GF.lobbyless); await card(L1.lobby, 'Go there');
    expect(value('start-select')).toBe(GF.lobbyless); await dialogStart('Clinic');
  });
  it('the explicit start is replaced only by the visitor: Use default starting point still resets it', async () => {
    mount(); await goFloor('01'); await card(L1.lobby, 'Start from there'); await goFloor('GF');
    fireEvent.click(screen.getByRole('button', { name: 'Navigate' })); fireEvent.click(screen.getByText('Use default starting point')); expect(value('start-select')).toBe('');
  });
});
