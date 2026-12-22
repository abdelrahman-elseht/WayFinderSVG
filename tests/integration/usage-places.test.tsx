// @vitest-environment jsdom
// What the whole app sends to /api/events for places and quick buttons (T603, feature 5): a point goes by its published id, the only id the endpoint
// knows, and one press of a quick button is one count of its type. Test points only.
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FloorBundle } from '@wayfinding/map-engine';
import { WayfindingApp } from '../../apps/web/components/WayfindingApp';
import { VenueProvider } from '../../apps/web/components/venue/VenueProvider';
import { a11yStore } from '../../apps/web/components/a11y/a11y-store';
import { resetTracking, SEND_AFTER_MS } from '../../apps/web/lib/track';
import { emptyVenue, publicVenue, type VenueResponse } from '../../apps/web/lib/venue';
import { testPoint, testSpots } from '../fixtures/venue-points';
import floor from '../../data/buildings/B03/GF.json';
import graph from '../../data/buildings/B03/GF.graph.json';
import content from '../../content/B03/GF.json';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }) }));
vi.mock('next/dynamic', () => ({ default: () => () => <div data-testid="floor-map-stub" /> }));
(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ground = { floorData: floor, graph, contents: content } as unknown as FloorBundle;
const [spot] = testSpots(ground, 1);
const atm = testPoint(ground, 'atm1', spot, { facility: 'atm', name: { en: 'ATM lobby iBANK', ar: 'صراف البهو' } });
let sent: { type: string; item: string; source: string }[] = [];
beforeEach(() => {
  sent = []; resetTracking(); a11yStore._resetForTests();
  vi.stubGlobal('requestAnimationFrame', () => 1); vi.stubGlobal('cancelAnimationFrame', () => {}); vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (String(url) === '/api/events') { sent.push(...JSON.parse(init!.body as string).events); return new Response(null, { status: 204 }); }
    throw new Error('no network');
  }));
  window.history.replaceState(null, '', '/?screen=qa');
  const venue = publicVenue({ ...emptyVenue(), points: [atm] });
  const initial: VenueResponse = { revision: 'r', build: 'dev', floors: { GF: '', '01': '', '02': '' }, kioskSettings: '', venue };
  render(<VenueProvider initial={initial}><WayfindingApp floorBundles={[ground]} audioService={{ speak: vi.fn(), stop: vi.fn(), setMuted: vi.fn(), isSupported: () => true }} /></VenueProvider>);
});
afterEach(() => { cleanup(); resetTracking(); a11yStore._resetForTests(); vi.unstubAllGlobals(); window.history.replaceState(null, '', '/'); });

const counts = async () => { await act(async () => { await new Promise(resolve => setTimeout(resolve, SEND_AFTER_MS + 100)); }); return sent.filter(event => event.type !== 'session').map(event => `${event.type}|${event.item}|${event.source}`); };

describe('usage counts of places', () => {
  it('sends a searched and a chosen point by its published id', async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Browse' }));
    fireEvent.change(document.getElementById('room-search')!, { target: { value: 'iBANK' } });
    fireEvent.click(screen.getByTestId('room-directory').querySelector('[data-room-id]')!);
    fireEvent.click(screen.getByRole('button', { name: 'Navigate' }));
    fireEvent.change(screen.getByTestId('destination-select'), { target: { value: 'point:atm1' } });
    expect(await counts()).toEqual(['place-from-search|atm1|screen', 'route-start|atm1|screen']);
  }, 30_000);
  it('counts one press of a quick button once, by its type', async () => {
    fireEvent.click(screen.getAllByTestId('quick-atm')[0]);
    await waitFor(() => expect((screen.getByTestId('destination-select') as HTMLSelectElement).value).toBe('point:atm1'));
    expect(await counts()).toEqual(expect.arrayContaining(['facility|atm|screen', 'route-start|atm1|screen'])); expect(sent.filter(event => event.type === 'facility')).toHaveLength(1);
  }, 30_000);
  it('counts a two-type button when the type is chosen, not when it asks', async () => {
    fireEvent.click(screen.getAllByTestId('quick-toilets')[0]);
    expect(await counts()).toEqual([]);
    fireEvent.click(screen.getAllByTestId('quick-type-toilet-men')[0]);
    expect((await counts()).filter(line => line.startsWith('facility'))).toEqual(['facility|toilet-men|screen']);
  }, 30_000);
});
