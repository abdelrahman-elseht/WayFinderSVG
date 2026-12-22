// @vitest-environment jsdom
// The Pause / Continue button on the route bar (apps/web/components/WayfindingApp.tsx), beside Follow view: it drives the same playback as the
// side panel's button, which is hidden while the panel is closed. Standard screen layout only.
import React from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { FloorData, RoomContent } from '@wayfinding/map-engine';
import { WayfindingApp } from '../../apps/web/components/WayfindingApp';
import { a11yStore } from '../../apps/web/components/a11y/a11y-store';
import { syntheticCorner } from '../fixtures/routing';
import floorJson from '../../data/buildings/B03/GF.json';
import contentJson from '../../content/B03/GF.json';

import { otherLanguage } from '../fixtures/main-screen';
const layout = vi.hoisted(() => ({ phone: false }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock('next/dynamic', () => ({ default: () => () => <div /> }));
vi.mock('../../apps/web/components/phone/usePhoneLayout', () => ({ usePhoneLayout: () => layout.phone }));

let tick: FrameRequestCallback = () => {};
let now = 0;
beforeEach(() => {
  now = 0; layout.phone = false;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { tick = callback; return 1; });
  vi.stubGlobal('cancelAnimationFrame', () => {});
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); a11yStore.set({ lowReach: false }); });

type Playback = { progress(): number; phase(): string; duration(): number };
const playback = () => (window as unknown as { __playback: Playback }).__playback;
const run = (ms: number) => { now = ms; act(() => tick(now)); };
const button = () => screen.getByTestId('route-toggle') as HTMLButtonElement;
const query = () => screen.queryByTestId('route-toggle');
/** The label on show: the other one is kept in the same cell, hidden, so the button has one width. */
const shown = () => [...button().querySelectorAll('.route-toggle-label > span:not([data-off])')].map(node => node.textContent).join('');

function start() {
  const floor = structuredClone(floorJson) as unknown as FloorData;
  const graph = syntheticCorner();
  graph.edges[1].pathType = 'corridor';
  graph.navigableAreas = [[[-1, -1], [11, -1], [11, 11], [-1, 11]]];
  floor.kiosks[0].nodeId = 'a'; floor.kiosks[0].status = 'confirmed'; floor.rooms[0].doorNodeId = 'c';
  const audio = { speak: vi.fn(), stop: vi.fn(), setMuted: vi.fn(), isSupported: () => true };
  render(<WayfindingApp floorData={floor} graph={graph} contents={contentJson as RoomContent[]} audioService={audio} />);
  return { floor, go: () => fireEvent.change(screen.getByTestId('destination-select'), { target: { value: floor.rooms[0].id } }) };
}

it('is not there before a route; then it sits on the bar just before Follow view', () => {
  const { go } = start();
  expect(query()).toBeNull();
  go();
  expect(button().closest('[data-testid=route-scrubber]')).not.toBeNull();
  expect(button().nextElementSibling).toBe(screen.getByTestId('follow-view-toggle'));
  expect(button().classList.contains('view-switch')).toBe(true);
});

it('pause holds the progress and continue goes on from there, never from the start', () => {
  const { go } = start(); go();
  run(playback().duration() * .3);
  expect(shown()).toBe('Pause'); expect(button().getAttribute('aria-label')).toBe('Pause route playback');
  fireEvent.click(button());
  expect(playback().phase()).toBe('paused');
  const at = playback().progress();
  expect(at).toBeGreaterThan(.1);
  expect(shown()).toBe('Continue'); expect(button().getAttribute('aria-label')).toBe('Continue route playback');
  now = playback().duration() * 2; expect(playback().progress()).toBeCloseTo(at, 5); // time passes while paused
  fireEvent.click(button());
  expect(playback().phase()).toBe('playing'); expect(playback().progress()).toBeCloseTo(at, 5);
  run(now + 100);
  expect(playback().progress()).toBeGreaterThan(at); expect(playback().progress()).toBeLessThan(at + .2);
});

it('speaks Arabic, and in both languages the accessible name holds the visible label (WCAG 2.5.3)', () => {
  const { go } = start();
  fireEvent.click(otherLanguage());
  go();
  run(playback().duration() * .3);
  expect(shown()).toBe('إيقاف مؤقت');
  expect(button().getAttribute('aria-label')).toContain('إيقاف مؤقت'); expect(button().getAttribute('aria-label')).toContain('المسار');
  fireEvent.click(button());
  expect(shown()).toBe('متابعة');
  expect(button().getAttribute('aria-label')).toBe('متابعة تشغيل المسار');
});

it('is disabled once the route is complete', () => {
  const { go } = start(); go();
  run(playback().duration() + 100);
  expect(playback().phase()).toBe('complete');
  expect(button().disabled).toBe(true);
});

it('is not used in Low reach or on a phone, which have their own controls', () => {
  start().go(); expect(query()).not.toBeNull();
  act(() => a11yStore.set({ lowReach: true })); expect(query()).toBeNull(); expect(screen.getByTestId('lr-play')).not.toBeNull();
  layout.phone = true; act(() => a11yStore.set({ lowReach: false })); // any new render reads the layout
  expect(query()).toBeNull();
});

it('says Play after Stop, which goes back to the start', () => {
  const { go } = start(); go();
  run(playback().duration() * .3);
  fireEvent.click(screen.getByTestId('playback-stop'));
  expect(playback().progress()).toBe(0);
  expect(shown()).toBe('Play'); expect(button().getAttribute('aria-label')).toBe('Start route playback');
  fireEvent.click(button()); expect(playback().phase()).toBe('playing');
});
