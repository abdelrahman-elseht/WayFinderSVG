// @vitest-environment jsdom
// D168: a quick button goes to the floor on the screen; when that floor has none of the chosen type it asks first, and starts nothing until a choice. Exits are never asked about.
import React from 'react';
import { readFileSync } from 'node:fs';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FloorBundle, RoomContent } from '@wayfinding/map-engine';
import { validateFloorBundle } from '@wayfinding/map-engine';
import { WayfindingApp } from '../../apps/web/components/WayfindingApp';
import { VenueProvider } from '../../apps/web/components/venue/VenueProvider';
import { a11yStore } from '../../apps/web/components/a11y/a11y-store';
import { multiFloorNavigation } from '../../apps/web/lib/multi-floor-navigation';
import { emptyVenue, publicVenue, type VenueResponse } from '../../apps/web/lib/venue';
import { otherLanguage } from '../fixtures/main-screen';
import gf from '../../data/buildings/B03/GF.json'; import gfGraph from '../../data/buildings/B03/GF.graph.json'; import gfContent from '../../content/B03/GF.json';
import first from '../../data/buildings/B03/01.json'; import firstGraph from '../../data/buildings/B03/01.graph.json'; import firstContent from '../../content/B03/01.json';
import second from '../../data/buildings/B03/02.json'; import secondGraph from '../../data/buildings/B03/02.graph.json'; import secondContent from '../../content/B03/02.json';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }) }));
vi.mock('next/dynamic', () => ({ default: () => () => <div /> }));
afterEach(() => { cleanup(); a11yStore._resetForTests(); vi.unstubAllGlobals(); });

// Test tags on real rooms: men's toilets on all floors, or without the Second Floor; women's toilet on Ground only; one exit on Ground.
// With `slow` the Second Floor's graph is fetched when it is chosen, and arrives when the returned function is called.
function mount({ upstairs = true, slow = false } = {}) {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal('requestAnimationFrame', () => 1); vi.stubGlobal('cancelAnimationFrame', () => {});
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  const bundles: FloorBundle[] = ([[gf, gfGraph, gfContent], [first, firstGraph, firstContent], [second, secondGraph, secondContent]] as const)
    .map(([floor, graph, content], at) => validateFloorBundle(structuredClone(floor), structuredClone(graph), structuredClone(content), { allowUnsafeGeometry: at < 2 }));
  let arrive = () => {};
  vi.stubGlobal('fetch', vi.fn((input: RequestInfo | URL) => String(input).includes('/api/navigation/02') ? new Promise<Response>(resolve => { arrive = () => resolve(new Response(JSON.stringify({ revision: 'r2', bundle: bundles[2] }), { status: 200 })); }) : Promise.resolve(new Response(null, { status: 204 }))));
  const directories = slow ? bundles.map((bundle, at) => ({ floor: bundle.floorData.floor, rooms: bundle.floorData.rooms, kiosks: bundle.floorData.kiosks, navigationDefaults: bundle.floorData.navigationDefaults, revision: `r${at}` })) : undefined;
  const tags: Record<string, string> = { 'B03-GF-G-13': 'toilet-men', 'B03-01-F-24': 'toilet-men', 'B03-GF-G-12': 'toilet-women', 'B03-GF-G-05': 'exit', ...(upstairs ? { 'B03-02-S-07': 'toilet-men' } : {}) };
  const venue = publicVenue({ ...emptyVenue(), roomTags: Object.fromEntries(Object.entries(tags).map(([id, facility]) => [id, { facility }])) as never });
  const initial: VenueResponse = { revision: 'r', build: 'dev', floors: { GF: '', '01': '', '02': '' }, kioskSettings: '', venue };
  render(<VenueProvider initial={initial}><WayfindingApp floorData={bundles[0].floorData} graph={bundles[0].graph} contents={bundles[0].contents as RoomContent[]} floorBundles={slow ? bundles.slice(0, 2) : bundles} floorDirectories={directories}
    routeGraph={multiFloorNavigation(bundles)} floorOptions={bundles.map(bundle => bundle.floorData.floor)}
    audioService={{ speak: vi.fn(), stop: vi.fn(), setMuted: vi.fn(), isSupported: () => true }} /></VenueProvider>);
  return () => act(async () => { arrive(); });
}
const press = async (id: string) => { await act(async () => { fireEvent.click(screen.getAllByTestId(id)[0]); }); };
const toilet = async (type: string) => { await press('quick-toilets'); await press(`quick-type-${type}`); };
const question = () => screen.queryAllByTestId('quick-ask-sentence')[0]?.textContent ?? '';
const choices = () => [...(screen.queryAllByTestId('quick-ask')[0]?.querySelectorAll('.quick-ask-choices button') ?? [])].map(button => button.textContent);
const destination = () => (screen.getByTestId('destination-select') as HTMLSelectElement).value;

describe('quick buttons and the shown floor', () => {
  it('marks the map as moved by the zoom button, and the reset button clears the mark (D174)', async () => {
    mount(); const app = document.querySelector('.wayfinding-app')!;
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Zoom in' })); });
    expect(app.hasAttribute('data-map-moved')).toBe(true);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Reset map view' })); });
    expect(app.hasAttribute('data-map-moved')).toBe(false);
  });
  for (const floor of ['GF', '01', '02']) {
    it(`goes to the toilet of shown floor ${floor}, with no question`, async () => {
      mount(); if (floor !== 'GF') await press(`floor-${floor}`);
      await toilet('toilet-men');
      await waitFor(() => expect(destination()).toContain(`B03-${floor}-`));
      expect(screen.queryByTestId('quick-ask')).toBeNull();
    });
  }
  it('asks with one button when nearest to you and to the floor agree, says it once, in both languages', async () => {
    mount(); await press('floor-01'); await toilet('toilet-women');
    await waitFor(() => expect(question()).toBe('There is no women’s toilet on First Floor.'));
    expect(destination()).toBe(''); expect(screen.queryByTestId('route-card')).toBeNull();
    expect(choices()).toEqual(['Go to the nearest · Ground Floor']);
    expect(screen.getByTestId('live-status').textContent!.split(question()).length).toBe(2);
    fireEvent.click(otherLanguage());
    expect(question()).toBe('لا توجد دورة مياه للسيدات في الدور الأول.');
    await press('quick-ask-choice-0');
    await waitFor(() => expect(destination()).toBe('B03-GF-G-12'));
    expect(screen.queryByTestId('quick-ask')).toBeNull();
  });
  it('offers two buttons when the nearest to you and to the shown floor differ', async () => {
    mount({ upstairs: false }); await press('floor-02'); await toilet('toilet-men');
    await waitFor(() => expect(choices()).toEqual(['Nearest to you · Ground Floor', 'Nearest to Second Floor · First Floor']));
    await press('quick-ask-choice-1');
    const lift = screen.queryByTestId('transition-choice-elevator'); if (lift) await act(async () => { fireEvent.click(lift); });
    await waitFor(() => expect(destination()).toBe('B03-01-F-24'));
  });
  it('gives the focus back on Escape and on close, and drops the question on a floor change and Reset', async () => {
    mount(); await press('floor-01'); await toilet('toilet-women');
    await waitFor(() => expect(screen.getAllByTestId('quick-ask-choice-0')).toContain(document.activeElement));
    await act(async () => { fireEvent.keyDown(document.activeElement!, { key: 'Escape' }); });
    expect(screen.queryByTestId('quick-ask')).toBeNull();
    expect(screen.getAllByTestId('quick-toilets')).toContain(document.activeElement);
    await toilet('toilet-women'); await waitFor(() => expect(question()).not.toBe(''));
    await press('quick-ask-close'); expect(screen.queryByTestId('quick-ask')).toBeNull();
    for (const away of ['floor-GF', 'reset-kiosk']) {
      await press('floor-01'); await toilet('toilet-women'); await waitFor(() => expect(question()).not.toBe(''));
      await press(away); expect(screen.queryByTestId('quick-ask'), away).toBeNull();
    }
  });
  it('keeps a press made while the chosen floor is still loading, and drops it when the visitor did something else', async () => {
    const arrive = mount({ slow: true }); await press('floor-02'); await toilet('toilet-women');
    expect(question()).toBe(''); expect(destination()).toBe('');
    await arrive();
    await waitFor(() => expect(question()).toBe('There is no women’s toilet on Second Floor.'));
    cleanup();
    const later = mount({ slow: true }); await press('floor-02'); await toilet('toilet-women');
    await act(async () => { fireEvent.change(screen.getByTestId('destination-select'), { target: { value: 'B03-GF-G-05' } }); });
    await later(); await act(async () => { await new Promise(done => setTimeout(done, 50)); });
    expect(question()).toBe(''); expect(destination()).toBe('');
  });
  it('goes straight to the exit from any shown floor', async () => {
    mount(); await press('floor-02'); await press('quick-exit');
    await waitFor(() => expect(destination()).toBe('B03-GF-G-05'));
    expect(screen.queryByTestId('quick-ask')).toBeNull();
  });
});

// A hover that fills like a chosen button, or that stays after a finger's tap, hides which state a button is in.
describe('hover is never the chosen state', () => {
  const outsideHoverMedia = (css: string) => {
    let text = css.replace(/\/\*[\s\S]*?\*\//g, '');
    for (let at = text.indexOf('@media(hover:hover)'); at >= 0; at = text.indexOf('@media(hover:hover)')) {
      let end = text.indexOf('{', at) + 1; for (let depth = 1; depth; end += 1) depth += text[end] === '{' ? 1 : text[end] === '}' ? -1 : 0;
      text = text.slice(0, at) + text.slice(end);
    }
    return text;
  };
  it('applies only to real pointers on the route, floor, quick and category buttons', () => {
    for (const file of ['apps/web/components/route-card/route-card.css', 'apps/web/components/search/search.css']) {
      const loose = outsideHoverMedia(readFileSync(file, 'utf8')).match(/[^{}]*(route-main-button|route-side|floor-choice|quick-button|cat-tab|floor-drop|directory-room)[^{}]*:hover[^{}]*\{/g) ?? [];
      expect(loose.filter(rule => !rule.includes('lr-toggle')), file).toEqual([]);
    }
  });
  it('never uses the chosen fill for a toggle under the pointer', () => {
    const css = readFileSync('apps/web/components/search/search.css', 'utf8') + readFileSync('apps/web/components/route-card/route-card.css', 'utf8');
    expect(css).not.toMatch(/(floor-choice|cat-tab|route-side|quick-button)[^{}]*:hover[^{}]*\{background:var\(--sel/);
  });
});
