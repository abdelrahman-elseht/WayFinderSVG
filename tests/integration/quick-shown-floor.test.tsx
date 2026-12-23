// @vitest-environment jsdom
// D-academy-3: a quick button searches the floor on the screen first, and says so when the route has to leave it; the start does not change.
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

function mount() {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal('requestAnimationFrame', () => 1); vi.stubGlobal('cancelAnimationFrame', () => {});
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  const bundles: FloorBundle[] = ([[gf, gfGraph, gfContent], [first, firstGraph, firstContent], [second, secondGraph, secondContent]] as const)
    .map(([floor, graph, content], at) => validateFloorBundle(structuredClone(floor), structuredClone(graph), structuredClone(content), { allowUnsafeGeometry: at < 2 }));
  render(<WayfindingApp floorData={bundles[0].floorData} graph={bundles[0].graph} contents={bundles[0].contents as RoomContent[]} floorBundles={bundles}
    routeGraph={multiFloorNavigation(bundles)} floorOptions={bundles.map(bundle => bundle.floorData.floor)}
    audioService={{ speak: vi.fn(), stop: vi.fn(), setMuted: vi.fn(), isSupported: () => true }} />);
}
const press = async (id: string) => { await act(async () => { fireEvent.click(screen.getAllByTestId(id)[0]); }); };
const showFloor = async (id: string) => { await press(`floor-${id}`); };
const notice = () => screen.queryByTestId('quick-notice')?.textContent ?? '';
const destination = () => (screen.getByTestId('destination-select') as HTMLSelectElement).value;
const start = () => (screen.getByTestId('start-select') as HTMLSelectElement).value;
const chooseLift = async () => { const lift = screen.queryByTestId('transition-choice-elevator'); if (lift) await act(async () => { fireEvent.click(lift); }); };
const NONE = 'There is no women’s prayer room on Second Floor. The nearest one is on First Floor.';
const NONE_AR = 'لا يوجد مصلى للسيدات في الدور الثاني. أقرب مصلى في الدور الأول.';

describe('quick buttons and the shown floor', () => {
  it('has four buttons with every floor listed, named in both languages', () => {
    mount();
    const row = screen.getAllByTestId('quick-places')[0];
    expect([...row.querySelectorAll('button')].map(button => button.textContent)).toEqual(['Men’s toilet', 'Women’s toilet', 'Men’s prayer room', 'Women’s prayer room']);
    fireEvent.click(otherLanguage());
    expect([...row.querySelectorAll('button')].map(button => button.textContent)).toEqual(['حمام رجال', 'حمام سيدات', 'مصلى الرجال', 'مصلى السيدات']);
  });
  for (const [floor, kind] of [['GF', 'toilet-men'], ['01', 'toilet-men'], ['01', 'toilet-women'], ['GF', 'prayer-men'], ['01', 'prayer-women'], ['02', 'toilet-men'], ['02', 'toilet-women']]) {
    it(`goes to the ${kind} of shown floor ${floor}, with nothing to explain`, async () => {
      mount(); if (floor !== 'GF') await showFloor(floor);
      await press(`quick-${kind}`);
      await waitFor(() => expect(destination()).toContain(`B03-${floor}-`));
      expect(notice()).toBe(''); expect(start()).toBe('');
    });
  }
  it('sends a man looking at First Floor down to the men’s prayer room, and says so', async () => {
    mount(); await showFloor('01'); await press('quick-prayer-men');
    await waitFor(() => expect(notice()).toBe('There is no men’s prayer room on First Floor. The nearest one is on Ground Floor.'));
    expect(destination()).toBe('B03-GF-G-33'); expect(start()).toBe('');
  });
  it('says in the lift question, then on the route card and aloud, that the route leaves the shown floor; End drops it', async () => {
    mount(); await showFloor('02'); await press('quick-prayer-women');
    await waitFor(() => expect(notice()).toBe(NONE));
    expect(screen.getByTestId('transition-choice-dialog').getAttribute('aria-describedby')).toContain('transition-choice-notice');
    await chooseLift();
    expect(screen.getByTestId('route-card').querySelector('[data-testid=quick-notice]')!.textContent).toBe(NONE);
    expect(screen.getByTestId('live-status').textContent).toContain(NONE);
    expect(destination()).toBe('B03-01-F-39'); expect(start()).toBe('');
    fireEvent.click(otherLanguage());
    expect(notice()).toBe(NONE_AR);
    await act(async () => { fireEvent.click(screen.getByTestId('route-end')); });
    expect(notice()).toBe(''); expect(screen.getByTestId('live-status').textContent).not.toContain('مصلى');
  });
  it('is dropped by the next choice and by Reset', async () => {
    mount(); await showFloor('02'); await press('quick-prayer-women');
    await waitFor(() => expect(notice()).toBe(NONE));
    await chooseLift();
    await act(async () => { fireEvent.change(screen.getByTestId('destination-select'), { target: { value: 'B03-GF-G-05' } }); });
    expect(screen.getByTestId('live-status').textContent).not.toContain('There is no');
    await act(async () => { fireEvent.click(screen.getByTestId('route-end')); });
    await showFloor('02'); await press('quick-prayer-women');
    await waitFor(() => expect(notice()).toBe(NONE));
    await chooseLift();
    await act(async () => { a11yStore.set({ lowReach: true }); }); // Low reach keeps Reset in the header while a route is shown
    expect(screen.getByTestId('live-status').textContent).toContain(NONE);
    await act(async () => { fireEvent.click(screen.getByTestId('reset-kiosk')); });
    expect(screen.getByTestId('live-status').textContent).not.toContain('There is no');
    a11yStore.set({ lowReach: false });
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
