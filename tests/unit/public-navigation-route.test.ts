import { afterEach, describe, expect, it, vi } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';
import { GET } from '../../apps/web/app/api/navigation/[floorId]/route';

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

