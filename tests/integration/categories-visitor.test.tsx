// @vitest-environment jsdom
// Ownership: a published category list (D163) through the real WayfindingApp (GF data, map stubbed): the panel's order and second row, one place in two
// categories, search by a staff name in both languages, and the Low reach choices. Names are invented.
import React from 'react';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FloorBundle, RoomContent } from '@wayfinding/map-engine';
import { validateFloorBundle } from '@wayfinding/map-engine';
import { WayfindingApp } from '../../apps/web/components/WayfindingApp';
import { VenueProvider } from '../../apps/web/components/venue/VenueProvider';
import { a11yStore } from '../../apps/web/components/a11y/a11y-store';
import { emptyVenue, publicVenue, type VenueCategory, type VenueResponse } from '../../apps/web/lib/venue';
import gf from '../../data/buildings/B03/GF.json'; import gfGraph from '../../data/buildings/B03/GF.graph.json'; import gfContent from '../../content/B03/GF.json';
import { openPlaces, otherLanguage } from '../fixtures/main-screen';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }) }));
vi.mock('next/dynamic', () => ({ default: () => () => <div data-testid="floor-map" /> }));
vi.mock('@react-three/drei', () => ({ Html: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
beforeEach(() => {
  a11yStore._resetForTests();
  vi.stubGlobal('requestAnimationFrame', () => 1); vi.stubGlobal('cancelAnimationFrame', () => {}); vi.stubGlobal('matchMedia', () => ({ matches: false }));
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
});
afterEach(() => { cleanup(); a11yStore._resetForTests(); vi.unstubAllGlobals(); });

const LAB = 'B03-GF-G-43'; const OTHER = 'B03-GF-G-24';
const LIST: VenueCategory[] = [
  { id: 'drums', name: { en: 'Drums', ar: 'طبول' }, places: [LAB], groups: [] },
  { id: 'kites', name: { en: 'Kites', ar: 'طائرات' }, places: [], groups: [{ id: 'string', name: { en: 'String', ar: 'خيوط' }, places: [LAB] }, { id: 'paper', name: { en: 'Paper', ar: 'ورق' }, places: [OTHER] }] },
  { id: 'bare', name: { en: 'Bare', ar: 'خالية' }, places: [], groups: [] },
];
const bundle: FloorBundle = validateFloorBundle(structuredClone(gf), structuredClone(gfGraph), structuredClone(gfContent), { allowUnsafeGeometry: true });
const answer: VenueResponse = { revision: 'r1', build: 'dev', floors: { GF: '', '01': '', '02': '' }, kioskSettings: '', venue: publicVenue({ ...emptyVenue(), categories: LIST }) };
const mount = () => render(<VenueProvider initial={answer}><WayfindingApp floorData={bundle.floorData} graph={bundle.graph} contents={bundle.contents as RoomContent[]} audioService={{ speak: vi.fn(), stop: vi.fn(), setMuted: vi.fn(), isSupported: () => true }} /></VenueProvider>);
const panel = () => document.getElementById('directory')!;
const tabs = () => [...panel().querySelectorAll<HTMLElement>('[role="tab"]')];
const shown = () => panel().querySelector<HTMLElement>('.cat-panel:not([hidden])')!;
const ids = (root: ParentNode) => [...root.querySelectorAll('[data-room-id]')].map(item => item.getAttribute('data-room-id'));
const search = (value: string) => fireEvent.change(document.getElementById('room-search')!, { target: { value } });
const results = () => screen.getByTestId('room-directory');

describe('a published category list', () => {
  it('lists the categories in staff order with their second row, one place in both, and no empty one', () => {
    mount(); openPlaces();
    expect(tabs().map(tab => tab.textContent)).toEqual(['Drums', 'Kites']);
    expect(ids(shown())).toEqual([LAB]); expect(shown().querySelector('.cat-children')).toBeNull();
    fireEvent.click(tabs()[1]);
    expect(ids(shown()).sort()).toEqual([OTHER, LAB].sort());
    const row = [...shown().querySelectorAll<HTMLElement>('.cat-children button')];
    expect(row.map(button => button.textContent)).toEqual(['All', 'String', 'Paper']);
    fireEvent.click(row[2]); expect(ids(shown())).toEqual([OTHER]);
  });
  it('finds places by a new name in English and in Arabic', () => {
    mount(); openPlaces(); search('Drum'); expect(ids(results())).toContain(LAB);
    fireEvent.click(otherLanguage()); search('خيوط'); expect(ids(results())).toContain(LAB); expect(ids(results())).not.toContain(OTHER);
  });
  it('gives Low reach the same tree as its choices', async () => {
    mount(); await act(async () => { fireEvent.click(screen.getByTestId('low-reach-toggle')); });
    const strip = screen.getByTestId('low-reach-strip'); const list = () => ids(screen.getByTestId('lr-room-list'));
    const names = () => [...strip.querySelectorAll('.lr-browse [role="tab"]')].map(tab => tab.textContent);
    expect(names()).toEqual(['All', 'Drums', 'Kites']);
    fireEvent.click(within(strip).getByRole('tab', { name: 'Kites' }));
    const row = () => [...within(strip).getByTestId('lr-subcategories').querySelectorAll<HTMLElement>('[data-category]')];
    expect(row().map(button => button.textContent)).toEqual(['All', 'String', 'Paper']);
    expect(list().sort()).toEqual([OTHER, LAB].sort());
    fireEvent.click(row()[2]); expect(list()).toEqual([OTHER]);
    fireEvent.click(within(strip).getByTestId('lr-category-back')); expect(names()).toEqual(['All', 'Drums', 'Kites']); expect(list().length).toBeGreaterThan(2);
  });
});
