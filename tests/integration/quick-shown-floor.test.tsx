// @vitest-environment jsdom
// D-academy-3: a quick button goes to the floor on the screen; when that floor has none it asks first, and starts nothing until a choice. The start does not change.
import React from 'react';
import { readFileSync } from 'node:fs';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FloorBundle, RoomContent } from '@wayfinding/map-engine';
import { validateFloorBundle } from '@wayfinding/map-engine';
import { WayfindingApp } from '../../apps/web/components/WayfindingApp';
import { a11yStore } from '../../apps/web/components/a11y/a11y-store';
import { multiFloorNavigation } from '../../apps/web/lib/multi-floor-navigation';
import { otherLanguage } from '../fixtures/main-screen';
import gf from '../../data/buildings/B03/GF.json'; import gfGraph from '../../data/buildings/B03/GF.graph.json'; import gfContent from '../../content/B03/GF.json';
import first from '../../data/buildings/B03/01.json'; import firstGraph from '../../data/buildings/B03/01.graph.json'; import firstContent from '../../content/B03/01.json';
import second from '../../data/buildings/B03/02.json'; import secondGraph from '../../data/buildings/B03/02.graph.json'; import secondContent from '../../content/B03/02.json';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock('next/dynamic', () => ({ default: () => () => <div /> }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

// With `slow` the Second Floor's graph is fetched when it is chosen, and arrives when the returned function is called.
function mount({ hideSecondToilets = false, slow = false } = {}) {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal('requestAnimationFrame', () => 1); vi.stubGlobal('cancelAnimationFrame', () => {});
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  const bundles: FloorBundle[] = ([[gf, gfGraph, gfContent], [first, firstGraph, firstContent], [second, secondGraph, secondContent]] as const)
    .map(([floor, graph, content], at) => validateFloorBundle(structuredClone(floor), structuredClone(graph), structuredClone(content), { allowUnsafeGeometry: at < 2 }));
  // A hidden room is never offered: a name the listing rules hide takes the Second Floor toilets out, for the two-choice question.
  if (hideSecondToilets) for (const room of bundles[2].floorData.rooms) if (['B03-02-S-06', 'B03-02-S-07'].includes(room.id)) room.name = { en: 'Store', ar: 'مخزن' };
  let arrive = () => {};
  if (slow) vi.stubGlobal('fetch', vi.fn((input: RequestInfo | URL) => String(input).includes('/api/navigation/02') ? new Promise<Response>(resolve => { arrive = () => resolve(new Response(JSON.stringify({ revision: 'r2', bundle: bundles[2] }), { status: 200 })); }) : Promise.resolve(new Response(null, { status: 204 }))));
  const directories = slow ? bundles.map((bundle, at) => ({ floor: bundle.floorData.floor, rooms: bundle.floorData.rooms, kiosks: bundle.floorData.kiosks, navigationDefaults: bundle.floorData.navigationDefaults, revision: `r${at}` })) : undefined;
  render(<WayfindingApp floorData={bundles[0].floorData} graph={bundles[0].graph} contents={bundles[0].contents as RoomContent[]} floorBundles={slow ? bundles.slice(0, 2) : bundles} floorDirectories={directories}
    routeGraph={multiFloorNavigation(bundles)} floorOptions={bundles.map(bundle => bundle.floorData.floor)}
    audioService={{ speak: vi.fn(), stop: vi.fn(), setMuted: vi.fn(), isSupported: () => true }} />);
  return () => act(async () => { arrive(); });
}
const press = async (id: string) => { await act(async () => { fireEvent.click(screen.getAllByTestId(id)[0]); }); };
const showFloor = async (id: string) => { await press(`floor-${id}`); };
const question = () => screen.queryAllByTestId('quick-ask-sentence')[0]?.textContent ?? '';
const choices = () => [...(screen.queryAllByTestId('quick-ask')[0]?.querySelectorAll('.quick-ask-choices button') ?? [])].map(button => button.textContent);
const destination = () => (screen.getByTestId('destination-select') as HTMLSelectElement).value;
const start = () => (screen.getByTestId('start-select') as HTMLSelectElement).value;
const chooseLift = async () => { const lift = screen.queryByTestId('way-elevator'); if (lift) await act(async () => { fireEvent.click(lift); }); };
const NONE = 'There is no women’s prayer room on Second Floor.';
const NONE_AR = 'لا يوجد مصلى للسيدات في الدور الثاني.';
const ask = async () => { await showFloor('02'); await press('quick-prayer-women'); await waitFor(() => expect(question()).toBe(NONE)); };
const noRoute = () => { expect(destination()).toBe(''); expect(screen.queryByTestId('route-card')).toBeNull(); expect(screen.queryByTestId('way-choice')).toBeNull(); };

describe('quick buttons and the shown floor', () => {
  it('marks the map as moved by the zoom button, and the reset button clears the mark (D-academy-6)', async () => {
    mount(); const app = document.querySelector('.wayfinding-app')!;
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Zoom in' })); });
    expect(app.hasAttribute('data-map-moved')).toBe(true);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Reset map view' })); });
    expect(app.hasAttribute('data-map-moved')).toBe(false);
  });
  it('has four buttons with every floor listed, named in both languages', () => {
    mount();
    const row = screen.getAllByTestId('quick-places')[0];
    expect([...row.querySelectorAll('button')].map(button => button.textContent)).toEqual(['Men’s toilet', 'Women’s toilet', 'Men’s prayer room', 'Women’s prayer room']);
    fireEvent.click(otherLanguage());
    expect([...row.querySelectorAll('button')].map(button => button.textContent)).toEqual(['حمام رجال', 'حمام سيدات', 'مصلى الرجال', 'مصلى السيدات']);
  });
  for (const [floor, kind] of [['GF', 'toilet-men'], ['01', 'toilet-men'], ['01', 'toilet-women'], ['GF', 'prayer-men'], ['01', 'prayer-women'], ['02', 'toilet-men'], ['02', 'toilet-women']]) {
    it(`goes to the ${kind} of shown floor ${floor}, with no question`, async () => {
      mount(); if (floor !== 'GF') await showFloor(floor);
      await press(`quick-${kind}`);
      await waitFor(() => expect(destination()).toContain(`B03-${floor}-`));
      expect(screen.queryByTestId('quick-ask')).toBeNull(); expect(start()).toBe('');
    });
  }
  it('keeps a press made while the chosen floor is still loading, and drops it when the visitor did something else', async () => {
    const arrive = mount({ slow: true }); await showFloor('02'); await press('quick-prayer-women');
    expect(question()).toBe(''); expect(destination()).toBe('');
    await arrive(); await waitFor(() => expect(question()).toBe(NONE));
    cleanup();
    const later = mount({ slow: true }); await showFloor('02'); await press('quick-prayer-women');
    await act(async () => { fireEvent.change(screen.getByTestId('destination-select'), { target: { value: 'B03-GF-G-05' } }); });
    await later(); await act(async () => { await new Promise(done => setTimeout(done, 50)); });
    expect(question()).toBe('');
  });
  it('asks a man looking at First Floor, then goes down to the men’s prayer room', async () => {
    mount(); await showFloor('01'); await press('quick-prayer-men');
    await waitFor(() => expect(question()).toBe('There is no men’s prayer room on First Floor.'));
    noRoute();
    expect(choices()).toEqual(['Go to the nearest · Ground Floor']);
    await press('quick-ask-choice-0');
    await waitFor(() => expect(destination()).toBe('B03-GF-G-33'));
    expect(screen.queryByTestId('quick-ask')).toBeNull(); expect(start()).toBe('');
  });
  it('asks first with one button, says it once, translates it, and the choice leads to the lift question and a plain route card', async () => {
    mount(); await ask(); noRoute();
    expect(choices()).toEqual(['Go to the nearest · First Floor']);
    const group = screen.getAllByTestId('quick-ask')[0];
    expect(group.getAttribute('role')).toBe('group');
    expect(document.getElementById(group.getAttribute('aria-labelledby')!)!.textContent).toBe(NONE);
    expect(screen.getByTestId('live-status').textContent!.split(NONE).length).toBe(2);
    expect(group.querySelector('[aria-live]')).toBeNull();
    fireEvent.click(otherLanguage());
    expect(question()).toBe(NONE_AR); expect(choices()).toEqual(['اذهب إلى الأقرب · الدور الأول']);
    expect(screen.getAllByTestId('quick-ask-close')[0].getAttribute('aria-label')).toBe('إغلاق السؤال');
    await press('quick-ask-choice-0');
    await waitFor(() => expect(screen.getByTestId('way-choice').textContent).not.toContain('مصلى للسيدات في الدور الثاني'));
    await chooseLift();
    expect(destination()).toBe('B03-01-F-39');
    expect(screen.getByTestId('route-card').textContent).not.toContain('لا يوجد');
    expect(screen.getByTestId('live-status').textContent).not.toContain('لا يوجد');
  });
  it('offers two buttons when the nearest to the visitor and to the shown floor differ', async () => {
    mount({ hideSecondToilets: true }); await showFloor('02'); await press('quick-toilet-men');
    await waitFor(() => expect(question()).toBe('There is no men’s toilet on Second Floor.'));
    noRoute();
    expect(choices()).toEqual(['Nearest to you · Ground Floor', 'Nearest to Second Floor · First Floor']);
    fireEvent.click(otherLanguage());
    expect(choices()).toEqual(['الأقرب إليك · الدور الأرضي', 'الأقرب إلى الدور الثاني · الدور الأول']);
    await press('quick-ask-choice-1');
    await chooseLift();
    await waitFor(() => expect(destination()).toMatch(/^B03-01-F-(24|44)$/));
  });
  it('takes the first button to the visitor’s own floor', async () => {
    mount({ hideSecondToilets: true }); await showFloor('02'); await press('quick-toilet-men');
    await waitFor(() => expect(choices()).toHaveLength(2));
    await press('quick-ask-choice-0');
    await waitFor(() => expect(destination()).toMatch(/^B03-GF-G-(13|42)$/));
  });
  it('takes the focus when opened by keyboard; Escape and the close button give it back to the pressed button', async () => {
    mount(); await ask(); // fireEvent.click has detail 0: a keyboard press
    expect(screen.getAllByTestId('quick-ask-choice-0')).toContain(document.activeElement);
    await act(async () => { fireEvent.keyDown(document.activeElement!, { key: 'Escape' }); });
    expect(screen.queryByTestId('quick-ask')).toBeNull(); noRoute();
    expect(screen.getAllByTestId('quick-prayer-women')).toContain(document.activeElement);
    await press('quick-prayer-women');
    await waitFor(() => expect(question()).toBe(NONE));
    await press('quick-ask-close');
    expect(screen.queryByTestId('quick-ask')).toBeNull();
    expect(screen.getAllByTestId('quick-prayer-women')).toContain(document.activeElement);
  });
  it('closes on a floor change, the search, a chosen place and Reset', async () => {
    mount();
    const gone = () => { expect(screen.queryByTestId('quick-ask')).toBeNull(); expect(screen.getByTestId('live-status').textContent).not.toContain('prayer room on'); };
    await ask(); await showFloor('01'); gone();
    await ask(); await act(async () => { fireEvent.change(screen.getByTestId('destination-select'), { target: { value: 'B03-GF-G-05' } }); }); gone();
    await act(async () => { fireEvent.click(screen.getByTestId('route-end')); });
    await ask(); await press('reset-kiosk'); gone(); noRoute();
    await ask(); await press('search-open'); gone();
    await ask();
    await act(async () => { fireEvent.click([...document.querySelectorAll<HTMLElement>('[data-testid=room-directory] [data-room-id]')][0]); }); gone();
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
