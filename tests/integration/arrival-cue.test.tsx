// @vitest-environment jsdom
// The arrival is never spoken early: where the cue before it is still being said when the route ends, apps/web/components/WayfindingApp.tsx
// speaks it a moment later, once, and drops it if the visitor stops, drags back, picks another route or mutes in the meantime.
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { FloorBundle, RoomContent } from '@wayfinding/map-engine';
import { validateFloorBundle } from '@wayfinding/map-engine';
import { findRoute } from '@wayfinding/routing';
import { t } from '@wayfinding/i18n';
import { WayfindingApp } from '../../apps/web/components/WayfindingApp';
import { routePlaybackPlan } from '../../apps/web/components/routePlayback';
import { buildRouteSteps, planSteps } from '../../apps/web/lib/route-steps';
import gf from '../../data/buildings/B03/GF.json'; import gfGraph from '../../data/buildings/B03/GF.graph.json'; import gfContent from '../../content/B03/GF.json';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock('next/dynamic', () => ({ default: () => () => <div data-testid="floor-map" /> }));
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const bundle: FloorBundle = validateFloorBundle(structuredClone(gf), structuredClone(gfGraph), structuredClone(gfContent), { allowUnsafeGeometry: true });
const arrival = t('en', 'voiceArrival');

/** Destinations from the kiosk whose arrival cue has to wait after the end, longest wait first. */
function lateArrivals() {
  const start = bundle.floorData.rooms.find(room => room.id === bundle.floorData.navigationDefaults?.startRoomId)!.doorNodeId!;
  return bundle.floorData.rooms.flatMap(room => {
    if (!room.doorNodeId) return [];
    const route = findRoute(bundle.graph, start, room.doorNodeId, { accessibleOnly: false, unsafeGeometry: true });
    if (route.status !== 'ok') return [];
    const parts = routePlaybackPlan(bundle.graph, route);
    const plan = planSteps(buildRouteSteps({ graph: bundle.graph, route, parts }), parts, 'en', true);
    const wait = (plan.voiceStartMs.at(-1) ?? 0) - plan.totalMs;
    return plan.spoken.at(-1) && wait > 300 ? [{ id: room.id, wait }] : [];
  }).sort((a, b) => b.wait - a.wait);
}

async function toTheEnd() {
  let now = 0; let tick: FrameRequestCallback = () => {};
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { tick = callback; return 1; });
  vi.stubGlobal('cancelAnimationFrame', () => {});
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  const speak = vi.fn();
  render(<WayfindingApp floorData={bundle.floorData} graph={bundle.graph} contents={bundle.contents as RoomContent[]} floorBundles={[bundle]} audioService={{ speak, stop: vi.fn(), setMuted: vi.fn(), isSupported: () => true }} />);
  const choose = (id: string) => fireEvent.change(screen.getByTestId('destination-select'), { target: { value: id } });
  // Only places the list offers (no lobbies or service spaces).
  const offered = new Set([...(screen.getByTestId('destination-select') as HTMLSelectElement).options].filter(option => !option.disabled).map(option => option.value));
  const [first, second] = lateArrivals().filter(item => offered.has(item.id));
  choose(first.id);
  await waitFor(() => expect(screen.getByTestId('route-status').className).toContain('ok'));
  const playback = (window as unknown as { __playback: { phase(): string } }).__playback;
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  for (let spent = 0; spent < 30_000 && playback.phase() !== 'complete'; spent += 20) { now += 20; act(() => tick(now)); }
  expect(playback.phase()).toBe('complete');
  const said = () => speak.mock.calls.filter(call => String(call[0]).includes(arrival)).length;
  const wait = () => act(() => { vi.advanceTimersByTime(3000); });
  return { said, wait, choose, other: second.id, delay: first.wait };
}

it('speaks the arrival once, after the wait', async () => {
  const { said, wait, delay } = await toTheEnd();
  expect(said()).toBe(0);
  act(() => { vi.advanceTimersByTime(delay - 100); }); expect(said()).toBe(0);
  wait(); expect(said()).toBe(1);
  wait(); expect(said()).toBe(1);
});

it.each([
  ['Stop', () => fireEvent.click(screen.getByTestId('playback-stop'))],
  ['a drag back', () => fireEvent.keyDown(screen.getByTestId('route-scrubber-slider'), { key: 'Home' })],
  ['mute', () => fireEvent.click(screen.getByTestId('voice-mute-toggle'))],
])('drops the waiting arrival on %s', async (_, act_) => {
  const { said, wait } = await toTheEnd();
  act_(); wait();
  expect(said()).toBe(0);
});

it('drops the waiting arrival when another route starts', async () => {
  const { said, choose, other } = await toTheEnd();
  choose(other);
  act(() => { vi.advanceTimersByTime(3000); }); // no frames run, so the new route says nothing of its own arrival
  expect(said()).toBe(0);
});
