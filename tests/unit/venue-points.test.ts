// The links of points on the server (lib/venue-points.ts): worked out on Publish, refused when a spot cannot be reached, and checked again against the
// paths published now, so a point whose corridor was redrawn in /admin is linked again or hidden from visitors.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { FloorBundle } from '@wayfinding/map-engine';
import { publishedFloorBundles } from '../../apps/web/lib/published-floors';
import { reachablePoints } from '../../apps/web/lib/venue-points';
import { publishVenue, readVenueState, VenueProblemsError, venueRevision } from '../../apps/web/lib/venue-store';
import { venueResponse } from '../../apps/web/lib/venue-response';
import type { KioskSettings } from '../../apps/web/lib/kiosk-settings-store';
import type { VenuePoint } from '../../apps/web/lib/venue';
import { testPoint, testSpots } from '../fixtures/venue-points';

let directory = ''; let bundles: FloorBundle[];
beforeEach(async () => {
  directory = await mkdtemp(path.join(os.tmpdir(), 'wayfinding-points-'));
  vi.stubEnv('WAYFINDING_VENUE_STORE', path.join(directory, 'venue.json')); vi.stubEnv('WAYFINDING_NAVIGATION_STORE', path.join(directory, 'nav.json')); vi.stubEnv('WAYFINDING_CONTENT_STORE', path.join(directory, 'content.json'));
  bundles = await publishedFloorBundles();
}, 30_000);
afterEach(async () => { vi.unstubAllEnvs(); await rm(directory, { recursive: true, force: true }); });
const publish = async (points: VenuePoint[]) => { const state = await readVenueState(); return publishVenue({ ...state.draft, points }, venueRevision(state)); };
const spotted = () => bundles.map(bundle => ({ ...testPoint(bundle, `test-${bundle.floorData.floor.id.toLowerCase()}`, testSpots(bundle, 1)[0]) }));

describe('publishing points', () => {
  it('works out the link on every floor, whatever the draft says, and gives the same data when published again', async () => {
    const points = spotted(); expect(points.map(point => point.floorId)).toEqual(['GF', '01', '02']);
    const state = await publish(points.map((point, i) => ({ ...point, link: i ? null : { edgeId: 'made-up', at: [0, 0] } })));
    expect(state.published.points.map(point => point.link)).toEqual(points.map(point => point.link));
    expect((await publish(state.published.points)).published).toEqual(state.published);
  }, 30_000);
  it('refuses an active point that cannot be reached, and keeps a hidden one', async () => {
    const lost = { ...spotted()[0], point: [660, 510] as [number, number] };
    const error = await publish([lost]).catch(reason => reason); expect(error).toBeInstanceOf(VenueProblemsError);
    expect((error as VenueProblemsError).problems).toMatchObject([{ section: 'points', id: lost.id, field: 'point' }]);
    expect((await publish([{ ...lost, active: false }])).published.points[0].link).toBeNull();
  }, 30_000);
});

describe('after the paths change', () => {
  const without = (bundle: FloorBundle, keep: (id: string) => boolean): FloorBundle => ({ ...bundle, graph: { ...bundle.graph, edges: bundle.graph.edges.filter(edge => keep(edge.id)) } });
  it('sends the same points while nothing changed', () => { const points = spotted(); expect(reachablePoints(points, bundles)).toBe(points); expect(reachablePoints(points, bundles)).toBe(points); });
  it('links a point again when only its edge is gone, and hides it when no path is left', async () => {
    const points = spotted(); const [ground, ...rest] = bundles;
    // The same corridor under a new edge id, as a redraw in /admin gives it.
    const renamed = { ...ground, graph: { ...ground.graph, edges: ground.graph.edges.map(edge => edge.id === points[0].link!.edgeId ? { ...edge, id: 'redrawn' } : edge) } };
    const again = reachablePoints(points, [renamed, ...rest]);
    expect(again[0].link).toEqual({ edgeId: 'redrawn', at: points[0].link!.at }); expect(again.slice(1)).toEqual(points.slice(1));
    const closed = without(ground, () => false);
    expect(reachablePoints(points, [closed, ...rest]).map(point => point.id)).toEqual(['test-01', 'test-02']);
    await publish(points);
    const settings = {} as KioskSettings;
    expect((await venueResponse({ bundles, settings })).venue.points).toHaveLength(3);
    const response = await venueResponse({ bundles: [closed, ...rest], settings });
    expect(response.venue.points.map(point => point.id)).toEqual(['test-01', 'test-02']);
    expect(Object.keys(response).sort()).toEqual(['build', 'floors', 'kioskSettings', 'revision', 'venue']);
  }, 30_000);
});
