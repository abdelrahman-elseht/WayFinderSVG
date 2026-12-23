// Ownership: who can get the drafts of the CMS preview (D169), what the preview addresses answer, and that the published addresses stay as they were.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import groundGraph from '../../data/buildings/B03/GF.graph.json';
import { GET as draftVenue, POST as draftAll } from '../../apps/web/app/api/admin/preview/route';
import { GET as draftFloor } from '../../apps/web/app/api/admin/preview/navigation/[floorId]/route';
import { GET as publicFloor } from '../../apps/web/app/api/navigation/[floorId]/route';
import { GET as publicVenue } from '../../apps/web/app/api/venue/route';
import { contentRevision, readContentState, writeContentState } from '../../apps/web/lib/content-store';
import { readVenueState, saveVenueDraft, venueRevision } from '../../apps/web/lib/venue-store';
import { config } from '../../apps/web/proxy';

const headers = vi.hoisted(() => ({ value: new Headers() }));
vi.mock('next/headers', () => ({ headers: async () => headers.value }));
vi.mock('next/navigation', () => ({ redirect: (to: string) => { throw new Error(`redirect:${to}`); }, useRouter: () => ({}) }));

const signedIn = { authorization: `Basic ${Buffer.from('test-admin:test-password').toString('base64')}` };
const SECRET = 'Draft only sentence';
const LABEL = 'Draft only label';
let directory = '';
const floor = (floorId: string) => ({ params: Promise.resolve({ floorId }) });
const get = (url: string, extra: Record<string, string> = {}) => new Request(`http://localhost${url}`, { headers: extra });
const post = (body: unknown, extra: Record<string, string> = signedIn) => new Request('http://localhost/api/admin/preview', { method: 'POST', headers: { 'content-type': 'application/json', 'x-cms-editor': '1', ...extra }, body: JSON.stringify(body) });

beforeEach(async () => {
  directory = await mkdtemp(path.join(os.tmpdir(), 'wayfinding-preview-'));
  for (const [key, name] of [['NAVIGATION', 'nav.json'], ['CONTENT', 'content.json'], ['VENUE', 'venue.json'], ['SETTINGS', 'kiosk.json']]) vi.stubEnv(`WAYFINDING_${key}_STORE`, path.join(directory, name));
  vi.stubEnv('WAYFINDING_ADMIN_USER', 'test-admin'); vi.stubEnv('WAYFINDING_ADMIN_PASSWORD', 'test-password');
  const content = await readContentState('GF');
  await writeContentState({ ...content, draft: content.draft.map((item, index) => index ? item : { ...item, description: { ...item.description, en: SECRET } }) }, contentRevision(content, 'GF'), 'GF');
  const venue = await readVenueState();
  await saveVenueDraft({ ...venue.draft, settings: { ...venue.draft.settings, offersLabel: { en: LABEL, ar: 'عروض' } } }, venueRevision(venue));
});
afterEach(async () => { vi.unstubAllEnvs(); headers.value = new Headers(); await rm(directory, { recursive: true, force: true }); });

describe('CMS preview access', () => {
  it('refuses every draft address without the admin sign-in', async () => {
    const wrong = { authorization: `Basic ${Buffer.from('test-admin:nope').toString('base64')}` };
    for (const extra of [{}, wrong]) {
      for (const response of [await draftVenue(get('/api/admin/preview', extra)), await draftAll(post({}, extra)), await draftFloor(get('/api/admin/preview/navigation/GF', extra), floor('GF'))]) {
        expect(response.status).toBe(401);
        const text = await response.text();
        expect(text).not.toContain(SECRET); expect(text).not.toContain(LABEL);
      }
    }
    expect(config.matcher).toContain('/api/admin/:path*');
    const { default: page } = await import('../../apps/web/app/cms/preview/page');
    await expect(page({ searchParams: Promise.resolve({}) })).rejects.toThrow('redirect:/admin');
  });

  it('answers the drafts to staff without letting them be stored, and leaves the published answers alone', async () => {
    const venue = await draftVenue(get('/api/admin/preview', signedIn));
    expect(venue.headers.get('cache-control')).toBe('no-store');
    expect((await venue.json() as { venue: { settings: { offersLabel: { en: string } } } }).venue.settings.offersLabel.en).toBe(LABEL);
    const draft = await draftFloor(get('/api/admin/preview/navigation/GF', signedIn), floor('GF'));
    expect(draft.headers.get('cache-control')).toBe('no-store');
    expect(await draft.text()).toContain(SECRET);
    expect(await (await publicFloor(get('/api/navigation/GF'), floor('GF'))).text()).not.toContain(SECRET);
    expect(await (await publicVenue(get('/api/venue'))).text()).not.toContain(LABEL);
  });

  it('draws an unsaved map path graph in the preview only, shaped as visitors would get it', async () => {
    const before = await (await publicFloor(get('/api/navigation/GF'), floor('GF'))).text();
    const graph = { ...groundGraph, edges: groundGraph.edges.slice(1) };
    const response = await draftAll(post({ graphs: { GF: { graph } } }));
    expect(response.status).toBe(200);
    const data = await response.json() as { floors: Record<string, { bundle: { graph: { edges: unknown[]; adminAuthoring?: unknown } } }> };
    expect(data.floors.GF.bundle.graph.edges).toHaveLength(groundGraph.edges.length - 1);
    expect(data.floors.GF.bundle.graph.adminAuthoring).toBeUndefined();
    expect(await (await publicFloor(get('/api/navigation/GF'), floor('GF'))).text()).toBe(before);
  });

  it('says so, and shows nothing, when a draft cannot be read', async () => {
    const response = await draftAll(post({ graphs: { GF: { graph: { nodes: 'broken' } } } }));
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ error: 'The draft could not be loaded.' });
    expect((await draftAll(post({}, { ...signedIn, 'x-cms-editor': '' }))).status).toBe(403);
  });
});
