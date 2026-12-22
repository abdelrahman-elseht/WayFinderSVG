import { afterEach, describe, expect, it, vi } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';
import secondContent from '@content/B03/02.json';
import { GET } from '../../apps/web/app/api/navigation/[floorId]/route';
import { contentRevision, readContentState, writeContentState } from '../../apps/web/lib/content-store';

let temporaryDirectory = '';

afterEach(async () => {
  vi.unstubAllEnvs();
  if (temporaryDirectory) await rm(temporaryDirectory, { recursive: true, force: true });
  temporaryDirectory = '';
});

describe('public navigation bundle endpoint', () => {
  it('serves stale revisions without cache and matching revisions immutably', async () => {
    temporaryDirectory = await mkdtemp(path.join(os.tmpdir(), 'wayfinding-public-navigation-'));
    vi.stubEnv('WAYFINDING_NAVIGATION_STORE', path.join(temporaryDirectory, 'navigation.json'));
    vi.stubEnv('WAYFINDING_CONTENT_STORE', path.join(temporaryDirectory, 'content.json'));

    const stale = await GET(new Request('http://localhost/api/navigation/01?revision=stale'), {
      params: Promise.resolve({ floorId: '01' }),
    });
    const payload = await stale.json() as { revision: string; bundle: { graph: { edges: unknown[] }; floorData: { floor: { mapAsset: string } } } };
    expect(stale.status).toBe(409);
    expect(stale.headers.get('cache-control')).toBe('no-store');
    expect(payload.bundle.graph.edges.length).toBeGreaterThan(0);
    expect(payload.bundle.floorData.floor.mapAsset).toMatch(/\?v=[a-f0-9]{16}$/);

    const current = await GET(new Request(`http://localhost/api/navigation/01?revision=${payload.revision}`), {
      params: Promise.resolve({ floorId: '01' }),
    });
    expect(current.status).toBe(200);
    expect(current.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
  });

  it('serves published CMS content on the second floor, and the canonical content until there is any', async () => {
    temporaryDirectory = await mkdtemp(path.join(os.tmpdir(), 'wayfinding-public-navigation-'));
    vi.stubEnv('WAYFINDING_NAVIGATION_STORE', path.join(temporaryDirectory, 'navigation.json'));
    vi.stubEnv('WAYFINDING_CONTENT_STORE', path.join(temporaryDirectory, 'content.json'));
    const load = async () => (await GET(new Request('http://localhost/api/navigation/02'), { params: Promise.resolve({ floorId: '02' }) })).json() as Promise<{ revision: string; bundle: { contents: { description: { en: string } }[] } }>;
    const original = await load();
    expect(original.bundle.contents).toEqual(secondContent);
    const state = await readContentState('02');
    const edited = structuredClone(state.draft); edited[0].description.en = 'Published on the second floor';
    await writeContentState({ ...state, draft: edited, published: edited }, contentRevision(state), '02');
    const changed = await load();
    expect(changed.bundle.contents[0].description.en).toBe('Published on the second floor');
    expect(changed.revision).not.toBe(original.revision);
  });

  // D058: brotli is built once in the background; gzip is served until it is ready.
  it('serves gzip at once and brotli once it is ready', async () => {
    temporaryDirectory = await mkdtemp(path.join(os.tmpdir(), 'wayfinding-public-navigation-'));
    vi.stubEnv('WAYFINDING_NAVIGATION_STORE', path.join(temporaryDirectory, 'navigation.json'));
    vi.stubEnv('WAYFINDING_CONTENT_STORE', path.join(temporaryDirectory, 'content.json'));
    const get = (encoding: string) => GET(new Request('http://localhost/api/navigation/02', { headers: { 'accept-encoding': encoding } }), { params: Promise.resolve({ floorId: '02' }) });
    const decode = async (response: Response) => {
      const body = Buffer.from(await response.arrayBuffer());
      return JSON.parse((response.headers.get('content-encoding') === 'br' ? brotliDecompressSync(body) : gunzipSync(body)).toString()) as { revision: string };
    };

    const first = await get('gzip, deflate, br');
    expect(first.headers.get('content-encoding')).toBe('gzip');
    const brotliOnly = await get('br');
    expect(brotliOnly.headers.get('content-encoding')).toBe('br');
    const later = await get('gzip, deflate, br');
    expect(later.headers.get('content-encoding')).toBe('br');
    expect(later.headers.get('vary')).toBe('Accept-Encoding');
    const [a, b] = await Promise.all([decode(first), decode(later)]);
    expect(b).toEqual(a);
    expect((await get('identity')).headers.get('content-encoding')).toBeNull();
  }, 60000);
});

