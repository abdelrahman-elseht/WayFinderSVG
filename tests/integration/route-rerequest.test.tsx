// @vitest-environment jsdom
// Ownership: asking again for the route that is already shown (Go there on the same room, normal and Low reach mode) behaves like a first Go:
// the route restarts (or completes under reduced motion) instead of stalling in 'idle' with the drawn line hidden until Play is pressed.
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FloorData, NavigationGraph, RoomContent } from '@wayfinding/map-engine';
import { WayfindingApp } from '../../apps/web/components/WayfindingApp';
import { a11yStore } from '../../apps/web/components/a11y/a11y-store';
import floorJson from '../../data/buildings/B03/GF.json';
import graphJson from '../../data/buildings/B03/GF.graph.json';
import contentJson from '../../content/B03/GF.json';
import { openPlaces } from '../fixtures/main-screen';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock('next/dynamic', () => ({ default: () => () => <div data-testid="floor-map" /> }));
beforeEach(() => {
  a11yStore._resetForTests();
  vi.stubGlobal('requestAnimationFrame', () => 1); vi.stubGlobal('cancelAnimationFrame', () => {}); vi.stubGlobal('matchMedia', () => ({ matches: false }));
});
afterEach(() => { cleanup(); a11yStore._resetForTests(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const ROOM = 'B03-GF-G-43'; const OTHER = 'B03-GF-G-24';
const audio = () => ({ speak: vi.fn(), stop: vi.fn(), setMuted: vi.fn(), isSupported: () => true });
const mount = () => render(<WayfindingApp floorData={floorJson as unknown as FloorData} graph={graphJson as unknown as NavigationGraph} contents={contentJson as RoomContent[]} audioService={audio()} />);
const phase = () => (window as unknown as { __playback: { phase: () => string } }).__playback.phase();
const routeOk = () => waitFor(() => expect(screen.getByTestId('route-card').className).toContain('ok'));

describe('Go there on the route that is already shown', () => {
  it('normal mode: restarts playback like the first Go there (the line is not left hidden)', async () => {
    mount();
    openPlaces();
    const goHere = async (id: string) => {
      if (!screen.queryByTestId('room-directory')) openPlaces();
      fireEvent.click(screen.getByTestId('room-directory').querySelector(`[data-room-id="${id}"]`)!);
      fireEvent.click(within(await screen.findByTestId('room-details')).getByRole('button', { name: 'Go there' }));
    };
    await goHere(ROOM); await routeOk(); await waitFor(() => expect(phase()).toBe('playing'));
    await goHere(ROOM); await routeOk(); await waitFor(() => expect(phase()).toBe('playing'));
    await goHere(OTHER); await routeOk(); await waitFor(() => expect(phase()).toBe('playing'));
  });

  it('normal mode with reduced motion: the destination card has no "Go there" at the end; after Done the same route completes again', async () => {
    a11yStore.set({ reducedMotion: true } as never);
    mount();
    const pick = (id: string) => {
      if (!screen.queryByTestId('room-directory')) openPlaces();
      fireEvent.click(screen.getByTestId('room-directory').querySelector(`[data-room-id="${id}"]`)!);
    };
    const goHere = async (id: string) => {
      pick(id);
      fireEvent.click(within(await screen.findByTestId('room-details')).getByRole('button', { name: 'Go there' }));
    };
    await goHere(ROOM); await routeOk(); await waitFor(() => expect(phase()).toBe('complete'));
    // The route is complete at once, so "Go there" on the destination's own card would only show the same line again (D164).
    pick(ROOM);
    await waitFor(() => expect(within(screen.getByTestId('room-details')).queryByRole('button', { name: 'Go there' })).toBeNull());
    expect(phase()).toBe('complete');
    fireEvent.click(screen.getByTestId('route-toggle')); // Done
    await goHere(ROOM); await routeOk(); await waitFor(() => expect(phase()).toBe('complete'));
    // Another place's card keeps the button while this route stands complete.
    await goHere(OTHER); await routeOk(); await waitFor(() => expect(phase()).toBe('complete'));
  });

  it('Low reach mode: Go there again on the same room restarts playback instead of leaving it idle', async () => {
    mount();
    fireEvent.click(screen.getByTestId('low-reach-toggle'));
    const strip = screen.getByTestId('low-reach-strip');
    const goHere = (id: string) => {
      fireEvent.click(within(strip).getByTestId('lr-tab-rooms'));
      fireEvent.click(strip.querySelector(`[data-room-id="${id}"]`)!);
      // Choosing the room that is already selected keeps the Rooms section open: the card is one tap away on the Room tab.
      if (!screen.queryByTestId('lr-room-card')) fireEvent.click(within(strip).getByTestId('lr-tab-room'));
      fireEvent.click(within(screen.getByTestId('lr-room-card')).getByRole('button', { name: 'Go there' }));
    };
    goHere(ROOM); await waitFor(() => expect(phase()).toBe('playing'));
    goHere(ROOM); await waitFor(() => expect(phase()).toBe('playing'));
    // The route is still there and Play/Pause works as for any route.
    fireEvent.click(screen.getByTestId('low-reach-toggle')); fireEvent.click(screen.getByTestId('low-reach-toggle'));
    expect(phase()).toBe('playing');
  });
});
