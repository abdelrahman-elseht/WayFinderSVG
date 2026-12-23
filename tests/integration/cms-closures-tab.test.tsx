// @vitest-environment jsdom
// The Closures tab of the CMS (T806) on the real floors: choosing a lift or drawing an area, what it would cut off, closing at once, reopening, a new day,
// and the reminder on every tab. The server's answer is made here; its rules are tested in tests/unit/venue-closures.test.ts.
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import type { FloorBundle, Point } from '@wayfinding/map-engine';
import { OverdueClosures } from '../../apps/web/components/admin/venue/closures/OverdueClosures';
import { closuresTab } from '../../apps/web/components/admin/venue/tabs/ClosuresTab';
import { useVenueCms, VenueCmsProvider } from '../../apps/web/components/admin/venue/venue-cms';
import { CURATION_ROOMS } from '../../apps/web/lib/low-reach-room-ids';
import { publicNavigationBundle } from '../../apps/web/lib/public-navigation-bundle';
import { publishedFloorBundles } from '../../apps/web/lib/published-floors';
import { emptyVenue, type VenueClosure, type VenuePoint } from '../../apps/web/lib/venue';
import type { VenueAdminState } from '../../apps/web/lib/venue-admin';
import { testPoint, testSpots } from '../fixtures/venue-points';

vi.setConfig({ testTimeout: 30_000 });
let bundles: FloorBundle[]; let screenAt: VenuePoint;
beforeAll(async () => { bundles = await publishedFloorBundles(); screenAt = { ...testPoint(bundles[0], 'hall', testSpots(bundles[0], 1)[0]), screenId: 'hall' }; });
const NOW = Date.parse('2026-12-22T10:00:00Z');
const lift = (n: 4 | 5, expectedEnd = '2026-12-30'): VenueClosure => ({ id: `lift-${n}`, kind: 'lift', transitionId: `B03-transition-lift-${n}`, reason: { en: 'Maintenance', ar: 'صيانة' }, expectedEnd, createdAt: '2026-12-20T08:00:00.000Z' });
const sent: Record<string, unknown>[] = []; let server: VenueClosure[] = []; let dirty = false; const open = vi.fn();
const state = () => ({ draft: { ...emptyVenue() }, published: { ...emptyVenue(), points: [screenAt] }, closures: server, revision: 'a'.repeat(64), closuresRevision: 'c'.repeat(64), unpublished: false, passwordIsShort: false, now: NOW, listeningSince: 0, screens: [] }) as VenueAdminState;
function Watch() { dirty = useVenueCms().unsaved; return null; }
function mount(closures: VenueClosure[] = []) {
  server = closures; const Panel = closuresTab.Panel;
  return render(<VenueCmsProvider initial={state()} rooms={CURATION_ROOMS}><OverdueClosures onOpen={open} /><Panel /><Watch /></VenueCmsProvider>);
}
beforeEach(() => {
  sent.length = 0;
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (!init) return Response.json({ bundle: publicNavigationBundle(bundles.find(bundle => url.endsWith(`/${bundle.floorData.floor.id}`))!) });
    const body = JSON.parse(String(init.body)) as { action: string; id?: string; expectedEnd?: string; closure?: object }; sent.push(body);
    if (body.action === 'reopen') server = server.filter(item => item.id !== body.id);
    if (body.action === 'change') server = server.map(item => item.id === body.id ? { ...item, expectedEnd: body.expectedEnd! } : item);
    if (body.action === 'close') server = [...server, { ...body.closure, id: 'new-one', createdAt: '2026-12-22T10:00:00.000Z' } as VenueClosure];
    return Response.json(state());
  }));
  vi.stubGlobal('DOMPoint', class { constructor(public x: number, public y: number) {} matrixTransform() { return this; } });
  Object.defineProperty(SVGElement.prototype, 'getScreenCTM', { configurable: true, value: () => ({ inverse: () => null }) });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const day = (value: string) => fireEvent.change(screen.getByTestId('closures-end'), { target: { value } });
const button = (id: string) => screen.getByTestId(id) as HTMLButtonElement;

it('closes a lift by name and side with the ready reason, at once and without touching the draft', async () => {
  mount(); fireEvent.click(screen.getByTestId('closures-kind-lift')); const right = await screen.findByTestId('closures-place-B03-transition-lift-5');
  expect(right.textContent).toContain('Lift 5 (right, facing the doors)');
  expect(screen.queryByTestId('closures-close')).toBeNull();
  fireEvent.click(right); expect((await screen.findByTestId('closures-impact')).textContent).toContain('Every place can still be reached');
  expect(button('closures-close').disabled).toBe(true); day('2026-12-21'); expect(button('closures-close').disabled).toBe(true);
  day('2026-12-28'); fireEvent.click(button('closures-close'));
  await waitFor(() => expect(screen.getByTestId('closures-list').textContent).toContain('Lift 5'));
  expect(sent).toEqual([{ action: 'close', closure: { kind: 'lift', transitionId: 'B03-transition-lift-5', reason: { en: 'Maintenance', ar: 'صيانة' }, expectedEnd: '2026-12-28' } }]);
  expect(dirty).toBe(false); expect(button('closures-place-B03-transition-lift-5').disabled).toBe(true);
  // The result belongs to that lift: choosing something else clears it.
  expect(screen.getByTestId('closures-status').textContent).toContain('Closed.');
  fireEvent.click(screen.getByTestId('closures-kind-corridor')); expect(screen.queryByTestId('closures-status')).toBeNull();
});

it('lists what the second lift would cut off, from each screen', async () => {
  mount([lift(5)]); fireEvent.click(screen.getByTestId('closures-kind-lift')); fireEvent.click(await screen.findByTestId('closures-place-B03-transition-lift-4'));
  const impact = await screen.findByTestId('closures-impact');
  expect(impact.querySelectorAll('li')).toHaveLength(2); expect(impact.textContent).toContain('Main Entrance'); expect(impact.textContent).toContain('TEST hall'); expect(impact.hasAttribute('data-strong')).toBe(false);
});

it('draws an area: paths turn red, an area on no path is refused, and one over a screen gets the strong warning', async () => {
  mount(); fireEvent.click(screen.getByTestId('closures-kind-lift')); await screen.findByTestId('closures-place-B03-transition-lift-5'); fireEvent.click(screen.getByTestId('closures-kind-corridor'));
  const drawing = await screen.findByTestId('closures-drawing');
  const draw = ([x, y]: Point, half: number) => { for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) fireEvent.click(drawing, { clientX: x + dx * half, clientY: y + dy * half }); };
  const [left, top] = bundles[0].floorData.floor.viewBox; draw([left + 12, top + 12], 5);
  expect(screen.queryByTestId('closures-closing')).toBeNull(); expect(screen.getByText(/touches no walking path/)).toBeTruthy(); expect(screen.queryByTestId('closures-close')).toBeNull();
  fireEvent.click(screen.getByTestId('closures-clear')); draw(screenAt.point, 15);
  // The keyboard moves and removes a corner.
  const corner = screen.getByTestId('closures-corner-0'); const x = Number(corner.getAttribute('cx')); fireEvent.keyDown(corner, { key: 'ArrowLeft' }); expect(Number(screen.getByTestId('closures-corner-0').getAttribute('cx'))).toBeCloseTo(x - 10);
  fireEvent.click(screen.getByTestId('closures-add-corner')); expect(screen.getByTestId('closures-corner-4')).toBeTruthy(); fireEvent.keyDown(screen.getByTestId('closures-corner-4'), { key: 'Delete' }); expect(screen.queryByTestId('closures-corner-4')).toBeNull();
  const link = screenAt.link!.at; if (Math.hypot(link[0] - screenAt.point[0], link[1] - screenAt.point[1]) > 15) { fireEvent.click(screen.getByTestId('closures-clear')); draw(screenAt.point, 60); }
  expect(screen.getByTestId('closures-closing')).toBeTruthy();
  const impact = await screen.findByTestId('closures-impact'); expect(impact.hasAttribute('data-strong')).toBe(true); expect(impact.textContent).toContain('every route from here would fail: TEST hall');
  day('2026-12-28'); expect(button('closures-close').textContent).toContain('anyway');
  fireEvent.click(button('closures-close')); await waitFor(() => expect(sent[0]).toMatchObject({ action: 'close', closure: { kind: 'corridor', floorId: 'GF' } }));
});

it('reminds on every tab after the last day, and takes a new day or Reopen', async () => {
  mount([lift(4, '2026-12-21'), lift(5, '2026-12-22')]);
  expect(screen.getByTestId('closures-overdue').textContent).toContain('1 closure is past the expected day'); fireEvent.click(screen.getByText('See closures')); expect(open).toHaveBeenCalled();
  const card = screen.getByTestId('closure-lift-4'); fireEvent.click(card.querySelector('[data-testid=closure-row-day]')!); fireEvent.change(card.querySelector('input')!, { target: { value: '2026-12-29' } }); fireEvent.click(screen.getByTestId('closure-day-save'));
  await waitFor(() => expect(screen.queryByTestId('closures-overdue')).toBeNull());
  fireEvent.click(screen.getAllByTestId('closure-reopen')[0]); await waitFor(() => expect(screen.queryByTestId('closure-lift-4')).toBeNull());
  expect(sent.map(item => item.action)).toEqual(['change', 'reopen']);
});
