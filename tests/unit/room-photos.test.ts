import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { isAvifBytes } from '../../apps/web/lib/media-upload';

// Real room photographs supplied by the user (academy photo set), compressed with the CMS browser pipeline (docs/DECISIONS.md D059 amendment).
const root = path.resolve(__dirname, '../..');
const mediaDir = path.join(root, 'apps/web/public/media/rooms');
const readJson = (file: string) => JSON.parse(readFileSync(path.join(root, file), 'utf8'));
const content: Record<string, any[]> = { GF: readJson('content/B03/GF.json'), '01': readJson('content/B03/01.json'), '02': readJson('content/B03/02.json') };
const sources = readJson('content/B03/photo-sources.json') as { photos: any[] };

const PHOTO_ROOMS = [
  'GF-G-05', 'GF-G-07', 'GF-G-15', 'GF-G-16', 'GF-G-18', 'GF-G-24', 'GF-G-30', 'GF-G-43', 'GF-G-47',
  '01-F-08', '01-F-09', '01-F-11', '01-F-20', '01-F-21', '01-F-31', '01-F-33', '01-F-34', '01-F-35',
  '01-F-36', '01-F-50', '01-F-51', '01-F-52', '01-F-54', '01-F-55', '02-S-11',
].map(key => `B03-${key}`);
const MAX_BYTES = 72 * 1024;
const all = Object.values(content).flat();
const byId = new Map(all.map(room => [room.id as string, room]));

describe('room photographs', () => {
  it('lists the 25 approved rooms', () => {
    expect(PHOTO_ROOMS).toHaveLength(25);
    expect(new Set(PHOTO_ROOMS).size).toBe(25);
  });

  it.each(PHOTO_ROOMS)('%s has a local photo with bilingual alt text', id => {
    const room = byId.get(id)!;
    expect(room, `${id} content entry`).toBeDefined();
    expect(room.image).toMatch(/^\/media\/rooms\/[a-z]-\d{2}\.[0-9a-f]{10}\.avif$/);
    expect(typeof room.imageAlt.en).toBe('string');
    expect(room.imageAlt.en).toMatch(/^Photo of the \S/);
    expect(room.imageAlt.ar).toMatch(/^صورة \S/);
  });

  it('every referenced file exists, is a valid AVIF and stays within the rescue cap', () => {
    for (const id of PHOTO_ROOMS) {
      const file = path.join(mediaDir, path.basename(byId.get(id)!.image));
      expect(existsSync(file), file).toBe(true);
      const bytes = new Uint8Array(readFileSync(file));
      expect(isAvifBytes(bytes), `${id} is AVIF`).toBe(true);
      expect(bytes.length, `${id} size`).toBeLessThanOrEqual(MAX_BYTES);
      expect(bytes.length).toBeGreaterThan(1000);
    }
  });

  it('has no room photo files other than the referenced ones', () => {
    const referenced = new Set(PHOTO_ROOMS.map(id => path.basename(byId.get(id)!.image)));
    expect(readdirSync(mediaDir).sort()).toEqual([...referenced].sort());
  });

  it('sets no image on any other room', () => {
    const others = all.filter(room => !PHOTO_ROOMS.includes(room.id));
    expect(others.length).toBeGreaterThan(100);
    for (const room of others) expect(room.image, room.id).toBeNull();
  });

  it('has one provenance entry per photo that matches the file on disk', () => {
    expect(sources.photos).toHaveLength(25);
    expect(sources.photos.map(p => p.roomId).sort()).toEqual([...PHOTO_ROOMS].sort());
    for (const entry of sources.photos) {
      const room = byId.get(entry.roomId)!;
      expect(`/media/rooms/${entry.outputFile}`).toBe(room.image);
      const bytes = readFileSync(path.join(mediaDir, entry.outputFile));
      const hash = createHash('sha256').update(bytes).digest('hex');
      expect(hash).toBe(entry.outputSha256);
      expect(entry.outputFile.split('.')[1]).toBe(hash.slice(0, 10));
      expect(bytes.length).toBe(entry.outputBytes);
      expect(entry.originalSha256).toMatch(/^[0-9a-f]{64}$/);
      for (const key of ['driveFolderId', 'driveFolderNameAr', 'originalFileName', 'originalFileId', 'compressedOn', 'source']) expect(entry[key], `${entry.roomId} ${key}`).toBeTruthy();
      expect(entry.ssim).toBeGreaterThanOrEqual(0.96);
      expect(entry.degraded).toBe(false);
    }
  });
});
