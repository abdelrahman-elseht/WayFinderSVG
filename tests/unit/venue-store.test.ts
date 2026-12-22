// Ownership: the venue file (lib/venue/*, lib/venue-store.ts), GET /api/venue and /api/admin/venue. Uses a throwaway store under the OS temp dir, never .data/venue.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { GET } from '../../apps/web/app/api/venue/route';
import { GET as adminGet, POST } from '../../apps/web/app/api/admin/venue/route';
import { checkVenue, EMPTY_PUBLIC_VENUE, emptyVenue, isDay, newId, publicVenue, type VenueAd, type VenueClosure, type VenueData, type VenuePoint } from '../../apps/web/lib/venue';
import { runPublishSteps } from '../../apps/web/lib/venue/publish-steps';
import { closuresRevision, publishedVenue, publishVenue, readVenueState, saveVenueDraft, StaleVenueRevisionError, updateClosures, VenueProblemsError, venueRevision } from '../../apps/web/lib/venue-store';
import { resetScreenPresence, screensSeen } from '../../apps/web/lib/screen-presence';

let directory = ''; let file = '';
beforeEach(async () => {
  directory = await mkdtemp(path.join(os.tmpdir(), 'wayfinding-venue-')); file = path.join(directory, 'B03.json');
  vi.stubEnv('WAYFINDING_VENUE_STORE', file); vi.stubEnv('WAYFINDING_ADMIN_USER', 'test-admin'); vi.stubEnv('WAYFINDING_ADMIN_PASSWORD', 'test-password');
  resetScreenPresence();
});
afterEach(async () => { vi.unstubAllEnvs(); vi.restoreAllMocks(); await rm(directory, { recursive: true, force: true }); });

const MEDIA = `/api/media/${'a'.repeat(64)}`;
const ad = (patch: Partial<VenueAd> = {}): VenueAd => ({ id: 'ad-one', name: 'Cafe', kind: 'image', url: `${MEDIA}.avif`, poster: null, durationSeconds: 10, active: true, ...patch });
const point = (patch: Partial<VenuePoint> = {}): VenuePoint => ({ id: 'atm-one', floorId: 'GF', point: [1000, 900], link: { edgeId: 'edge-1', at: [1000, 890] }, name: { en: 'ATM', ar: 'صراف آلي' }, facility: 'atm', qr: false, active: true, ...patch });
const closure: VenueClosure = { id: 'close-one', kind: 'lift', transitionId: 'B03-transition-lift-5', reason: { en: 'Maintenance', ar: 'صيانة' }, expectedEnd: '2026-12-30', createdAt: '2026-12-22T08:00:00.000Z' };
const withDraft = async (change: (draft: VenueData) => void) => { const state = await readVenueState(); const revision = venueRevision(state); change(state.draft); return { draft: state.draft, revision }; };
const problems = (data: unknown, mode: 'draft' | 'published' = 'published') => checkVenue(data, { mode }).problems.map(item => `${item.section}${item.id ? `:${item.id}` : ''} ${item.message}`);

describe('venue store', () => {
  it('starts as the app was: no file, defaults, nothing public but the room tags', async () => {
    const state = await readVenueState();
    expect(state.draft).toEqual(emptyVenue()); expect(state.published).toEqual(emptyVenue()); expect(state.closures).toEqual([]);
    expect(state.draft.settings).toEqual({ idleSeconds: 20, defaultLanguage: 'en', adsEnabled: true, adsOnPhones: false, publicBaseUrl: null, timeZone: 'Africa/Cairo', offersLabel: { en: 'Offers', ar: 'العروض' } });
    expect((await publishedVenue()).venue).toEqual(EMPTY_PUBLIC_VENUE);
    await expect(readFile(file)).rejects.toMatchObject({ code: 'ENOENT' });
  });

  it('keeps a draft away from visitors until it is published', async () => {
    const first = await withDraft(draft => { draft.ads = [ad()]; draft.settings.idleSeconds = 45; });
    const saved = await saveVenueDraft(first.draft, first.revision);
    expect((await publishedVenue()).venue.ads).toEqual([]);
    expect((await readVenueState()).draft.ads).toHaveLength(1);
    await publishVenue(saved.draft, venueRevision(saved));
    const live = (await publishedVenue()).venue;
    expect(live.ads).toEqual([ad()]); expect(live.settings.idleSeconds).toBe(45);
  });

  it('refuses a stale save and leaves the file alone', async () => {
    const first = await withDraft(draft => { draft.settings.idleSeconds = 30; });
    await saveVenueDraft(first.draft, first.revision);
    const before = await readFile(file, 'utf8');
    await expect(saveVenueDraft(first.draft, first.revision)).rejects.toBeInstanceOf(StaleVenueRevisionError);
    await expect(publishVenue(first.draft, first.revision)).rejects.toBeInstanceOf(StaleVenueRevisionError);
    expect(await readFile(file, 'utf8')).toBe(before);
  });

  it('closes at once without publishing or making a colleague\'s open draft stale', async () => {
    const first = await withDraft(draft => { draft.ads = [ad()]; });
    const saved = await saveVenueDraft(first.draft, first.revision);
    const closed = await updateClosures(current => [...current, closure]);
    expect((await publishedVenue()).venue.closures).toEqual([{ id: 'close-one', kind: 'lift', transitionId: 'B03-transition-lift-5', reason: closure.reason }]);
    expect((await publishedVenue()).venue.ads).toEqual([]);
    expect(venueRevision(closed)).toBe(venueRevision(saved)); expect(closuresRevision(closed)).not.toBe(closuresRevision(saved));
    const published = await publishVenue(saved.draft, venueRevision(saved));
    expect(published.closures).toEqual([closure]);
    await updateClosures(() => []);
    expect((await publishedVenue()).venue.closures).toEqual([]);
  });

  it('keeps both closures when two people close different lifts at the same moment', async () => {
    const second: VenueClosure = { ...closure, id: 'close-two', transitionId: 'B03-transition-lift-4' };
    await Promise.all([updateClosures(current => [...current, closure]), updateClosures(current => [...current, second])]);
    expect((await readVenueState()).closures.map(item => item.id).sort()).toEqual(['close-one', 'close-two']);
  });

  it('ignores a damaged or newer file for visitors, and tells staff', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    await writeFile(file, '{not json');
    expect((await publishedVenue()).venue).toEqual(EMPTY_PUBLIC_VENUE); await expect(readVenueState()).rejects.toThrow();
    await writeFile(file, JSON.stringify({ schemaVersion: 2 }));
    expect((await publishedVenue()).venue).toEqual(EMPTY_PUBLIC_VENUE); await expect(readVenueState()).rejects.toThrow(/unknown format/);
    expect(log).toHaveBeenCalled();
  });

  it('reads a file from before a section or setting existed', async () => {
    const settings: Record<string, unknown> = { ...emptyVenue().settings, idleSeconds: 60 }; delete settings.offersLabel;
    await writeFile(file, JSON.stringify({ schemaVersion: 1, draft: { settings }, published: { settings } }));
    const state = await readVenueState();
    expect(state.published.settings).toMatchObject({ idleSeconds: 60, offersLabel: { en: 'Offers', ar: 'العروض' } }); expect(state.published.points).toEqual([]);
  });
});

describe('venue rules', () => {
  const valid = () => emptyVenue();
  it('accepts the empty venue and a full one', () => {
    expect(problems(valid())).toEqual([]);
    const full = valid();
    full.points = [point({ screenId: 'entrance' })]; full.ads = [ad(), ad({ id: 'ad-two', kind: 'video', url: `${MEDIA}.mp4`, poster: `${MEDIA}.avif` })];
    full.places = [{ roomId: 'B03-GF-G-05', floorId: 'GF', name: { en: 'ZARA', ar: '' }, category: 'public', logo: null, description: { en: '', ar: '' }, photo: '/media/rooms/g-05.0123456789.avif', status: 'open' }];
    full.offers = [{ id: 'offer-one', roomId: 'B03-GF-G-05', title: { en: '20% off', ar: '' }, details: { en: '', ar: '' }, image: null, firstDay: '2026-12-22', lastDay: '2026-12-22' }];
    expect(problems(full)).toEqual([]);
  });
  it('holds the settings limits', () => {
    const bad = (patch: Record<string, unknown>) => problems({ ...valid(), settings: { ...valid().settings, ...patch } }).length;
    for (const patch of [{ idleSeconds: 9 }, { idleSeconds: 121 }, { idleSeconds: 20.5 }, { idleSeconds: '20' }, { defaultLanguage: 'fr' }, { timeZone: 'Cairo' }, { extra: 1 }, { offersLabel: { en: 'Offers', ar: '' } },
      { publicBaseUrl: 'http://maps.example.com' }, { publicBaseUrl: 'https://maps.example.com/map' }, { publicBaseUrl: 'https://maps.example.com/' }, { publicBaseUrl: 'javascript:alert(1)' }, { publicBaseUrl: '' }]) expect(bad(patch), JSON.stringify(patch)).toBeGreaterThan(0);
    for (const patch of [{ idleSeconds: 10 }, { idleSeconds: 120 }, { publicBaseUrl: 'https://maps.example.com' }, { publicBaseUrl: 'https://maps.example.com:8443' }, { timeZone: 'Asia/Riyadh' }]) expect(bad(patch), JSON.stringify(patch)).toBe(0);
  });
  it('lets a draft point wait for its link but not a published one, unless it is switched off', () => {
    const data = { ...valid(), points: [point({ link: null })] };
    expect(problems(data, 'draft')).toEqual([]); expect(problems(data)).toEqual([expect.stringContaining('points:atm-one This point cannot be reached')]);
    expect(problems({ ...valid(), points: [point({ link: null, active: false })] })).toEqual([]);
  });
  it('never lets a printed id come back, or two records share an id or a screen', () => {
    expect(problems({ ...valid(), retiredPointIds: ['atm-one'], points: [point()] })[0]).toMatch(/belonged to a deleted point/);
    expect(problems({ ...valid(), points: [point(), point()] })[0]).toMatch(/used twice/);
    expect(problems({ ...valid(), points: [point({ screenId: 'a' }), point({ id: 'atm-two', screenId: 'a' })] })[0]).toMatch(/already on another point/);
  });
  it('takes only uploaded media, never another site', () => {
    for (const url of ['https://example.com/a.avif', '/api/media/../secret.avif', `${MEDIA}.mp4`, `${MEDIA}.svg`, '//evil.example/a.png', null]) expect(problems({ ...valid(), ads: [ad({ url: url as string })] }).length, String(url)).toBeGreaterThan(0);
    for (const durationSeconds of [2, 121, 5.5]) expect(problems({ ...valid(), ads: [ad({ durationSeconds })] })).toHaveLength(1);
  });
  it('checks blocks against the drawing data on the server', async () => {
    const { draft, revision } = await withDraft(data => { data.places = [{ roomId: 'B03-GF-G-05', floorId: '01', name: { en: 'Shop', ar: '' }, category: 'public', logo: null, description: { en: '', ar: '' }, photo: null, status: 'open' }]; });
    await expect(saveVenueDraft(draft, revision)).rejects.toBeInstanceOf(VenueProblemsError);
    draft.places[0].floorId = 'GF';
    await expect(saveVenueDraft(draft, revision)).resolves.toBeTruthy();
  });
  it('the starting room tags all name real blocks', async () => {
    const { draft, revision } = await withDraft(() => {});
    await expect(publishVenue(draft, revision)).resolves.toBeTruthy();
  });
  it('knows real days, and makes ids that pass its own rule', () => {
    expect(['2026-02-28', '2028-02-29'].every(isDay)).toBe(true); expect(['2026-02-29', '2026-13-01', '2026-1-1', '', null].some(isDay)).toBe(false);
    const id = newId(); expect(problems({ ...valid(), points: [point({ id })] })).toEqual([]);
  });
  it('sends visitors no draft-only records', () => {
    const data = { ...valid(), retiredPointIds: ['old-one'], points: [point(), point({ id: 'off-one', active: false })], ads: [ad({ active: false })] };
    const open = publicVenue(data); expect(open.points.map(item => item.id)).toEqual(['atm-one']); expect(open.ads).toEqual([]); expect('retiredPointIds' in open).toBe(false);
  });
  it('runs publish steps in order and collects their problems', async () => {
    const result = await runPublishSteps(valid(), [async data => ({ data: { ...data, retiredPointIds: ['one-1'] }, problems: [] }), async data => ({ data, problems: [{ section: 'points', message: data.retiredPointIds[0] }] })]);
    expect(result.problems).toEqual([{ section: 'points', message: 'one-1' }]);
  });
});

describe('GET /api/venue', () => {
  const ask = (headers: Record<string, string> = {}, query = '') => GET(new Request(`http://localhost:3666/api/venue${query}`, { headers }));
  it('answers small, then 304 until something changes', async () => {
    const first = await ask(); const etag = first.headers.get('etag')!; const text = await first.text();
    expect(first.status).toBe(200); expect(first.headers.get('cache-control')).toBe('no-cache'); expect(text.length).toBeLessThan(2000);
    expect(JSON.parse(text)).toMatchObject({ build: 'dev', venue: { closures: [] }, floors: { GF: expect.stringMatching(/^[a-f0-9]{64}$/) } });
    expect((await ask({ 'if-none-match': etag })).status).toBe(304); expect((await ask({ 'if-none-match': `W/${etag}` })).status).toBe(304);
    await updateClosures(() => [closure]);
    const next = await ask({ 'if-none-match': etag }); expect(next.status).toBe(200);
    const body = await next.text(); expect(body).toContain('close-one'); expect(body).not.toContain('2026-12-30');
  }, 30_000); // the first answer validates all three floors
  it('remembers a named screen and nothing else', async () => {
    await ask({}, '?screen=entrance'); await ask(); await ask({}, '?screen=<script>'); await ask({}, `?screen=${'a'.repeat(60)}`);
    expect(screensSeen().screens.map(item => item.id)).toEqual(['entrance']);
    for (let index = 0; index < 150; index++) await ask({}, `?screen=s${index}`);
    expect(screensSeen().screens).toHaveLength(100);
  });
});

describe('/api/admin/venue', () => {
  const authorization = `Basic ${Buffer.from('test-admin:test-password').toString('base64')}`;
  const post = (body: unknown, extra: Record<string, string> = {}) => POST(new Request('http://localhost:3666/api/admin/venue', { method: 'POST', body: JSON.stringify(body), headers: { authorization, origin: 'http://localhost:3666', host: 'localhost:3666', 'content-type': 'application/json', 'x-cms-editor': '1', ...extra } }));
  it('is closed without a sign-in, from another site and for other content', async () => {
    expect((await adminGet(new Request('http://localhost:3666/api/admin/venue'))).status).toBe(401);
    expect((await post({}, { authorization: 'Basic x' })).status).toBe(401); expect((await post({}, { origin: 'https://evil.example' })).status).toBe(403);
    expect((await post({}, { 'x-cms-editor': '' })).status).toBe(403); expect((await post({}, { 'content-type': 'text/plain' })).status).toBe(415);
  });
  it('saves, publishes, and names every problem with its record', async () => {
    const state = await (await adminGet(new Request('http://localhost:3666/api/admin/venue', { headers: { authorization } }))).json();
    expect(state).toMatchObject({ unpublished: false, screens: [], closures: [] });
    const saved = await (await post({ action: 'save', draft: { ...state.draft, ads: [ad()] }, revision: state.revision })).json();
    expect(saved).toMatchObject({ unpublished: true }); expect(saved.published.ads).toEqual([]);
    expect((await post({ action: 'save', draft: state.draft, revision: state.revision })).status).toBe(409);
    const bad = await post({ action: 'publish', draft: { ...saved.draft, points: [point({ link: null })], ads: [ad({ durationSeconds: 1 })] }, revision: saved.revision });
    expect(bad.status).toBe(422); expect((await bad.json()).problems).toEqual([expect.objectContaining({ section: 'ads', id: 'ad-one', field: 'durationSeconds' })]);
    const live = await (await post({ action: 'publish', draft: saved.draft, revision: saved.revision })).json();
    expect(live).toMatchObject({ unpublished: false }); expect(live.published.ads).toHaveLength(1);
    expect((await post({ action: 'delete', draft: live.draft, revision: live.revision })).status).toBe(400);
  });
});
