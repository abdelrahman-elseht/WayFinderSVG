// @vitest-environment jsdom
// A big screen left alone, with the real GF and 01 data (T102, T103, T107, T108): what the reset clears, when it happens, and that a visitor's own page never resets.
import React from 'react';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FloorBundle, RoomContent } from '@wayfinding/map-engine';
import { validateFloorBundle } from '@wayfinding/map-engine';
import { WayfindingApp } from '../../apps/web/components/WayfindingApp';
import { VenueProvider } from '../../apps/web/components/venue/VenueProvider';
import { a11yStore } from '../../apps/web/components/a11y/a11y-store';
import { MAP_SETTLE_MS } from '../../apps/web/components/idle/ScreenIdle';
import { EMPTY_PUBLIC_VENUE, type PublicVenue, type VenueResponse } from '../../apps/web/lib/venue';
import { multiFloorNavigation } from '../../apps/web/lib/multi-floor-navigation';
import gf from '../../data/buildings/B03/GF.json'; import gfGraph from '../../data/buildings/B03/GF.graph.json'; import gfContent from '../../content/B03/GF.json';
import first from '../../data/buildings/B03/01.json'; import firstGraph from '../../data/buildings/B03/01.graph.json'; import firstContent from '../../content/B03/01.json';

const mapProps = vi.hoisted(() => ({ asleep: [] as (boolean | undefined)[] }));
vi.mock('next/navigation', () => { const router = { push: () => {}, replace: () => {}, refresh: () => {} }; return { useRouter: () => router }; });
vi.mock('next/dynamic', () => ({ default: () => function FloorMap({ asleep, floor, onDrawingReady }: { asleep?: boolean; floor: { mapAsset: string }; onDrawingReady?: (asset: string) => void }) { mapProps.asleep.push(asleep); React.useEffect(() => onDrawingReady?.(floor.mapAsset), [floor, onDrawingReady]); return <div data-testid="floor-map" />; } }));
vi.mock('@react-three/drei', () => ({ Html: ({ children }: { children: React.ReactNode }) => <>{children}</> }));

const bundles: FloorBundle[] = [
  validateFloorBundle(structuredClone(gf), structuredClone(gfGraph), structuredClone(gfContent), { allowUnsafeGeometry: true }),
  validateFloorBundle(structuredClone(first), structuredClone(firstGraph), structuredClone(firstContent), { allowUnsafeGeometry: true }),
];
const graph = multiFloorNavigation(bundles); const options = bundles.map(bundle => bundle.floorData.floor);
const sample = (id: string) => ({ id, name: `Sample ${id}`, kind: 'image' as const, url: `/api/media/${id}.avif`, poster: null, durationSeconds: 10, active: true });
const venueWith = (patch: Partial<PublicVenue> = {}, settings: Partial<PublicVenue['settings']> = {}): PublicVenue => ({ ...EMPTY_PUBLIC_VENUE, ...patch, settings: { ...EMPTY_PUBLIC_VENUE.settings, ...settings } });
const audio = { speak: vi.fn(), stop: vi.fn(), setMuted: vi.fn(), isSupported: () => true };
function mount(venue = venueWith()) {
  const initial = { revision: 'r', build: 'dev', floors: { GF: '', '01': '', '02': '' }, kioskSettings: '', venue } as VenueResponse;
  return render(<VenueProvider initial={initial}><WayfindingApp floorData={bundles[0].floorData} graph={bundles[0].graph} contents={bundles[0].contents as RoomContent[]} floorBundles={bundles} routeGraph={graph} floorOptions={options} audioService={audio} /></VenueProvider>);
}
let reduced = false;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance', 'Date'] }); reduced = false; mapProps.asleep = []; a11yStore._resetForTests(); window.history.replaceState(null, '', '/');
  vi.stubGlobal('requestAnimationFrame', () => 1); vi.stubGlobal('cancelAnimationFrame', () => {});
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: reduced && query.includes('reduced-motion'), addEventListener: () => {}, removeEventListener: () => {} }));
  vi.stubGlobal('fetch', vi.fn(async () => new Response(new Blob(['sample']))));
  URL.createObjectURL = vi.fn(() => 'blob:sample'); URL.revokeObjectURL = vi.fn();
});
afterEach(() => { cleanup(); a11yStore._resetForTests(); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
const pass = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const phase = () => (window as unknown as { __playback: { phase: () => string } }).__playback.phase();
const goTo = async (id: string) => { fireEvent.change(screen.getByTestId('destination-select'), { target: { value: id } }); await pass(500); };
const destination = () => (screen.getByTestId('destination-select') as HTMLSelectElement).value;
/** The page as a visitor would find it, without ids React makes up and the last card's measured scale (measured again each time a card opens). */
const look = () => document.querySelector('.wayfinding-app')!.outerHTML.replace(/_r_\w+_/g, '_').replace(/ style="--rp-fit: [\d.]+;"/, '');
const EXHIBITION = 'B03-GF-G-24';

describe('a screen left alone', () => {
  it('equals a fresh load after a reset, whatever the visitor changed (rule 6)', async () => {
    mount(); await pass(100); const fresh = look();
    fireEvent.click(screen.getByTestId('language-toggle')); fireEvent.click(document.querySelector('.directory-toggle')!); fireEvent.click(document.querySelectorAll('.mode-tabs button')[0]);
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'G-2' } }); await pass(50);
    fireEvent.click(document.querySelector('.directory-room')!); await pass(50);
    act(() => a11yStore.set({ textSize: 2, contrast: 'dark', voiceMuted: true, braille: true })); fireEvent.click(screen.getByTestId('a11y-button')); await pass(50);
    expect(look()).not.toBe(fresh); expect(document.documentElement.dir).toBe('rtl');
    await pass(20_000);
    expect(look()).toBe(fresh); expect(document.documentElement.lang).toBe('en'); expect(document.documentElement.getAttributeNames().filter(name => name.startsWith('data-a11y'))).toEqual([]);
    expect(document.activeElement).toBe(document.body); expect(screen.getByTestId('kb-live').textContent).toBe('');
  });
  it('returns to the language the venue chose, also at the first load', async () => {
    mount(venueWith({}, { defaultLanguage: 'ar' })); await pass(100); expect(document.documentElement.lang).toBe('ar');
    fireEvent.click(screen.getByTestId('language-toggle')); await pass(1000); expect(document.documentElement.lang).toBe('en'); await pass(20_000); expect(document.documentElement.lang).toBe('ar');
  });
  it('keeps the language on the Reset button (T103)', async () => {
    mount(); await pass(100); fireEvent.click(screen.getByTestId('language-toggle')); await goTo(EXHIBITION); fireEvent.click(screen.getByTestId('reset-kiosk')); await pass(100);
    expect(document.documentElement.lang).toBe('ar'); expect(destination()).toBe('');
  });
  it('never expires while a route plays, and counts 20 s from arrival, with the notice in the last 5 (T108)', async () => {
    mount(); await pass(100); await goTo(EXHIBITION); expect(phase()).toBe('playing');
    await pass(120_000); expect(destination()).toBe(EXHIBITION);
    // Arrive: the scrubber goes to the end.
    const slider = screen.getByRole('slider'); fireEvent.keyDown(slider, { key: 'End' }); fireEvent.keyUp(slider, { key: 'End' }); await pass(0);
    await pass(1000); expect(phase()).toBe('complete');
    await pass(13_000); expect(screen.queryByTestId('idle-notice')).toBeNull();
    await pass(1500); expect(screen.getByTestId('idle-notice').textContent).toBe('Touch to keep your route'); expect(screen.getByTestId('idle-notice-live').textContent).toBe('Touch to keep your route');
    await pass(3500); fireEvent.pointerDown(document.body); await pass(0); expect(screen.queryByTestId('idle-notice')).toBeNull(); expect(destination()).toBe(EXHIBITION); // 19 s: a new 20
    await pass(19_500); expect(destination()).toBe(EXHIBITION); await pass(600); expect(destination()).toBe(''); expect(screen.queryByTestId('idle-notice')).toBeNull();
  });
  it('counts from the moment the route appears with reduced motion', async () => {
    reduced = true; mount(); await pass(100); await goTo(EXHIBITION); expect(phase()).toBe('complete'); await pass(19_000); expect(destination()).toBe(EXHIBITION); await pass(1100); expect(destination()).toBe('');
  });
  it('"More time" waits 60 s', async () => {
    reduced = true; mount(); await pass(100); act(() => a11yStore.set({ extendedTimeouts: true })); await goTo(EXHIBITION); await pass(59_000); expect(destination()).toBe(EXHIBITION); await pass(1100); expect(destination()).toBe('');
  });
  it('tiny mouse moves are not a person, a real move is', async () => {
    const move = (x: number) => fireEvent(window, Object.assign(new Event('pointermove'), { screenX: x, screenY: 0 }));
    reduced = true; mount(); await pass(100); await goTo(EXHIBITION); move(100); await pass(15_000); move(101); move(100); await pass(5100); expect(destination()).toBe('');
    await goTo(EXHIBITION); fireEvent.keyDown(document.body, { key: 'Shift' }); await pass(15_000); move(160); await pass(15_000); expect(destination()).toBe(EXHIBITION);
  });
  it('never leaves the page: no reload, no closing, no leaving full screen (D049)', () => {
    for (const file of ['components/idle/ScreenIdle.tsx', 'components/ads/AdLayer.tsx', 'lib/idle-controller.ts', 'components/WayfindingApp.tsx']) expect(readFileSync(`apps/web/${file}`, 'utf8'), file).not.toMatch(/location\.(reload|assign|replace)\s*\(|location\.href\s*=|window\.close\s*\(|exitFullscreen|requestFullscreen|process\.exit/);
  });
});

describe('ads on a screen', () => {
  const drawn = async () => { await vi.waitFor(async () => { await pass(1); expect(document.querySelector('.ad-layer img')).not.toBeNull(); }); await act(async () => { for (const image of document.querySelectorAll('.ad-layer img')) fireEvent.load(image); }); await pass(1); };
  it('show after the reset, stop the map, and go at a touch that does nothing else', async () => {
    reduced = true; mount(venueWith({ ads: [sample('one'), sample('two')] })); await pass(100); await goTo(EXHIBITION);
    await pass(20_000); expect(destination()).toBe(''); await drawn(); expect(screen.getByTestId('ad-layer').hasAttribute('data-covering')).toBe(true);
    expect(mapProps.asleep.at(-1)).toBe(false); await pass(MAP_SETTLE_MS + 10); expect(mapProps.asleep.at(-1)).toBe(true);
    const layer = screen.getByTestId('ad-layer'); fireEvent.pointerDown(layer); await pass(0); expect(mapProps.asleep.at(-1)).toBe(false); expect(document.querySelector('.ad-layer img')).toBeNull();
    fireEvent.pointerUp(layer); fireEvent.click(layer); await pass(0); expect(screen.queryByTestId('ad-layer')).toBeNull(); expect(within(document.body).queryByTestId('room-details')).toBeNull();
  });
  it('a key wakes without reaching the page', async () => {
    mount(venueWith({ ads: [sample('one')] })); await pass(100); await pass(20_000); await drawn(); const seen = vi.fn(); document.addEventListener('keydown', seen);
    fireEvent.keyDown(document.activeElement!, { key: 'Enter' }); await pass(0); expect(document.querySelector('.ad-layer img')).toBeNull(); fireEvent.keyUp(document.body, { key: 'Enter' }); await pass(0);
    expect(seen).not.toHaveBeenCalled(); expect(screen.queryByTestId('ad-layer')).toBeNull(); expect(document.activeElement).toBe(document.querySelector('.skip-link')); document.removeEventListener('keydown', seen);
  });
  it('do not show when they are switched off', async () => {
    mount(venueWith({ ads: [sample('one')] }, { adsEnabled: false })); await pass(100); fireEvent.click(screen.getByTestId('language-toggle')); await pass(25_000); expect(document.documentElement.lang).toBe('en'); expect(screen.queryByTestId('ad-layer')).toBeNull();
  });
});

describe('a visitor page', () => {
  it('never resets and never shows ads', async () => {
    window.history.replaceState(null, '', '/r'); reduced = true; mount(venueWith({ ads: [sample('one')] })); await pass(100); await goTo(EXHIBITION); await pass(10 * 60_000);
    expect(destination()).toBe(EXHIBITION); expect(screen.queryByTestId('ad-layer')).toBeNull(); expect(screen.queryByTestId('idle-notice')).toBeNull();
  });
});
