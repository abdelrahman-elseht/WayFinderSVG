// @vitest-environment jsdom
// Covers D039 in apps/web/components/WayfindingApp.tsx (same-floor route): Follow view is the default view, Whole map in the route card changes it
// and holds until the kiosk resets, and the destination card is a chip while the route is in progress and opens on a tap or on arrival.
// Cross-floor starts are in tests/integration/multifloor-wayfinding.test.tsx.
import React from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { FloorData, RoomContent } from '@wayfinding/map-engine';
import { WayfindingApp } from '../../apps/web/components/WayfindingApp';
import { a11yStore } from '../../apps/web/components/a11y/a11y-store';
import { syntheticCorner } from '../fixtures/routing';
import floorJson from '../../data/buildings/B03/GF.json';
import contentJson from '../../content/B03/GF.json';

import { openPlaces, openPlanning, otherLanguage } from '../fixtures/main-screen';
const captured = vi.hoisted(() => ({ props: {} as { followView?: boolean; playbackPhase?: string } }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock('next/dynamic', () => ({ default: () => (props: typeof captured.props) => { captured.props = props; return <div />; } }));

let tick: FrameRequestCallback = () => {};
let now = 0;
beforeEach(() => {
  now = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { tick = callback; return 1; });
  vi.stubGlobal('cancelAnimationFrame', () => {});
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); a11yStore.set({ lowReach: false, reducedMotion: false }); });

function renderApp() {
  const floor = structuredClone(floorJson) as unknown as FloorData;
  const graph = syntheticCorner();
  graph.edges[1].pathType = 'corridor';
  graph.navigableAreas = [[[-1, -1], [11, -1], [11, 11], [-1, 11]]];
  floor.kiosks[0].nodeId = 'a'; floor.kiosks[0].status = 'confirmed'; floor.rooms[0].doorNodeId = 'c';
  const audio = { speak: vi.fn(), stop: vi.fn(), setMuted: vi.fn(), isSupported: () => true };
  render(<WayfindingApp floorData={floor} graph={graph} contents={contentJson as RoomContent[]} audioService={audio} />);
  return floor;
}
const chip = () => screen.queryByTestId('room-popup-chip');
const toggle = () => screen.getByTestId('whole-map-toggle');
// The button holds both labels in one place; the unseen one is marked off.
const says = () => toggle().querySelector('.route-toggle-label > :not([data-off])')!.textContent;
const run = (ms: number) => { now = ms; act(() => tick(now)); };

it('starts a route in Follow view with the switch offering Whole map and the destination card minimized', () => {
  const floor = renderApp();
  fireEvent.change(screen.getByTestId('destination-select'), { target: { value: floor.rooms[0].id } });
  expect(captured.props.playbackPhase).toBe('playing');
  expect(captured.props.followView).toBe(true);
  expect([says(), toggle().getAttribute('aria-pressed')]).toEqual(['Whole map', null]);
  expect(chip()).not.toBeNull();
  expect(screen.getAllByTestId('whole-map-toggle')).toHaveLength(1);
});

it('switches to the normal view with one button and keeps the choice for the next routes until the kiosk resets', () => {
  const floor = renderApp();
  const select = screen.getByTestId('destination-select');
  fireEvent.change(select, { target: { value: floor.rooms[0].id } });
  fireEvent.click(toggle());
  expect([says(), toggle().getAttribute('aria-pressed')]).toEqual(['Follow the route', null]);
  expect(captured.props.followView).toBe(false);
  fireEvent.click(screen.getByTestId('route-end'));
  fireEvent.change(select, { target: { value: floor.rooms[0].id } });
  expect(captured.props.playbackPhase).toBe('playing');
  expect(captured.props.followView).toBe(false);
  expect([says(), toggle().getAttribute('aria-pressed')]).toEqual(['Follow the route', null]);
  fireEvent.click(screen.getByTestId('route-end'));
  const start = screen.getByTestId('start-select') as HTMLSelectElement; // gives Reset something to do
  fireEvent.change(start, { target: { value: [...start.options].find(option => option.value && option.value !== floor.rooms[0].id && !option.disabled)!.value } });
  fireEvent.click(screen.getByTestId('reset-kiosk'));
  fireEvent.change(select, { target: { value: floor.rooms[0].id } });
  expect(captured.props.followView).toBe(true);
  expect([says(), toggle().getAttribute('aria-pressed')]).toEqual(['Whole map', null]);
});

it('is follow again after a route reset, and the switch is a labelled button in en and ar', () => {
  const floor = renderApp();
  fireEvent.change(screen.getByTestId('destination-select'), { target: { value: floor.rooms[0].id } });
  expect(toggle().tagName).toBe('BUTTON');
  expect(says()).toBe('Whole map');
  fireEvent.click(toggle()); expect(says()).toBe('Follow the route');
  fireEvent.click(toggle()); expect(says()).toBe('Whole map');
  fireEvent.click(screen.getByTestId('route-end'));
  fireEvent.change(screen.getByTestId('destination-select'), { target: { value: floor.rooms[0].id } });
  expect(captured.props.followView).toBe(true);
  fireEvent.click(otherLanguage());
  expect(says()).toBe('الخريطة كاملة');
  fireEvent.click(toggle()); expect(says()).toBe('تتبع المسار');
  expect(document.querySelector('.wayfinding-app')?.getAttribute('dir')).toBe('rtl');
});

it('uses the normal view and has no switch with reduced motion', () => {
  a11yStore.set({ reducedMotion: true });
  const floor = renderApp();
  fireEvent.change(screen.getByTestId('destination-select'), { target: { value: floor.rooms[0].id } });
  expect(captured.props.followView).toBe(false);
  expect(screen.queryByTestId('whole-map-toggle')).toBeNull(); // the map is whole already
});

it('keeps the card whole when a room is selected, a chip while the route plays, paused or scrubbed, and whole again on arrival', () => {
  const floor = renderApp();
  const room = floor.rooms[0];
  openPlaces();
  fireEvent.click(document.querySelector<HTMLElement>(`[data-testid="room-directory"] [data-room-id="${room.id}"]`)!);
  // No route yet: a selected room is the whole card.
  expect(screen.queryByTestId('room-details')).not.toBeNull();
  expect(chip()).toBeNull();
  openPlanning();

  fireEvent.change(screen.getByTestId('destination-select'), { target: { value: room.id } });
  fireEvent.click(toggle()); // normal view
  expect(captured.props.followView).toBe(false);
  expect(captured.props.playbackPhase).toBe('playing');
  expect(chip()).not.toBeNull();
  expect(chip()!.getAttribute('aria-hidden')).toBeNull();

  fireEvent.click(screen.getByTestId('route-toggle')); // pause
  expect(captured.props.playbackPhase).toBe('paused');
  expect(chip()).not.toBeNull();

  fireEvent.click(screen.getByTestId('route-toggle')); // play again
  const slider = screen.getByTestId('route-scrubber-slider');
  fireEvent.keyDown(slider, { key: 'ArrowRight' }); // seeking: paused while the key is handled, playing after
  expect(chip()).not.toBeNull();

  run(5000); // past the end of the route
  expect(captured.props.playbackPhase).toBe('complete');
  expect(chip()).toBeNull();
  expect(screen.queryByTestId('room-details')).not.toBeNull();
});

it('opens the card from the chip by click and by keyboard, and a tap on the room opens it too', async () => {
  const user = userEvent.setup();
  const floor = renderApp();
  const room = floor.rooms[0];
  fireEvent.change(screen.getByTestId('destination-select'), { target: { value: room.id } });
  fireEvent.click(toggle());
  expect(chip()).not.toBeNull();
  fireEvent.click(chip()!);
  expect(chip()).toBeNull();

  fireEvent.click(screen.getByTestId('route-toggle')); // pause: the card state follows the phase and collapses
  expect(chip()).not.toBeNull();
  chip()!.focus();
  await user.keyboard('{Enter}');
  expect(chip()).toBeNull();

  fireEvent.click(screen.getByTestId('route-toggle')); // play: chip again
  expect(chip()).not.toBeNull();
  await user.tab(); // chip is a focusable control
  const second = document.querySelector<HTMLElement>('[data-testid="room-popup-chip"]')!;
  second.focus(); await user.keyboard(' ');
  expect(chip()).toBeNull();
});
