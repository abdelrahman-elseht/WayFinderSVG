// T801: closures through POST /api/admin/venue/closures, on a throwaway store. The maps are the published ones of B03.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { POST } from '../../apps/web/app/api/admin/venue/closures/route';
import { closableLandings, pathsInArea } from '../../apps/web/lib/closure-targets';
import { publishedFloorBundles } from '../../apps/web/lib/published-floors';
import { changeClosure, closePlace } from '../../apps/web/lib/venue-closures';
import { dayIn, isOverdue } from '../../apps/web/lib/venue/days';
import { publishedVenue, publishVenue, readVenueState, saveVenueDraft, venueRevision } from '../../apps/web/lib/venue-store';
import type { VenueAdminState } from '../../apps/web/lib/venue-admin';
import type { Point } from '@wayfinding/map-engine';

let directory = '';
beforeEach(async () => {
  directory = await mkdtemp(path.join(os.tmpdir(), 'wayfinding-closures-'));
  vi.stubEnv('WAYFINDING_VENUE_STORE', path.join(directory, 'B03.json')); vi.stubEnv('WAYFINDING_ADMIN_USER', 'test-admin'); vi.stubEnv('WAYFINDING_ADMIN_PASSWORD', 'test-password');
});
afterEach(async () => { vi.unstubAllEnvs(); await rm(directory, { recursive: true, force: true }); });

const post = async (body: unknown, headers: Record<string, string> = {}) => {
  const response = await POST(new Request('http://localhost/api/admin/venue/closures', { method: 'POST', headers: {
    Authorization: `Basic ${Buffer.from('test-admin:test-password').toString('base64')}`, 'Content-Type': 'application/json', Origin: 'http://localhost', Host: 'localhost', 'X-CMS-Editor': '1', ...headers }, body: JSON.stringify(body) }));
  return { status: response.status, body: await response.json().catch(() => ({})) as VenueAdminState & { error?: string; problems?: { message: string; field?: string }[] } };
};
const reason = { en: 'Maintenance', ar: 'صيانة' };
const lift5 = { kind: 'lift', transitionId: 'B03-transition-lift-5', reason, expectedEnd: '2999-01-10' };
const box = ([x, y]: Point, half: number): Point[] => [[x - half, y - half], [x + half, y - half], [x + half, y + half], [x - half, y + half]];

describe('closing and reopening', () => {
  it('closes a lift at once, tells visitors, and gives it back', async () => {
    const closed = await post({ action: 'close', closure: lift5 });
    expect(closed.status).toBe(200); expect(closed.body.closures).toHaveLength(1);
    const [stored] = closed.body.closures; const live = (await publishedVenue()).venue.closures;
    expect(live).toEqual([{ id: stored.id, kind: 'lift', transitionId: lift5.transitionId, reason }]);
    const moved = await post({ action: 'change', id: stored.id, expectedEnd: '2999-02-01', reason: { en: 'New cable', ar: 'كابل جديد' } });
    expect(moved.body.closures[0]).toMatchObject({ id: stored.id, expectedEnd: '2999-02-01', reason: { en: 'New cable' }, createdAt: stored.createdAt });
    expect((await post({ action: 'reopen', id: stored.id })).body.closures).toEqual([]);
    expect((await publishedVenue()).venue.closures).toEqual([]);
    expect((await post({ action: 'reopen', id: stored.id })).status).toBe(200);
    expect((await post({ action: 'change', id: stored.id, expectedEnd: '2999-02-01' })).status).toBe(409);
  });

  it('leaves an unpublished edit of a colleague unpublished, and their save still works', async () => {
    const state = await readVenueState(); const revision = venueRevision(state);
    state.draft.settings.idleSeconds = 55;
    const saved = await saveVenueDraft(state.draft, revision);
    const closed = await post({ action: 'close', closure: lift5 });
    expect(closed.body.unpublished).toBe(true); expect(closed.body.draft.settings.idleSeconds).toBe(55); expect(closed.body.published.settings.idleSeconds).toBe(20);
    expect((await publishedVenue()).venue.settings.idleSeconds).toBe(20);
    // The revision the colleague holds is still good, and publishing keeps the closure.
    const published = await publishVenue(saved.draft, venueRevision(saved));
    expect(published.closures).toHaveLength(1);
  });

  it('two people closing different things at the same moment both count', async () => {
    await Promise.all([post({ action: 'close', closure: lift5 }), post({ action: 'close', closure: { ...lift5, transitionId: 'B03-transition-lift-4' } })]);
    expect((await readVenueState()).closures.map(item => 'transitionId' in item && item.transitionId).sort()).toEqual(['B03-transition-lift-4', 'B03-transition-lift-5']);
  });

  it('says what is wrong and changes nothing', async () => {
    const refused = async (closure: unknown) => { const result = await post({ action: 'close', closure }); expect(result.status).toBe(422); return result.body.problems![0]; };
    expect(await refused({ ...lift5, transitionId: 'B03-transition-lift-9' })).toMatchObject({ field: 'transitionId' });
    expect(await refused({ ...lift5, kind: 'escalator' })).toMatchObject({ field: 'transitionId' });
    expect(await refused({ ...lift5, reason: { en: 'Maintenance', ar: '' } })).toMatchObject({ field: 'reason' });
    expect(await refused({ ...lift5, expectedEnd: 'soon' })).toMatchObject({ field: 'expectedEnd' });
    expect(await refused({ ...lift5, expectedEnd: '2020-01-01' })).toMatchObject({ field: 'expectedEnd', message: 'Choose today or a later day' });
    expect(await refused({ kind: 'corridor', floorId: 'GF', area: [[1, 1], [2, 2]], reason, expectedEnd: '2999-01-01' })).toMatchObject({ field: 'area' });
    expect((await refused({ kind: 'corridor', floorId: 'GF', area: box([-5000, -5000], 5), reason, expectedEnd: '2999-01-01' })).message).toMatch(/touches no walking path/);
    expect((await readVenueState()).closures).toEqual([]);
    await post({ action: 'close', closure: lift5 });
    expect(await refused(lift5)).toMatchObject({ message: 'It is already closed' });
    expect((await post({ action: 'open' })).status).toBe(400);
    expect((await post({ action: 'close', closure: lift5 }, { Authorization: '' })).status).toBe(401);
    expect((await post({ action: 'close', closure: lift5 }, { Origin: 'https://elsewhere.example' })).status).toBe(403);
  });

  it('closes a drawn part of a corridor', async () => {
    const ground = (await publishedFloorBundles())[0]; const corridor = ground.graph.edges.find(edge => edge.pathType === 'corridor')!;
    const area = box(corridor.geometry[0], 4);
    expect(pathsInArea(ground.graph, 'GF', area).map(edge => edge.id)).toContain(corridor.id);
    const result = await post({ action: 'close', closure: { kind: 'corridor', floorId: 'GF', area, reason, expectedEnd: '2999-01-01' } });
    expect(result.body.closures).toEqual([expect.objectContaining({ kind: 'corridor', floorId: 'GF', area })]);
  });
});

describe('days', () => {
  it('uses the venue day, not the server day', async () => {
    const late = new Date('2026-12-22T22:30:00Z'); // already the 23rd in Cairo
    expect(dayIn('Africa/Cairo', late)).toBe('2026-12-23'); expect(dayIn('America/New_York', late)).toBe('2026-12-22');
    await expect(closePlace({ ...lift5, expectedEnd: '2026-12-22' }, late)).rejects.toThrow('today or a later day');
    const { closures: [closure] } = await closePlace({ ...lift5, expectedEnd: '2026-12-23' }, late);
    expect(isOverdue(closure, '2026-12-23')).toBe(false); expect(isOverdue(closure, '2026-12-24')).toBe(true);
    // Overdue and still closed; a new day is accepted.
    expect((await publishedVenue()).venue.closures).toHaveLength(1);
    expect((await changeClosure(closure.id, { expectedEnd: '2026-12-30' }, new Date('2026-12-28T09:00:00Z'))).closures[0].expectedEnd).toBe('2026-12-30');
  });
});

it('offers both lifts by side and both escalators by direction', async () => {
  expect(closableLandings(await publishedFloorBundles()).map(item => [item.kind, item.name.en, item.side ?? item.direction, item.floorIds.join()])).toEqual([
    ['lift', 'Lift 4', 'left', 'GF,01,02'], ['lift', 'Lift 5', 'right', 'GF,01,02'], ['escalator', 'Escalator 1', 'down', 'GF,01'], ['escalator', 'Escalator 2', 'up', 'GF,01'],
  ]);
});
