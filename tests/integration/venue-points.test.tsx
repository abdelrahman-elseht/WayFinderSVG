// @vitest-environment jsdom
// Points without a block in the visitor app (T204 to T206), on the whole app with real floor data and test points: search on every floor, the selects,
// the small card, routes to and from a point, and a screen that starts at its own point.
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FloorBundle } from '@wayfinding/map-engine';
import { WayfindingApp } from '../../apps/web/components/WayfindingApp';
import { VenueProvider } from '../../apps/web/components/venue/VenueProvider';
import { a11yStore } from '../../apps/web/components/a11y/a11y-store';
import { emptyVenue, publicVenue, type VenuePoint, type VenueResponse } from '../../apps/web/lib/venue';
import { testPoint, testSpots } from '../fixtures/venue-points';
import floor from '../../data/buildings/B03/GF.json';
import graph from '../../data/buildings/B03/GF.graph.json';
import content from '../../content/B03/GF.json';
import firstFloor from '../../data/buildings/B03/01.json';
import firstGraph from '../../data/buildings/B03/01.graph.json';
import firstContent from '../../content/B03/01.json';
import { openPlaces, shownFloor } from '../fixtures/main-screen';

type MapProps = { floor: { id: string }; points?: { id: string }[]; route: [number, number][]; onSelect: (id: string) => void };
const browser = vi.hoisted(() => ({ map: {} as MapProps }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }) }));
vi.mock('next/dynamic', () => ({ default: () => (props: MapProps) => { browser.map = props; return <div data-testid="floor-map-stub" />; } }));
(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const bundles = [{ floorData: floor, graph, contents: content }, { floorData: firstFloor, graph: firstGraph, contents: firstContent }] as unknown as FloorBundle[];
const [ground, first] = bundles;
const [g1, g2, g3] = testSpots(ground, 3); const [f1] = testSpots(first, 1);
const points: VenuePoint[] = [
  testPoint(ground, 'atm', g1, { facility: 'atm', name: { en: 'ATM lobby iBANK', ar: 'صراف البهو' } }),
  testPoint(ground, 'sticker', g2, { qr: true }),
  testPoint(ground, 'screen', g3, { screenId: 'qa' }),
  testPoint(first, 'exit', f1, { facility: 'exit' }),
];
beforeEach(() => {
  a11yStore._resetForTests();
  vi.stubGlobal('requestAnimationFrame', () => 1); vi.stubGlobal('cancelAnimationFrame', () => {}); vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
});
afterEach(() => { cleanup(); a11yStore._resetForTests(); vi.unstubAllGlobals(); window.history.replaceState(null, '', '/'); });

function mount(address = '/', shown = points) {
  window.history.replaceState(null, '', address);
  const initial: VenueResponse = { revision: 'r', build: 'dev', floors: { GF: '', '01': '', '02': '' }, kioskSettings: '', venue: publicVenue({ ...emptyVenue(), points: shown }) };
  return render(<VenueProvider initial={initial}><WayfindingApp floorBundles={bundles} audioService={{ speak: vi.fn(), stop: vi.fn(), setMuted: vi.fn(), isSupported: () => true }} /></VenueProvider>);
}
const options = (id: string) => [...(screen.getByTestId(id) as HTMLSelectElement).options].map(option => option.value).filter(value => value.startsWith('point:'));
const choose = (id: string, value: string) => fireEvent.change(screen.getByTestId(id), { target: { value } });
const browse = openPlaces;
const search = (text: string) => fireEvent.change(document.getElementById('room-search')!, { target: { value: text } });
const listed = () => [...screen.getByTestId('room-directory').querySelectorAll('[data-room-id]')] as HTMLElement[];
const last = <T,>(items: T[]) => items[items.length - 1];

describe('points in lists and search', () => {
  it('offers facilities in both selects and on the map, never a bare QR sticker or a screen', () => {
    mount();
    expect(options('destination-select')).toEqual(['point:atm', 'point:exit']); expect(options('start-select')).toEqual(['point:atm', 'point:exit']);
    expect(browser.map.points?.map(point => point.id)).toEqual(['point:atm']);
  });
  it('shows a name exactly as staff typed it', () => {
    mount(); browse(); search('ibank');
    expect(within(listed()[0]).getByText('ATM lobby iBANK')).toBeTruthy(); expect(listed()[0].textContent).toContain('Ground Floor');
  });
  it('lists and searches every floor, the floor on display first, each tile naming its floor', async () => {
    mount(); browse();
    for (const id of ['B03-GF-G-05', 'point:atm', 'point:exit']) expect(listed().map(item => item.dataset.roomId)).toContain(id);
    expect(listed().every(item => /, (Ground|First) Floor/.test(item.textContent!))).toBe(true);
    search('toilet');
    expect(listed().some(item => item.dataset.roomId!.startsWith('B03-01-') && item.textContent!.includes('First Floor'))).toBe(true);
    search('TEST exit'); expect(listed().map(item => item.dataset.roomId)).toEqual(['point:exit']);
    fireEvent.click(listed()[0]);
    await waitFor(() => expect(screen.getByTestId('point-details').textContent).toContain('First Floor'));
    expect(shownFloor()).toBe('01');
  });
  it('is the app as it was without points', () => { mount('/', []); expect(options('destination-select')).toEqual([]); expect(browser.map.points).toEqual([]); });
});

describe('routes with a point', () => {
  it('goes to a point from its card, on the same floor', async () => {
    mount(); act(() => browser.map.onSelect('point:atm'));
    fireEvent.click(await within(await screen.findByTestId('point-details')).findByRole('button', { name: 'Go there' }));
    await waitFor(() => expect(screen.getByTestId('route-status').className).toContain('ok'));
    expect(last(browser.map.route)).toEqual(points[0].point);
  });
  it('starts at a point and goes to a room, then the same route again starts at the default place', async () => {
    mount(); choose('start-select', 'point:atm'); choose('destination-select', 'B03-GF-G-05');
    await waitFor(() => expect(screen.getByTestId('route-status').className).toContain('ok'));
    expect(browser.map.route[0]).toEqual(points[0].point);
    choose('start-select', ''); fireEvent.click(screen.getByTestId('route-go'));
    await waitFor(() => expect(screen.getByTestId('route-status').className).toContain('ok'));
    expect(browser.map.route[0]).not.toEqual(points[0].point);
  });
  it('goes between floors after the lift or escalator is chosen', async () => {
    mount(); choose('destination-select', 'point:exit');
    fireEvent.click((await within(await screen.findByRole('dialog')).findAllByRole('button')).find(button => /escalator/i.test(button.textContent!))!);
    await waitFor(() => expect(screen.getByTestId('route-status').className).toContain('ok'));
    await waitFor(() => expect(browser.map.floor.id).toBe('01'));
    expect(last(browser.map.route)).toEqual(points[3].point);
  });
});

describe('a screen with a point of its own', () => {
  it('starts there, also after a reset, and drops the "not your location" note', async () => {
    mount('/?screen=qa');
    const start = screen.getByTestId('start-select') as HTMLSelectElement;
    expect(start.options[0].textContent).toContain('TEST screen'); expect(screen.queryByTestId('kiosk-status')).toBeNull();
    choose('start-select', 'B03-GF-G-05'); fireEvent.click(screen.getByTestId('reset-kiosk')); expect(start.value).toBe('');
    choose('destination-select', 'B03-GF-G-05');
    await waitFor(() => expect(screen.getByTestId('route-status').className).toContain('ok'));
    expect(browser.map.route[0]).toEqual(points[2].point);
  });
  it('keeps the entrance for a screen nobody has placed', () => {
    mount('/?screen=other'); expect((screen.getByTestId('start-select') as HTMLSelectElement).options[0].textContent).toContain('Main Entrance');
  });
});
