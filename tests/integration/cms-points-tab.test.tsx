// @vitest-environment jsdom
// The Points tab of the CMS (T207) with the real ground floor and test points: placing, the live "linked / cannot be reached", moving, deleting.
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FloorBundle, Point } from '@wayfinding/map-engine';
import { pointsTab } from '../../apps/web/components/admin/venue/tabs/PointsTab';
import { useVenueCms, VenueCmsProvider } from '../../apps/web/components/admin/venue/venue-cms';
import { CURATION_ROOMS } from '../../apps/web/lib/low-reach-room-ids';
import { publicNavigationBundle } from '../../apps/web/lib/public-navigation-bundle';
import { emptyVenue, type VenueData, type VenuePoint } from '../../apps/web/lib/venue';
import type { VenueAdminState } from '../../apps/web/lib/venue-admin';
import { testPoint, testSpots } from '../fixtures/venue-points';
import floor from '../../data/buildings/B03/GF.json';
import graph from '../../data/buildings/B03/GF.graph.json';
import content from '../../content/B03/GF.json';

const source = { floorData: floor, graph, contents: content } as unknown as FloorBundle;
const [spot, other] = testSpots(source, 2);
/** Outside every walkable area. */
const nowhere: Point = [floor.floor.viewBox[0] + 1, floor.floor.viewBox[1] + 1];
let draft: VenueData;
function Watch() { draft = useVenueCms().draft; return null; }
function mount(points: VenuePoint[] = [], published: VenuePoint[] = []) {
  const state = { draft: { ...emptyVenue(), points }, published: { ...emptyVenue(), points: published }, closures: [], revision: 'a'.repeat(64), closuresRevision: 'c'.repeat(64), unpublished: false, now: 0, listeningSince: 0, screens: [] } as unknown as VenueAdminState;
  const Panel = pointsTab.Panel;
  return render(<VenueCmsProvider initial={state} rooms={CURATION_ROOMS}><Panel /><Watch /></VenueCmsProvider>);
}
const stateOf = async () => (await screen.findByTestId('point-state')).dataset.state;
beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ bundle: publicNavigationBundle(source) })));
  // jsdom has no layout: the drawing is taken as shown at its own size, so screen and drawing coordinates are the same.
  vi.stubGlobal('DOMPoint', class { constructor(public x: number, public y: number) {} matrixTransform() { return this; } });
  Object.defineProperty(SVGElement.prototype, 'getScreenCTM', { configurable: true, value: () => ({ inverse: () => null }) });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('Points tab', () => {
  it('places a point where the drawing is pressed, with a new id and no stored link, and says that it is linked', async () => {
    mount(); const drawing = await screen.findByTestId('points-drawing');
    fireEvent.click(drawing, { clientX: spot[0], clientY: spot[1] }); expect(draft.points).toEqual([]);
    fireEvent.click(screen.getByTestId('points-add')); fireEvent.click(drawing, { clientX: spot[0], clientY: spot[1] });
    expect(draft.points).toHaveLength(1); expect(draft.points[0]).toMatchObject({ floorId: 'GF', link: null, active: true, qr: false });
    expect(Math.hypot(draft.points[0].point[0] - spot[0], draft.points[0].point[1] - spot[1])).toBeLessThan(.1);
    expect(await stateOf()).toBe('linked');
    fireEvent.change(screen.getByTestId('point-name-en'), { target: { value: 'TEST ATM' } }); fireEvent.change(screen.getByTestId('point-type'), { target: { value: 'atm' } });
    // A secondary setting: one line that opens in place.
    expect(screen.queryByTestId('point-screen')).toBeNull(); fireEvent.click(screen.getByTestId('point-row-screen'));
    fireEvent.change(screen.getByTestId('point-screen'), { target: { value: 'Main Hall!' } });
    expect(draft.points[0]).toMatchObject({ name: { en: 'TEST ATM' }, facility: 'atm', screenId: 'mainhall' });
    fireEvent.change(screen.getByTestId('point-type'), { target: { value: '' } }); fireEvent.change(screen.getByTestId('point-screen'), { target: { value: '' } });
    expect('facility' in draft.points[0] || 'screenId' in draft.points[0]).toBe(false);
  });

  it('says at once when a point cannot be reached, and lists it for staff', async () => {
    mount([testPoint(source, 'lost', nowhere)]);
    const warning = await screen.findByTestId('points-unreachable'); expect(warning.textContent).toContain('TEST lost');
    fireEvent.click(screen.getByTestId('points-list').querySelector('button')!); expect(await stateOf()).toBe('blocked');
  });

  it('drags a point, and forgets the link of its old spot', async () => {
    mount([testPoint(source, 'atm-one', spot)]); const pin = await screen.findByTestId('point-atm-one');
    Object.assign(pin, { setPointerCapture: () => {} }); vi.stubGlobal('requestAnimationFrame', (run: () => void) => { run(); return 1; });
    // jsdom's pointer events carry no position.
    const pointer = (type: string, at: Point) => fireEvent(pin, new MouseEvent(type, { bubbles: true, button: 0, clientX: at[0], clientY: at[1] }));
    pointer('pointerdown', spot);
    pointer('pointermove', nowhere);
    expect(pin.closest('.points-point')!.getAttribute('data-state')).toBe('blocked');
    pointer('pointermove', other);
    expect(pin.closest('.points-point')!.getAttribute('data-state')).toBe('linked');
    pointer('pointerup', other);
    expect(draft.points[0].link).toBeNull(); expect(Math.hypot(draft.points[0].point[0] - other[0], draft.points[0].point[1] - other[1])).toBeLessThan(.1);
  });

  it('moves a point with the arrow keys', async () => {
    mount([testPoint(source, 'atm-one', [1000, 900])]); const pin = await screen.findByTestId('point-atm-one');
    fireEvent.keyDown(pin, { key: 'ArrowRight' }); fireEvent.keyDown(pin, { key: 'ArrowUp', shiftKey: true });
    expect(draft.points[0].point).toEqual([1010, 899]);
  });

  it('retires the id of a deleted point that was published, and only then', async () => {
    const old = testPoint(source, 'was-published', spot), fresh = testPoint(source, 'never-out', other);
    mount([old, fresh], [old]);
    for (const id of ['was-published', 'never-out']) {
      const pin = await screen.findByTestId(`point-${id}`); fireEvent.keyDown(pin, { key: 'Enter' });
      fireEvent.click(await screen.findByTestId('point-delete')); fireEvent.click(screen.getByTestId('point-delete-confirm'));
    }
    await waitFor(() => expect(draft.points).toEqual([])); expect(draft.retiredPointIds).toEqual(['was-published']);
  });
});
