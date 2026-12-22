import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { mkdtemp, readdir, readlink, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { GET, HEAD } from '../../apps/web/app/api/media/[name]/route';
import { parseRange } from '../../apps/web/lib/media-range';

describe('parseRange', () => {
  it('reads open, closed and suffix ranges, clipped to the file', () => {
    expect(parseRange('bytes=0-1', 1000)).toEqual({ start: 0, end: 1 }); // Safari's first request
    expect(parseRange('bytes=0-', 1000)).toEqual({ start: 0, end: 999 });
    expect(parseRange('bytes=900-5000', 1000)).toEqual({ start: 900, end: 999 });
    expect(parseRange('bytes=-100', 1000)).toEqual({ start: 900, end: 999 });
    expect(parseRange('bytes=-5000', 1000)).toEqual({ start: 0, end: 999 });
  });
  it('ignores what a server may ignore', () => {
    for (const header of [null, '', 'bytes=-', 'items=0-1', 'bytes=0-1,5-6', 'bytes=5-2', 'bytes=a-b']) expect(parseRange(header, 1000), String(header)).toBeNull();
  });
  it('refuses a range outside the file', () => {
    expect(parseRange('bytes=1000-', 1000)).toBe('unsatisfiable');
    expect(parseRange('bytes=-0', 1000)).toBe('unsatisfiable');
  });
});

describe('GET /api/media/[name]', () => {
  const name = `${'a'.repeat(64)}.mp4`; const size = 300_001; const bytes = Uint8Array.from({ length: size }, (_, index) => index % 251);
  let directory = '';
  beforeAll(async () => { directory = await mkdtemp(path.join(os.tmpdir(), 'wayfinding-range-')); vi.stubEnv('WAYFINDING_MEDIA_STORE', directory); await writeFile(path.join(directory, name), bytes); });
  afterAll(async () => { vi.unstubAllEnvs(); await rm(directory, { recursive: true, force: true }); });
  const context = (value = name) => ({ params: Promise.resolve({ name: value }) });
  const request = (headers: Record<string, string> = {}, method = 'GET') => new Request(`http://localhost/api/media/${name}`, { method, headers });
  const body = async (response: Response) => new Uint8Array(await response.arrayBuffer());
  const openFiles = async () => (await Promise.all((await readdir('/proc/self/fd')).map(fd => readlink(`/proc/self/fd/${fd}`).catch(() => '')))).filter(target => target.endsWith(name)).length;

  it('serves the whole file, says ranges are welcome, and keeps the long cache', async () => {
    const response = await GET(request(), context());
    expect(response.status).toBe(200); expect(response.headers.get('content-type')).toBe('video/mp4');
    expect(response.headers.get('accept-ranges')).toBe('bytes'); expect(response.headers.get('content-length')).toBe(String(size));
    expect(response.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
    expect(Buffer.from(await body(response)).equals(Buffer.from(bytes))).toBe(true);
  });
  it('answers a range with 206 and exactly those bytes, also across read chunks', async () => {
    const first = await GET(request({ range: 'bytes=0-1' }), context());
    expect(first.status).toBe(206); expect(first.headers.get('content-range')).toBe(`bytes 0-1/${size}`); expect(await body(first)).toEqual(bytes.slice(0, 2));
    const middle = await GET(request({ range: 'bytes=65000-200000' }), context());
    expect(middle.headers.get('content-length')).toBe('135001'); expect(Buffer.from(await body(middle)).equals(Buffer.from(bytes.slice(65_000, 200_001)))).toBe(true);
    const tail = await GET(request({ range: 'bytes=-10' }), context()); expect(await body(tail)).toEqual(bytes.slice(-10));
  });
  it('answers 416 with the size when the range is outside the file', async () => {
    const response = await GET(request({ range: `bytes=${size}-` }), context());
    expect(response.status).toBe(416); expect(response.headers.get('content-range')).toBe(`bytes */${size}`);
  });
  it('honours If-None-Match and If-Range', async () => {
    const etag = (await HEAD(request({}, 'HEAD'), context())).headers.get('etag')!;
    expect((await GET(request({ 'if-none-match': etag }), context())).status).toBe(304);
    expect((await GET(request({ range: 'bytes=0-1', 'if-range': etag }), context())).status).toBe(206);
    expect((await GET(request({ range: 'bytes=0-1', 'if-range': '"other"' }), context())).status).toBe(200);
  });
  it('HEAD gives the size and no body; unknown and unsafe names are 404', async () => {
    const head = await HEAD(request({}, 'HEAD'), context());
    expect(head.status).toBe(200); expect(head.headers.get('content-length')).toBe(String(size)); expect((await body(head)).length).toBe(0);
    for (const bad of [`${'b'.repeat(64)}.mp4`, '../secret.mp4', 'x.svg']) expect((await GET(request(), context(bad))).status, bad).toBe(404);
  });
  it.skipIf(process.platform !== 'linux')('closes the file when it ends and when the client leaves half way', async () => {
    await body(await GET(request(), context())); expect(await openFiles()).toBe(0);
    const reader = (await GET(request(), context())).body!.getReader();
    await reader.read(); expect(await openFiles()).toBe(1);
    await reader.cancel(); expect(await openFiles()).toBe(0);
  });
});
