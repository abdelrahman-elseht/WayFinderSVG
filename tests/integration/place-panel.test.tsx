// @vitest-environment jsdom
// Ownership: the place panel (components/search/): the floor dropdown, the category tabs, places grouped by floor, search across floors,
// a category with children, thumbnails, and the route form behind "Start: … · Change".
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { FloorBundle, Room, RoomContent } from '@wayfinding/map-engine';
import { WayfindingApp } from '../../apps/web/components/WayfindingApp';
import { PlaceList } from '../../apps/web/components/search/PlaceList';
import { PlaceThumb } from '../../apps/web/components/search/PlaceThumb';
import { listedRooms } from '../../apps/web/lib/listing-visibility';
import { a11yStore } from '../../apps/web/components/a11y/a11y-store';
import firstFloor from '../../data/buildings/B03/01.json';
import firstGraph from '../../data/buildings/B03/01.graph.json';
import firstContent from '../../content/B03/01.json';
import floor from '../../data/buildings/B03/GF.json';
import graph from '../../data/buildings/B03/GF.graph.json';
import content from '../../content/B03/GF.json';
import { chooseFloor, otherLanguage, shownFloor } from '../fixtures/main-screen';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock('next/dynamic', () => ({ default: () => () => <div /> }));
beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); a11yStore.set({ lowReach: false }); });

const bundles = [{ floorData: floor, graph, contents: content }, { floorData: firstFloor, graph: firstGraph, contents: firstContent }] as unknown as FloorBundle[];
const mount = () => render(<WayfindingApp floorData={bundles[0].floorData} graph={bundles[0].graph} contents={bundles[0].contents as RoomContent[]} floorBundles={bundles}
  floorOptions={bundles.map(bundle => bundle.floorData.floor)} audioService={{ speak: vi.fn(), stop: vi.fn(), setMuted: vi.fn(), isSupported: () => true }} />);
const panel = () => document.getElementById('directory')!;
const open = async () => { await act(async () => { fireEvent.click(screen.getByTestId('search-open')); }); };
const tabs = () => within(panel()).queryAllByRole('tab');
const ids = (root: ParentNode) => [...root.querySelectorAll('[data-room-id]')].map(item => item.getAttribute('data-room-id')!);
const listed = (index: number) => (listedRooms(bundles[index].floorData.rooms.filter((room: Room) => room.public)) as Room[]).map(room => room.id);
const everywhere = () => bundles.flatMap((_, index) => listed(index)).sort();
const results = () => panel().querySelector<HTMLElement>('[data-testid="room-directory"]')!;
const chosen = () => tabs().find(tab => tab.getAttribute('aria-selected') === 'true')!;
const body = (id = chosen().getAttribute('data-category')!) => results().querySelector<HTMLElement>(`.cat-panel[data-category="${id}"]`)!;
const name = (tab: Element) => tab.querySelector('.cat-name')!.textContent;
const floorButton = () => screen.getByTestId('panel-floor');
const floorList = () => within(panel()).queryByRole('listbox');
const pickFloor = (id: string) => { fireEvent.click(floorButton()); fireEvent.click(floorList()!.querySelector(`[data-floor="${id}"]`)!); };
const headings = () => [...body().querySelectorAll('.place-floor')].map(item => item.textContent);

describe('categories and places', () => {
  it('lists every listed place of every floor exactly once', async () => {
    mount(); await open();
    expect(ids(results()).sort()).toEqual(everywhere());
  });
  it('chooses the first category on opening and shows its places and thumbnails only', async () => {
    mount(); await open();
    expect(chosen()).toBe(tabs()[0]); expect(chosen().getAttribute('data-category')).toBe('laboratory');
    const only = () => { for (const tab of tabs()) { const box = body(tab.getAttribute('data-category')!); expect(box.hidden).toBe(tab !== chosen()); expect(box.querySelectorAll('.place-thumb').length).toBe(tab === chosen() ? ids(box).length : 0); } };
    only(); fireEvent.click(tabs()[1]); expect(chosen()).toBe(tabs()[1]); only();
  });
  it('groups all floors under their names, the floor the visitor stands on first, and names the floor in every tile', async () => {
    mount(); await open();
    expect(headings()).toEqual(['Ground Floor', 'First Floor']);
    for (const tile of body().querySelectorAll('[data-room-id]')) expect(tile.textContent).toMatch(/, (Ground|First) Floor/);
  });
  it('moves with the arrows, Home and End, with one tab in the Tab order, in both directions of reading', async () => {
    mount(); await open(); const press = (key: string) => fireEvent.keyDown(chosen(), { key });
    press('ArrowRight'); expect(chosen()).toBe(tabs()[1]); expect(document.activeElement).toBe(tabs()[1]);
    expect(tabs().map(tab => tab.tabIndex)).toEqual(tabs().map(tab => tab === chosen() ? 0 : -1));
    press('ArrowLeft'); press('ArrowLeft'); expect(chosen()).toBe(tabs().at(-1));
    press('Home'); expect(chosen()).toBe(tabs()[0]); press('End'); expect(chosen()).toBe(tabs().at(-1));
    press('Home'); fireEvent.click(otherLanguage()); press('ArrowLeft'); expect(chosen()).toBe(tabs()[1]); expect(tabs().map(name)).toContain('المعامل');
  });
});

describe('the floor choice in the search field', () => {
  it('starts on all floors and lists them first', async () => {
    mount(); await open(); expect(floorButton().textContent).toContain('All floors'); expect(floorList()).toBeNull();
    fireEvent.click(floorButton());
    expect(within(floorList()!).getAllByRole('option').map(item => item.textContent)).toEqual(['All floors', 'Ground Floor', 'First Floor']);
    expect(document.activeElement?.getAttribute('aria-selected')).toBe('true');
  });
  it('filters the list without changing the map floor, and drops the headings', async () => {
    mount(); await open(); const map = shownFloor();
    pickFloor('01'); expect(floorList()).toBeNull(); expect(document.activeElement).toBe(floorButton());
    expect(ids(results()).sort()).toEqual([...listed(1)].sort()); expect(headings()).toEqual([]); expect(shownFloor()).toBe(map);
    expect(body().querySelector('[data-room-id] .sr-only')).toBeNull();
  });
  it('is worked by keys, and Escape closes the list alone', async () => {
    mount(); await open(); fireEvent.keyDown(floorButton(), { key: 'ArrowDown' });
    const press = (key: string) => fireEvent.keyDown(document.activeElement!, { key });
    press('ArrowDown'); press('ArrowDown'); press('Enter'); expect(floorButton().textContent).toContain('First Floor');
    fireEvent.click(floorButton()); press('End'); expect(document.activeElement?.textContent).toBe('First Floor'); press('Home'); expect(document.activeElement?.textContent).toBe('All floors');
    press('Escape'); expect(floorList()).toBeNull(); expect(document.activeElement).toBe(floorButton()); expect(floorButton().textContent).toContain('First Floor');
    expect(screen.getByTestId('room-directory')).toBeTruthy(); expect(document.querySelector('.search-layer')!.hasAttribute('data-open')).toBe(true);
  });
  it('keeps the category on another floor that has it, and starts over on all floors when opened again', async () => {
    mount(); await open(); fireEvent.click(tabs()[1]); const wanted = name(chosen());
    pickFloor('01'); expect(name(chosen())).toBe(wanted);
    await act(async () => { fireEvent.click(screen.getByTestId('search-close')); }); await open();
    expect(chosen()).toBe(tabs()[0]); expect(floorButton().textContent).toContain('All floors');
  });
});

describe('search', () => {
  it('replaces the rows with one list from all floors, this floor first, each with its floor, and brings them back', async () => {
    mount(); await open(); fireEvent.click(tabs()[1]);
    const box = document.getElementById('room-search') as HTMLInputElement;
    expect(box.placeholder).toBe('Where would you like to go?');
    fireEvent.change(box, { target: { value: 'room' } });
    expect(tabs()).toEqual([]);
    const found = [...panel().querySelectorAll<HTMLElement>('[data-testid="room-directory"] [data-room-id]')];
    const floors = found.map(item => item.dataset.roomId!.split('-')[1]);
    expect(new Set(floors).size).toBeGreaterThan(1); expect(floors.slice(0, floors.lastIndexOf('GF') + 1).every(floor => floor === 'GF')).toBe(true);
    expect(found[0].textContent).toContain('Ground Floor'); expect(found[0].querySelector('.place-thumb')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(chosen()).toBe(tabs()[1]);
  });
  it('finds the places of a category typed by name, in either language', async () => {
    mount(); await open(); const box = document.getElementById('room-search')!;
    for (const [query, id] of [['labs', 'B03-GF-G-43'], ['المعامل', 'B03-GF-G-43']]) {
      fireEvent.change(box, { target: { value: query } }); expect(ids(panel()), query).toContain(id);
    }
  });
});

describe('planning a route', () => {
  it('opens from the start line with the form and accessible switch, and goes back', async () => {
    mount(); await open();
    expect(screen.getByTestId('start-line').textContent).toContain('Main Entrance');
    fireEvent.click(screen.getByTestId('start-change'));
    for (const id of ['start-select', 'destination-select']) expect(within(panel()).getByTestId(id)).toBeTruthy();
    expect(within(panel()).getByRole('checkbox')).toBeTruthy(); expect(within(panel()).queryByTestId('room-directory')).toBeNull();
    fireEvent.click(screen.getByTestId('panel-back')); expect(within(panel()).getByTestId('room-directory')).toBeTruthy();
  });
});

describe('a category with its own categories', () => {
  it('shows them as one row of buttons above the places, "All" first', () => {
    const node = { id: 'shops', name: { en: 'Shops', ar: 'المحلات' }, places: [{ id: 'a' }, { id: 'b' }], children: [{ id: 'sport', name: { en: 'Sportswear', ar: 'ملابس رياضية' }, places: [{ id: 'b' }] }] };
    render(<PlaceList language="en" shown node={node} group={places => [{ id: 'all', name: null, places }]} row={(item: { id: string }) => <button key={item.id} type="button" data-room-id={item.id}>{item.id}</button>} />);
    const group = screen.getByRole('group', { name: 'Shops' });
    expect(within(group).getAllByRole('button').map(button => button.textContent)).toEqual(['All', 'Sportswear']);
    fireEvent.click(within(group).getByRole('button', { name: 'Sportswear' })); expect(ids(document.body)).toEqual(['b']);
    fireEvent.click(within(group).getByRole('button', { name: 'All' })); expect(ids(document.body)).toEqual(['a', 'b']);
  });
});

describe('a place thumbnail', () => {
  const rooms = bundles[0].floorData.rooms; const outlined = rooms.find(room => room.polygon)!;
  const content = { image: '/photo.webp' } as RoomContent; const logo = { status: 'open' as const, logo: '/logo.webp', drawing: { name: outlined.name, category: outlined.category } };
  const thumb = (place: object, data?: RoomContent) => render(<PlaceThumb place={{ ...outlined, ...place }} content={data} floorRooms={rooms} />).container;
  it('is the photo, else the logo, else the piece of drawing with the room marked, else a dot; never an icon', () => {
    expect(thumb({ place: logo }, content).querySelector('img')!.getAttribute('src')).toBe('/photo.webp'); cleanup();
    expect(thumb({ place: logo }).querySelector('img')!.getAttribute('src')).toBe('/logo.webp'); cleanup();
    const map = thumb({}); expect(map.querySelectorAll('polygon[data-self]')).toHaveLength(1); expect(map.querySelector('svg')!.getAttribute('aria-hidden')).toBe('true'); cleanup();
    expect(thumb({ id: 'point', polygon: null }).querySelectorAll('circle')).toHaveLength(1);
  });
  it('falls to the drawing when the photo does not load', () => {
    const box = thumb({}, content); fireEvent.error(box.querySelector('img')!); expect(box.querySelector('svg.thumb-map')).toBeTruthy();
  });
});
