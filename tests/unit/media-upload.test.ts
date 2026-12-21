import { afterEach, describe, expect, it, vi } from 'vitest';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { MAX_MEDIA_BYTES, isAvifBytes, readStoredMedia, storeMedia, validateMediaUpload } from '../../apps/web/lib/media-upload';

let directory = '';
afterEach(async () => { vi.unstubAllEnvs(); if (directory) await rm(directory, { recursive: true, force: true }); directory = ''; });

describe('CMS media storage', () => {
  it('rejects unsupported MIME, mismatched extension, unsafe names, and oversized media', () => {
    for (const input of [
      { name: 'a.svg', type: 'image/svg+xml', size: 1 },
      { name: 'a.png', type: 'image/jpeg', size: 1 },
      { name: '../a.jpg', type: 'image/jpeg', size: 1 },
      { name: 'a.jpg', type: 'image/jpeg', size: MAX_MEDIA_BYTES + 1 },
    ]) expect(() => validateMediaUpload(input)).toThrow();
  });

  it('writes only signature-matching bytes under an opaque name and serves them back', async () => {
    directory = await mkdtemp(path.join(os.tmpdir(), 'wayfinding-media-'));
    vi.stubEnv('WAYFINDING_MEDIA_STORE', directory);
    const file = new File([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1])], 'floor.png', { type: 'image/png' });
    const result = await storeMedia(file);
    expect(result.url).toMatch(/^\/api\/media\/[a-f0-9]{64}\.png$/);
    const name = result.url.split('/').at(-1)!;
    expect((await readStoredMedia(name))?.type).toBe('image/png');
    expect((await readFile(path.join(directory, name))).subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    await expect(storeMedia(new File(['not png'], 'fake.png', { type: 'image/png' }))).rejects.toThrow(/contents/);
    expect(await readStoredMedia('../secret.png')).toBeNull();
  });

  it('accepts AVIF by MIME and .avif extension, and rejects a mismatched extension', () => {
    expect(validateMediaUpload({ name: 'room.avif', type: 'image/avif', size: 100 })).toBe('.avif');
    expect(() => validateMediaUpload({ name: 'room.webp', type: 'image/avif', size: 100 })).toThrow(/extension/);
    expect(() => validateMediaUpload({ name: 'room.avif', type: 'image/heic', size: 100 })).toThrow(/Unsupported/);
  });

  it('recognises AVIF only by an ISO BMFF ftyp box with an avif/avis brand', () => {
    const ftyp = (major: string, compatible: string[], size?: number) => {
      const brands = [major, '\0\0\0\0', ...compatible]; const length = size ?? 8 + brands.length * 4;
      const bytes = new Uint8Array(Math.max(length, 8 + brands.length * 4) + 8);
      new DataView(bytes.buffer).setUint32(0, length); bytes.set(new TextEncoder().encode('ftyp'), 4);
      brands.forEach((brand, index) => bytes.set(brand === '\0\0\0\0' ? [0, 0, 0, 0] : new TextEncoder().encode(brand), 8 + index * 4));
      return bytes;
    };
    expect(isAvifBytes(ftyp('avif', ['mif1', 'miaf']))).toBe(true);
    expect(isAvifBytes(ftyp('avis', ['msf1']))).toBe(true);
    expect(isAvifBytes(ftyp('mif1', ['miaf', 'avif']))).toBe(true); // avif only as a compatible brand
    expect(isAvifBytes(ftyp('mp42', ['isom']))).toBe(false); // a normal MP4
    expect(isAvifBytes(ftyp('heic', ['mif1']))).toBe(false);
    expect(isAvifBytes(new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3, 4, 5, 6, 7, 8]))).toBe(false);
    expect(isAvifBytes(new Uint8Array(0))).toBe(false);
    const wrongBox = ftyp('avif', []); wrongBox.set(new TextEncoder().encode('moov'), 4);
    expect(isAvifBytes(wrongBox)).toBe(false);
    const hugeBox = ftyp('mif1', ['miaf']); new DataView(hugeBox.buffer).setUint32(0, 0x7fffffff);
    expect(isAvifBytes(hugeBox)).toBe(false); // box size beyond the file
  });

  it('stores AVIF bytes under a .avif hash name, serves them as image/avif, and rejects non-AVIF bytes', async () => {
    directory = await mkdtemp(path.join(os.tmpdir(), 'wayfinding-media-'));
    vi.stubEnv('WAYFINDING_MEDIA_STORE', directory);
    const bytes = new Uint8Array(32); new DataView(bytes.buffer).setUint32(0, 24); bytes.set(new TextEncoder().encode('ftypavif'), 4); bytes.set(new TextEncoder().encode('mif1'), 16);
    const result = await storeMedia(new File([bytes], 'room.avif', { type: 'image/avif' }));
    expect(result.url).toMatch(/^\/api\/media\/[a-f0-9]{64}\.avif$/);
    expect(result.type).toBe('image/avif');
    expect((await readStoredMedia(result.url.split('/').at(-1)!))?.type).toBe('image/avif');
    await expect(storeMedia(new File(['plain text, not avif at all'], 'fake.avif', { type: 'image/avif' }))).rejects.toThrow(/contents/);
    const mp4 = new Uint8Array(32); new DataView(mp4.buffer).setUint32(0, 24); mp4.set(new TextEncoder().encode('ftypmp42'), 4); mp4.set(new TextEncoder().encode('isom'), 16);
    await expect(storeMedia(new File([mp4], 'video-as-image.avif', { type: 'image/avif' }))).rejects.toThrow(/contents/);
  });
});
