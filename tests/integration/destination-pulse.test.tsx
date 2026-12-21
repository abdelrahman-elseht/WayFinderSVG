// @vitest-environment jsdom
// D050: the app tells the map which block pulses: the route destination while the route plays and after arrival, nothing before a route,
// after a reset or when another room is selected, and reduced motion is passed through (the map then keeps the selection colour steady).
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { FloorBundle, FloorData, RoomContent } from '@wayfinding/map-engine';
import { validateFloorBundle } from '@wayfinding/map-engine';
import { WayfindingApp } from '../../apps/web/components/WayfindingApp';
import { multiFloorNavigation } from '../../apps/web/lib/multi-floor-navigation';
import gf from '../../data/buildings/B03/GF.json'; import gfGraph from '../../data/buildings/B03/GF.graph.json'; import gfContent from '../../content/B03/GF.json';
import first from '../../data/buildings/B03/01.json'; import firstGraph from '../../data/buildings/B03/01.graph.json'; import firstContent from '../../content/B03/01.json';

type MapProps = { floor: { id: string }; selectedId: string | null; pulseId?: string | null; reducedMotion?: boolean; playbackPhase?: string };
const browser = vi.hoisted(() => ({ map: {} as MapProps }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock('next/dynamic', () => ({ default: () => (props: MapProps) => { browser.map = props; return <div data-testid="floor-map" />; } }));
vi.mock('@react-three/drei', () => ({ Html: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

async function openFlow(reduced = false) {
  const bundles: FloorBundle[] = [
    validateFloorBundle(structuredClone(gf), structuredClone(gfGraph), structuredClone(gfContent), { allowUnsafeGeometry: true }),
    validateFloorBundle(structuredClone(first), structuredClone(firstGraph), structuredClone(firstContent), { allowUnsafeGeometry: true }),
  ];
  const rooms = [...(gf as unknown as FloorData).rooms, ...(first as unknown as FloorData).rooms];
  let now = 0; let tick: FrameRequestCallback = () => {};
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { tick = callback; return 1; });
  vi.stubGlobal('cancelAnimationFrame', () => {});
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: reduced && query.includes('reduce') }));
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  const ground = bundles[0];
  render(<WayfindingApp floorData={ground.floorData} graph={ground.graph} contents={ground.contents as RoomContent[]} floorBundles={bundles}
    routeGraph={multiFloorNavigation(bundles)} floorOptions={bundles.map(bundle => bundle.floorData.floor)}
    audioService={{ speak: vi.fn(), stop: vi.fn(), setMuted: vi.fn(), isSupported: () => true }} />);
  const destination = rooms.find(room => room.code === 'F-23')!.id;
  fireEvent.change(screen.getByTestId('destination-select'), { target: { value: destination } });
  fireEvent.click(await screen.findByTestId('transition-choice-escalator'));
  await waitFor(() => expect(screen.getByTestId('route-status').className).toContain('ok'));
  const run = (until: () => boolean) => { for (let i = 0; i < 20000 && !until(); i++) { now += 20; act(() => tick(now)); if (screen.queryByTestId('floor-notice')) act(() => { fireEvent.keyDown(window, { key: 'Enter' }); }); } };
  return { run, destination, rooms };
}
const phase = () => (window as unknown as { __playback: { phase: () => string } }).__playback.phase();

it('pulses the destination while playing and after arrival, and stops on reset', async () => {
  const { run, destination } = await openFlow();
  expect(browser.map.pulseId).toBe(destination); expect(browser.map.reducedMotion).toBe(false);
  run(() => phase() === 'complete');
  expect(browser.map.playbackPhase).toBe('complete'); expect(browser.map.pulseId).toBe(destination);
  fireEvent.click(screen.getByTestId('reset-kiosk'));
  expect(browser.map.pulseId ?? null).toBeNull();
});

it('does not pulse a room that is not the destination: selecting another room moves the pulse off', async () => {
  const { destination, rooms } = await openFlow();
  expect(browser.map.pulseId).toBe(destination);
  const other = rooms.find(room => room.id !== destination && room.floorId === browser.map.floor.id)!;
  // The directory lists rooms in Browse mode; selecting one there replaces the selection.
  fireEvent.click(screen.getAllByText('Browse').find(el => el.closest('button'))!.closest('button')!);
  fireEvent.click(await screen.findByRole('button', { name: new RegExp(other.name.en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) }));
  expect(browser.map.selectedId).toBe(other.id); expect(browser.map.pulseId ?? null).toBeNull();
});

it('passes reduced motion to the map', async () => {
  await openFlow(true);
  expect(browser.map.reducedMotion).toBe(true);
});
