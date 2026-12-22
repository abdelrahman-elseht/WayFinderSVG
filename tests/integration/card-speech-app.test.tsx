// @vitest-environment jsdom
// Covers the card's own voice inside the real WayfindingApp (GF data, map stubbed, a fake speech service): what muting and a language switch do
// to a paused card and to a playing one. The buttons themselves: room-popup-tts.test.tsx.
import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FloorBundle, RoomContent } from '@wayfinding/map-engine';
import { validateFloorBundle } from '@wayfinding/map-engine';
import type { TTSSpeakOptions } from '@wayfinding/audio';
import { WayfindingApp } from '../../apps/web/components/WayfindingApp';
import { a11yStore } from '../../apps/web/components/a11y/a11y-store';
import gf from '../../data/buildings/B03/GF.json'; import gfGraph from '../../data/buildings/B03/GF.graph.json'; import gfContent from '../../content/B03/GF.json';

type MapProps = { onSelect: (id: string) => void };
import { otherLanguage } from '../fixtures/main-screen';
const browser = vi.hoisted(() => ({ map: {} as MapProps }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }) }));
vi.mock('next/dynamic', () => ({ default: () => (props: MapProps) => { browser.map = props; return <div data-testid="floor-map" />; } }));
vi.mock('@react-three/drei', () => ({ Html: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
beforeEach(() => {
  a11yStore._resetForTests();
  vi.stubGlobal('requestAnimationFrame', () => 1); vi.stubGlobal('cancelAnimationFrame', () => {}); vi.stubGlobal('matchMedia', () => ({ matches: false }));
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
});
afterEach(() => { cleanup(); a11yStore._resetForTests(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const bundle: FloorBundle = validateFloorBundle(structuredClone(gf), structuredClone(gfGraph), structuredClone(gfContent), { allowUnsafeGeometry: true });
const LAB = 'B03-GF-G-43'; const OTHER = 'B03-GF-G-24';

function app() {
  let options: TTSSpeakOptions | undefined;
  const speak = vi.fn((_text: string, _language: string, next?: TTSSpeakOptions) => { options = next; });
  render(<WayfindingApp floorData={bundle.floorData} graph={bundle.graph} contents={bundle.contents as RoomContent[]} audioService={{ speak, stop: vi.fn(), setMuted: vi.fn(), isSupported: () => true }} />);
  const button = () => screen.getByTestId('tts-toggle');
  return {
    speak, button,
    open: (id = LAB) => act(() => browser.map.onSelect(id)),
    state: () => screen.getByTestId('room-details').getAttribute('data-tts-state'),
    press: () => fireEvent.click(button()),
    /** The voice reaches the word at this offset. */
    reach: (charIndex: number) => act(() => options!.onBoundary?.({ charIndex })),
    mute: (voiceMuted: boolean) => act(() => { a11yStore.set({ voiceMuted }); }),
    switchLanguage: () => fireEvent.click(otherLanguage()),
    /** A card playing, then paused at its second word. */
    pausedCard() {
      this.open(); expect(this.state()).toBe('playing');
      const at = speak.mock.lastCall![0].indexOf(' ') + 1; this.reach(at); this.press(); expect(this.state()).toBe('paused'); speak.mockClear();
      return at;
    },
  };
}

describe('a paused card and mute', () => {
  it('keeps its place through mute and unmute, and Continue goes on from the word', () => {
    const page = app(); const at = page.pausedCard();
    page.mute(true); expect(page.state()).toBe('paused');
    page.mute(false); expect(page.state()).toBe('paused'); expect(page.button().textContent).toBe('Continue'); expect(page.speak).not.toHaveBeenCalled();
    page.press(); expect(page.speak.mock.lastCall![2]?.startAt).toBe(at); expect(page.state()).toBe('playing');
  });
  it('a playing card that is muted stops, as before', () => {
    const page = app(); page.open(); page.mute(true);
    expect(page.state()).toBe('stopped');
  });
});

describe('a paused card and a language switch', () => {
  it('stays silent, also when switched back, and Play starts the new language from the beginning', () => {
    const page = app(); page.pausedCard();
    page.switchLanguage(); expect(page.speak).not.toHaveBeenCalled(); expect(page.state()).toBe('stopped'); expect(page.button().getAttribute('data-action')).toBe('play');
    page.switchLanguage(); expect(page.speak).not.toHaveBeenCalled(); expect(page.state()).toBe('stopped');
    page.switchLanguage(); page.press();
    expect(page.speak).toHaveBeenCalledTimes(1); expect(page.speak.mock.lastCall![1]).toBe('ar'); expect(page.speak.mock.lastCall![2]?.startAt).toBe(0);
  });
  it('a playing card goes on in the new language, as before', () => {
    const page = app(); page.open(); page.speak.mockClear(); page.switchLanguage();
    expect(page.speak.mock.lastCall![1]).toBe('ar'); expect(page.state()).toBe('playing');
  });
  it('another room, and the same card closed and opened again, speak by themselves, as before', () => {
    const page = app(); page.pausedCard(); page.open(OTHER);
    expect(page.speak).toHaveBeenCalledTimes(1); expect(page.state()).toBe('playing');
    page.press(); expect(page.state()).toBe('paused'); page.speak.mockClear();
    fireEvent.keyDown(document, { key: 'Escape' }); expect(screen.queryByTestId('room-details')).toBeNull();
    page.open(OTHER); expect(page.speak).toHaveBeenCalledTimes(1); expect(page.state()).toBe('playing');
  });
});
