// @vitest-environment jsdom
// Ownership: a CMS shop through the real WayfindingApp (GF data, map stubbed): lists, card, destination select, keyboard search and Low reach, in both languages. Names are samples.
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FloorBundle, RoomContent } from '@wayfinding/map-engine';
import { validateFloorBundle } from '@wayfinding/map-engine';
import { WayfindingApp } from '../../apps/web/components/WayfindingApp';
import { VenueProvider } from '../../apps/web/components/venue/VenueProvider';
import { a11yStore } from '../../apps/web/components/a11y/a11y-store';
import { emptyVenue, publicVenue, type VenuePlace, type VenueResponse } from '../../apps/web/lib/venue';
import gf from '../../data/buildings/B03/GF.json'; import gfGraph from '../../data/buildings/B03/GF.graph.json'; import gfContent from '../../content/B03/GF.json';
import { openPlaces } from '../fixtures/main-screen';

type MapProps = { onSelect: (id: string) => void; rooms: { id: string }[] };
const browser = vi.hoisted(() => ({ map: {} as MapProps }));
const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('next/dynamic', () => ({ default: () => (props: MapProps) => { browser.map = props; return <div data-testid="floor-map" />; } }));
vi.mock('@react-three/drei', () => ({ Html: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
beforeEach(() => {
  a11yStore._resetForTests();
  vi.stubGlobal('requestAnimationFrame', () => 1); vi.stubGlobal('cancelAnimationFrame', () => {}); vi.stubGlobal('matchMedia', () => ({ matches: false }));
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
});
afterEach(() => { cleanup(); a11yStore._resetForTests(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const LAB = 'B03-GF-G-43'; const OTHER = 'B03-GF-G-24'; const LOGO = `/api/media/${'c'.repeat(64)}.webp`;
const shop = (patch: Partial<VenuePlace> = {}): VenuePlace => ({ roomId: LAB, floorId: 'GF', name: { en: 'SAMPLE Store', ar: 'محل تجريبي' }, category: 'public', logo: LOGO, description: { en: '', ar: '' }, photo: null, status: 'open', ...patch });
const answer = (places: VenuePlace[], revision = 'r1'): VenueResponse => ({ revision, build: 'dev', floors: { GF: '', '01': '', '02': '' }, kioskSettings: '', venue: publicVenue({ ...emptyVenue(), places }) });
const bundle: FloorBundle = validateFloorBundle(structuredClone(gf), structuredClone(gfGraph), structuredClone(gfContent), { allowUnsafeGeometry: true });
const speak = vi.fn();
const app = (places: VenuePlace[], revision?: string) => <VenueProvider initial={answer(places, revision)}><WayfindingApp floorData={bundle.floorData} graph={bundle.graph} contents={bundle.contents as RoomContent[]} audioService={{ speak, stop: vi.fn(), setMuted: vi.fn(), isSupported: () => true }} /></VenueProvider>;
const row = (id = LAB) => screen.getByTestId('room-directory').querySelector<HTMLElement>(`[data-room-id="${id}"]`);
const browse = () => openPlaces();
/** The shop's own category tab: only the shown category draws its thumbnails. */
const showShops = () => { browse(); fireEvent.click(document.querySelector('[role="tab"][data-category="public"]')!); };
const option = (id = LAB) => [...(screen.getByTestId('destination-select') as HTMLSelectElement).options].find(item => item.value === id);

describe('a CMS shop in the visitor app', () => {
  it('shows its name as typed and its logo in the list, the card and aloud, and can be a destination', async () => {
    render(app([shop()])); showShops();
    expect(row()!.textContent).toContain('SAMPLE Store'); expect(within(row()!).getByTestId('place-logo').querySelector('img')!.getAttribute('src')).toBe(LOGO);
    expect(within(row(OTHER)!).queryByTestId('place-logo')).toBeNull();
    fireEvent.click(row()!);
    const card = await screen.findByTestId('room-details');
    expect(within(card).getByRole('heading').textContent).toBe('SAMPLE Store'); expect(within(card).getByTestId('place-logo')).toBeTruthy();
    expect(card.textContent).not.toMatch(/verified description/i); expect(speak.mock.lastCall![0]).toMatch(/^SAMPLE Store/);
    fireEvent.click(within(card).getByRole('button', { name: 'Go there' }));
    expect((screen.getByTestId('destination-select') as HTMLSelectElement).value).toBe(LAB);
  });
  it('drops the picture when the logo file does not load, with no icon tile in its place', () => {
    render(app([shop()])); showShops(); fireEvent.error(within(row()!).getByTestId('place-logo').querySelector('img')!);
    expect(within(row()!).queryByTestId('place-logo')).toBeNull(); expect(row()!.querySelector('.room-symbol,img')).toBeNull(); expect(row()!.querySelector('svg.thumb-map')).toBeTruthy(); expect(row()!.textContent).toContain('SAMPLE');
  });
  it('finds a shop with only an Arabic name, in either language', () => {
    render(app([shop({ name: { en: '', ar: 'محل الورد' } })])); browse();
    fireEvent.change(document.getElementById('room-search')!, { target: { value: 'الورد' } }); expect(row()!.textContent).toContain('محل الورد');
  });
  it('does not lead to a shop that has not opened: list, select, card, keyboard search and Low reach', async () => {
    render(app([shop({ status: 'coming-soon' })]));
    expect(option()!.disabled).toBe(true); expect(option()!.textContent).toContain('Coming soon');
    const keys = document.querySelector<HTMLInputElement>('.kb-nav input')!;
    fireEvent.change(keys, { target: { value: 'sample' } });
    const match = document.querySelector<HTMLButtonElement>('.kb-match')!; expect(match.textContent).toBe('SAMPLE Store, G-43, Coming soon');
    fireEvent.click(match); expect((screen.getByTestId('destination-select') as HTMLSelectElement).value).toBe(''); expect(document.body.textContent).toContain('SAMPLE Store. Coming soon');
    browse(); expect(row()!.textContent).toContain('Coming soon'); fireEvent.click(row()!);
    expect((within(await screen.findByTestId('room-details')).getByRole('button', { name: 'Coming soon' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByTestId('low-reach-toggle'));
    const strip = document.querySelector<HTMLElement>('.lr-strip')!; fireEvent.click(within(strip).getByRole('button', { name: 'Close' }));
    expect(strip.querySelector(`[data-room-id="${LAB}"]`)!.textContent).toContain('Coming soon');
  });
  it('keeps an empty block on the map but out of the lists, and a tap on it does nothing', async () => {
    render(app([shop({ status: 'vacant' })])); expect(option()).toBeUndefined();
    await waitFor(() => expect(browser.map.rooms.some(room => room.id === LAB)).toBe(true));
    openPlaces(); expect(row()).toBeNull();
    React.act(() => browser.map.onSelect(LAB)); expect(screen.queryByTestId('room-details')).toBeNull();
  });
  it('gives the drawing name back when the shop is cleared, without a reload', () => {
    const view = render(app([shop()])); browse(); expect(row()!.textContent).toContain('SAMPLE Store');
    view.rerender(app([], 'r2')); expect(row()!.textContent).not.toContain('SAMPLE Store'); expect(row()!.textContent).toMatch(/lab/i);
  });
});
