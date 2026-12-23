// Ownership: `categories` in the venue file (lib/venue/categories.ts): the rules, the public view, old and damaged files, publishing and stale revisions. Throwaway store; names are invented.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { checkVenue, emptyVenue, publicVenue, type VenueCategory, type VenueData, type VenuePoint } from '../../apps/web/lib/venue';
import { dropDeletedPointsStep } from '../../apps/web/lib/venue/categories';
import { publishedVenue, publishVenue, readVenueState, saveVenueDraft, StaleVenueRevisionError, VenueProblemsError, venueRevision } from '../../apps/web/lib/venue-store';

let directory = ''; let file = '';
beforeEach(async () => { directory = await mkdtemp(path.join(os.tmpdir(), 'wayfinding-categories-')); file = path.join(directory, 'B03.json'); vi.stubEnv('WAYFINDING_VENUE_STORE', file); });
afterEach(async () => { vi.unstubAllEnvs(); vi.restoreAllMocks(); await rm(directory, { recursive: true, force: true }); });

const LAB = 'B03-GF-G-43'; const OTHER = 'B03-GF-G-24';
const category = (patch: Partial<VenueCategory> = {}): VenueCategory => ({ id: 'kites', name: { en: 'Kites', ar: 'طائرات ورقية' }, places: [LAB], groups: [{ id: 'string', name: { en: 'String', ar: 'خيط' }, places: [OTHER] }], ...patch });
const data = (categories: unknown): VenueData => ({ ...emptyVenue(), categories: categories as VenueCategory[] });
const messages = (value: VenueData, mode: 'draft' | 'published' = 'published', rooms = new Set([LAB, OTHER])) => checkVenue(value, { mode, rooms: { GF: rooms, '01': new Set(), '02': new Set() } }).problems.filter(item => item.section === 'categories').map(item => `${item.section}:${item.id} ${item.message}`);

describe('the rules', () => {
  it('accepts two levels and a place in several categories', () => {
    expect(messages(data([category(), category({ id: 'drums', name: { en: 'Drums', ar: 'طبول' }, groups: [] })]))).toEqual([]);
  });
  it('wants both names at publish only', () => {
    const half = data([category({ name: { en: 'Kites', ar: ' ' }, groups: [] })]);
    expect(messages(half)).toEqual(['categories:kites name is needed in English and Arabic']); expect(messages(half, 'draft')).toEqual([]);
  });
  it('wants unique ids across both levels', () => {
    expect(messages(data([category({ groups: [{ id: 'kites', name: { en: 'a', ar: 'ب' }, places: [] }] })]))).toEqual(['categories:kites This id is used twice']);
  });
  it('wants rooms that exist at publish, and ignores an unknown one otherwise', () => {
    const gone = data([category({ places: ['B03-GF-G-99'], groups: [] })]);
    expect(messages(gone)[0]).toContain('No such block'); expect(messages(gone, 'draft')).toEqual([]);
  });
  it('refuses a third level, unknown fields and too many', () => {
    expect(messages(data([{ ...category(), groups: [{ id: 'string', name: { en: 'a', ar: 'ب' }, places: [], groups: [] }] }]))[0]).toContain('Unknown field');
    expect(messages(data(Array.from({ length: 41 }, (_, index) => category({ id: `cat-${index}`, groups: [] }))))).toContain('categories:undefined At most 40 entries');
  });
  it('stores no empty list, so a file without categories stays as it was', () => {
    for (const value of [emptyVenue(), data([])]) expect('categories' in checkVenue(value, { mode: 'published' }).data).toBe(false);
    expect('categories' in publicVenue(emptyVenue())).toBe(false);
  });
  it('forgets a deleted point when publishing', async () => {
    const point: VenuePoint = { id: 'atm-one', floorId: 'GF', point: [1, 1], link: { edgeId: 'e', at: [1, 1] }, name: { en: 'ATM', ar: 'صراف' }, facility: 'atm', qr: false, active: true };
    const step = await dropDeletedPointsStep({ ...data([category({ places: ['point:atm-one', 'point:gone', LAB] })]), points: [point] });
    expect(step.data.categories![0].places).toEqual(['point:atm-one', LAB]);
  });
});

describe('the venue file', () => {
  const write = async (categories: VenueCategory[] | undefined, action = publishVenue) => {
    const state = await readVenueState();
    return action({ ...state.draft, categories }, venueRevision(state));
  };
  it('keeps the list from visitors until it is published, in its order', async () => {
    await write([category()], saveVenueDraft);
    expect((await publishedVenue()).venue.categories).toBeUndefined();
    await write([category({ id: 'drums' }), category({ groups: [] })].map((item, index) => index ? item : { ...item, groups: [] }));
    expect((await publishedVenue()).venue.categories!.map(item => item.id)).toEqual(['drums', 'kites']);
  });
  it('refuses to publish a missing name or block, and changes nothing', async () => {
    await expect(write([category({ name: { en: 'Kites', ar: '' } })])).rejects.toBeInstanceOf(VenueProblemsError);
    await expect(write([category({ places: ['B03-GF-G-99'] })])).rejects.toBeInstanceOf(VenueProblemsError);
    await expect(readFile(file)).rejects.toMatchObject({ code: 'ENOENT' });
  });
  it('refuses a stale revision', async () => {
    const before = await readVenueState(); const revision = venueRevision(before);
    await write([category()]);
    await expect(publishVenue({ ...before.draft, categories: [category({ id: 'drums' })] }, revision)).rejects.toBeInstanceOf(StaleVenueRevisionError);
  });
  it('reads a file from before the section, and one naming a block that is gone', async () => {
    const old = { schemaVersion: 1, draft: emptyVenue(), published: emptyVenue(), closures: [] };
    await writeFile(file, JSON.stringify(old));
    expect((await readVenueState()).published.categories).toBeUndefined();
    await writeFile(file, JSON.stringify({ ...old, published: data([category({ places: ['B03-GF-G-99'] })]) }));
    expect((await publishedVenue()).venue.categories).toHaveLength(1);
  });
  it('gives visitors the app without it when the section is damaged', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await writeFile(file, JSON.stringify({ schemaVersion: 1, draft: emptyVenue(), published: data('broken'), closures: [] }));
    expect((await publishedVenue()).venue.categories).toBeUndefined(); await expect(readVenueState()).rejects.toThrow(/categories/);
  });
});
