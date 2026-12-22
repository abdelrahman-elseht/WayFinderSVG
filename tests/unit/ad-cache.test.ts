import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { adFile, keepAdFiles } from '../../apps/web/lib/ad-cache';

const url = (name: string) => `/api/media/${name}.avif`;
let stored: Map<string, Response>; let get: ReturnType<typeof vi.fn>;
beforeEach(() => {
  stored = new Map();
  vi.stubGlobal('caches', { open: async () => ({
    match: async (key: string) => stored.get(key)?.clone(), put: async (key: string, response: Response) => { stored.set(key, response); },
    keys: async () => [...stored.keys()].map(key => ({ url: `http://localhost${key}` })), delete: async (request: { url: string }) => stored.delete(new URL(request.url).pathname),
  }) });
  get = vi.fn(async (address: string) => new Response(`file ${address}`)); vi.stubGlobal('fetch', get);
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('ad files on the screen', () => {
  it('downloads once and then works without a network', async () => {
    expect(await (await adFile(url('a'))).text()).toBe(`file ${url('a')}`);
    get.mockRejectedValue(new Error('offline'));
    expect(await (await adFile(url('a'))).text()).toBe(`file ${url('a')}`); expect(get).toHaveBeenCalledTimes(1);
  });
  it('shares one download between callers', async () => { await Promise.all([adFile(url('b')), adFile(url('b'))]); expect(get).toHaveBeenCalledTimes(1); });
  it('keeps the published files, drops the others, and a failure does not stop the rest', async () => {
    await adFile(url('old')); get.mockImplementation(async (address: string) => address === url('bad') ? new Response('no', { status: 404 }) : new Response('ok'));
    await keepAdFiles([url('bad'), url('new')]); expect([...stored.keys()]).toEqual([url('new')]);
    await expect(adFile(url('bad'))).rejects.toThrow(/404/);
  });
  it('still loads when the browser has no storage, or it is full', async () => {
    vi.stubGlobal('caches', { open: async () => ({ match: async () => undefined, put: async () => { throw new Error('quota'); } }) }); expect((await adFile(url('c'))).size).toBeGreaterThan(0);
    vi.stubGlobal('caches', undefined); expect((await adFile(url('d'))).size).toBeGreaterThan(0); await keepAdFiles([url('d')]);
  });
});
