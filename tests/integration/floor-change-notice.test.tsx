// @vitest-environment jsdom
// D049: the floor-change notice. With the real GF and 01 data, playback of a cross-floor route pauses at the floor change (the ride start), shows
// "Going to <floor>" over the page, continues after about 4 s or on a tap, a key or a scrubber drag, and shows once per floor change per playback.
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { FloorBundle, FloorData, RoomContent } from '@wayfinding/map-engine';
import { validateFloorBundle } from '@wayfinding/map-engine';
import { WayfindingApp } from '../../apps/web/components/WayfindingApp';
import { FloorChangeNotice, FLOOR_NOTICE_FADE_MS, FLOOR_NOTICE_MS } from '../../apps/web/components/FloorChangeNotice';
import { multiFloorNavigation } from '../../apps/web/lib/multi-floor-navigation';
import gf from '../../data/buildings/B03/GF.json'; import gfGraph from '../../data/buildings/B03/GF.graph.json'; import gfContent from '../../content/B03/GF.json';
import first from '../../data/buildings/B03/01.json'; import firstGraph from '../../data/buildings/B03/01.graph.json'; import firstContent from '../../content/B03/01.json';

import { otherLanguage } from '../fixtures/main-screen';
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock('next/dynamic', () => ({ default: () => () => <div data-testid="floor-map" /> }));
vi.mock('@react-three/drei', () => ({ Html: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

type Playback = { phase: () => string; floor: () => string; duration: () => number; progress: () => number };
const playback = () => (window as unknown as { __playback: Playback }).__playback;

/** Renders the app, picks the escalator route GF Main Entrance to 01 F-23 (the toilet beside the lobby the escalator lands at: lobbies are not offered in the destination list, D061) and returns a frame stepper (the rAF loop is driven by hand). */
async function openFlow(language: 'en' | 'ar' = 'en') {
  const bundles: FloorBundle[] = [
    validateFloorBundle(structuredClone(gf), structuredClone(gfGraph), structuredClone(gfContent), { allowUnsafeGeometry: true }),
    validateFloorBundle(structuredClone(first), structuredClone(firstGraph), structuredClone(firstContent), { allowUnsafeGeometry: true }),
  ];
  const rooms = [...(gf as unknown as FloorData).rooms, ...(first as unknown as FloorData).rooms];
  let now = 0; let tick: FrameRequestCallback = () => {};
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { tick = callback; return 1; });
  vi.stubGlobal('cancelAnimationFrame', () => {});
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  const ground = bundles[0];
  render(<WayfindingApp floorData={ground.floorData} graph={ground.graph} contents={ground.contents as RoomContent[]} floorBundles={bundles}
    routeGraph={multiFloorNavigation(bundles)} floorOptions={bundles.map(bundle => bundle.floorData.floor)}
    audioService={{ speak: vi.fn(), stop: vi.fn(), setMuted: vi.fn(), isSupported: () => true }} />);
  if (language === 'ar') fireEvent.click(otherLanguage());
  fireEvent.change(screen.getByTestId('destination-select'), { target: { value: rooms.find(room => room.code === 'F-23')!.id } });
  fireEvent.click(await screen.findByTestId('transition-choice-escalator'));
  await waitFor(() => expect(screen.getByTestId('route-status').className).toContain('ok'));
  const total = playback().duration();
  /** Advances playback by `ms` of fake time, in 20 ms frames, until `until` is true; returns whether it became true. */
  const run = (until: () => boolean, limit = total + 5000) => {
    for (let spent = 0; spent <= limit; spent += 20) { if (until()) return true; now += 20; act(() => tick(now)); }
    return until();
  };
  return { run, total, rooms, bundles };
}
const notice = () => screen.queryByTestId('floor-notice');

it('shows "Going to First Floor" at the ride start, pauses, and continues by itself after about 4 s', async () => {
  const { run } = await openFlow();
  expect(notice()).toBeNull();
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }); // only the notice's own timers; the frame loop is driven by hand
  expect(run(() => !!notice())).toBe(true);
  expect(playback().floor()).toBe('01'); expect(playback().phase()).toBe('paused');
  expect(screen.getByTestId('floor-notice-title').textContent).toBe('Going to First Floor');
  expect(screen.getByTestId('floor-notice-hint').textContent).toBe('You can drag back if you missed something');
  expect(screen.getByTestId('live-status').textContent).toContain('Going to First Floor');
  expect(document.activeElement?.closest('[data-testid=floor-notice]')).toBeNull(); // focus is not taken
  const at = playback().progress();
  act(() => { vi.advanceTimersByTime(FLOOR_NOTICE_MS - 1); }); expect(playback().phase()).toBe('paused');
  act(() => { vi.advanceTimersByTime(1); }); expect(playback().phase()).toBe('playing'); expect(playback().progress()).toBeCloseTo(at, 5);
  expect(notice()).not.toBeNull(); // still fading out
  act(() => { vi.advanceTimersByTime(FLOOR_NOTICE_FADE_MS); }); expect(notice()).toBeNull();
});

it('Pause and then Play continues the route from the same progress', async () => {
  const { run, total } = await openFlow();
  run(() => playback().progress() > 0.1, total);
  fireEvent.click(screen.getByTestId('playback-toggle'));
  expect(playback().phase()).toBe('paused');
  const at = playback().progress();
  expect(at).toBeGreaterThan(0.1);
  fireEvent.click(screen.getByTestId('playback-toggle'));
  expect(playback().phase()).toBe('playing'); expect(playback().progress()).toBeCloseTo(at, 5);
  run(() => playback().progress() > at, 500);
  expect(playback().progress()).toBeGreaterThan(at); expect(playback().progress()).toBeLessThan(at + 0.1);
});

it('shows once per floor change: playing on and scrubbing back across the mark do not show it again', async () => {
  const { run, total } = await openFlow();
  let shown = 0; let wasShown = false;
  const watch = () => { const now = !!notice(); if (now && !wasShown) shown++; wasShown = now; return playback().phase() === 'complete'; };
  run(() => { const done = watch(); if (notice()) fireEvent.keyDown(window, { key: 'x' }); return done; }, total * 2 + 10_000);
  expect(shown).toBe(1);
  const slider = screen.getByTestId('route-scrubber-slider');
  await waitFor(() => expect(notice()).toBeNull()); // the first one has faded out
  fireEvent.keyDown(slider, { key: 'Home' }); expect(playback().floor()).toBe('GF'); fireEvent.keyDown(slider, { key: 'End' }); expect(playback().floor()).toBe('01');
  expect(notice()).toBeNull(); expect(playback().phase()).toBe('complete');
});

it('a tap anywhere on the notice continues playback at once', async () => {
  const { run } = await openFlow();
  expect(run(() => !!notice())).toBe(true);
  fireEvent.pointerDown(screen.getByTestId('floor-notice'));
  expect(playback().phase()).toBe('playing');
});

it('any key continues playback at once and the modifier keys do not', async () => {
  const { run } = await openFlow();
  expect(run(() => !!notice())).toBe(true);
  fireEvent.keyDown(window, { key: 'Shift' }); expect(playback().phase()).toBe('paused');
  fireEvent.keyDown(window, { key: 'Enter' }); expect(playback().phase()).toBe('playing');
});

it('the route bar button continues while the notice shows, by tap and by keyboard, without pausing again', async () => {
  const { run } = await openFlow();
  expect(run(() => !!notice())).toBe(true);
  const button = screen.getByTestId('route-toggle');
  fireEvent.click(button);
  expect(notice()).toBeNull();
  expect(playback().phase()).toBe('playing');
  cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals();
  const second = await openFlow();
  expect(second.run(() => !!notice())).toBe(true);
  // The notice ends on any key; on this button the key belongs to the button, or Enter would continue and then pause.
  fireEvent.keyDown(screen.getByTestId('route-toggle'), { key: 'Enter' });
  expect(playback().phase()).toBe('paused');
  fireEvent.click(screen.getByTestId('route-toggle'));
  expect(playback().phase()).toBe('playing');
});

it('dragging the route bar removes the notice and playback continues from the drag end', async () => {
  const { run } = await openFlow();
  expect(run(() => !!notice())).toBe(true);
  const slider = screen.getByTestId('route-scrubber-slider');
  fireEvent.pointerDown(slider, { pointerId: 1, clientX: 0, button: 0 });
  expect(notice()).toBeNull(); expect(playback().phase()).toBe('paused');
  fireEvent.pointerUp(slider, { pointerId: 1, clientX: 0 });
  expect(playback().phase()).toBe('playing');
});

it('shows the text in Arabic, right to left, and announces it', async () => {
  const { run } = await openFlow('ar');
  expect(run(() => !!notice())).toBe(true);
  expect(screen.getByTestId('floor-notice-title').textContent).toBe('الذهاب إلى الدور الأول');
  expect(screen.getByTestId('floor-notice-hint').textContent).toBe('يمكنك السحب للخلف إذا فاتك شيء');
  expect(screen.getByTestId('floor-notice').getAttribute('dir')).toBe('rtl');
  expect(screen.getByTestId('live-status').textContent).toContain('الذهاب إلى الدور الأول');
});

it('the route bar row is lifted above the notice while it shows (data-floor-notice on the app)', async () => {
  const { run } = await openFlow();
  expect(run(() => !!notice())).toBe(true);
  expect(document.querySelector('.wayfinding-app')!.hasAttribute('data-floor-notice')).toBe(true);
  expect(document.querySelector('.map-bottom-row [data-testid=route-scrubber]')).not.toBeNull();
  // The title is centred over the map; the hint and the arrow are a separate block anchored to the route dock, just above it.
  const pointer = screen.getByTestId('floor-notice-pointer');
  expect(pointer.contains(screen.getByTestId('floor-notice-hint'))).toBe(true); expect(pointer.querySelector('svg.floor-notice-arrow')).not.toBeNull();
  expect(pointer.contains(screen.getByTestId('floor-notice-title'))).toBe(false);
  expect(pointer.style.bottom).not.toBe(''); expect(pointer.style.left).not.toBe('');
});

it('component: ends once after FLOOR_NOTICE_MS, fades, then goes; reduced motion has no fade', () => {
  vi.useFakeTimers();
  const onContinue = vi.fn(), onGone = vi.fn();
  const view = render(<FloorChangeNotice floorName="First Floor" language="en" rtl={false} reducedMotion={false} onContinue={onContinue} onGone={onGone} />);
  expect(screen.getByTestId('floor-notice').hasAttribute('data-reduced')).toBe(false);
  act(() => { vi.advanceTimersByTime(FLOOR_NOTICE_MS - 1); }); expect(onContinue).not.toHaveBeenCalled();
  act(() => { vi.advanceTimersByTime(1); }); expect(onContinue).toHaveBeenCalledTimes(1); expect(screen.getByTestId('floor-notice').className).toContain('is-closing');
  fireEvent.pointerDown(screen.getByTestId('floor-notice')); expect(onContinue).toHaveBeenCalledTimes(1);
  act(() => { vi.advanceTimersByTime(FLOOR_NOTICE_FADE_MS); }); expect(onGone).toHaveBeenCalledTimes(1);
  view.unmount();
  const quiet = vi.fn(), gone = vi.fn();
  render(<FloorChangeNotice floorName="First Floor" language="en" rtl={false} reducedMotion onContinue={quiet} onGone={gone} />);
  expect(screen.getByTestId('floor-notice').getAttribute('data-reduced')).toBe('true'); expect(screen.getByTestId('floor-notice-title').textContent).toBe('Going to First Floor');
  fireEvent.keyDown(window, { key: 'a' }); act(() => { vi.advanceTimersByTime(0); }); expect(quiet).toHaveBeenCalledTimes(1); expect(gone).toHaveBeenCalledTimes(1);
});
