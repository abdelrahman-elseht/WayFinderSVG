import { describe, expect, it } from 'vitest';
import { uploadedLine, type CompressionOutcome } from '../../apps/web/lib/media-compress/plan';
import { MAX_MEDIA_BYTES, MAX_VIDEO_BYTES, validateMediaUpload } from '../../apps/web/lib/media-upload';
import { VIDEO_MAX_BYTES } from '../../apps/web/lib/media-compress/constants';
import config from '../../apps/web/next.config.mjs';
import { Checker } from '../../apps/web/lib/venue/check';
import { checkAds } from '../../apps/web/lib/venue/ads';

const hash = 'a'.repeat(64);
describe('upload limits', () => {
  it('takes videos to 60 MB and pictures to 20 MB', () => {
    expect(MAX_VIDEO_BYTES).toBe(VIDEO_MAX_BYTES);
    expect(validateMediaUpload({ name: 'a.mp4', type: 'video/mp4', size: MAX_VIDEO_BYTES })).toBe('.mp4');
    expect(() => validateMediaUpload({ name: 'a.mp4', type: 'video/mp4', size: MAX_VIDEO_BYTES + 1 })).toThrow('60 MB');
    expect(() => validateMediaUpload({ name: 'a.avif', type: 'image/avif', size: MAX_MEDIA_BYTES + 1 })).toThrow('20 MB');
  });
  it('lets a request that large through the proxy', () => {
    const limit = (config as { experimental?: { proxyClientMaxBodySize?: string } }).experimental?.proxyClientMaxBodySize;
    expect(Number.parseInt(limit!, 10) * 1024 * 1024).toBeGreaterThan(MAX_VIDEO_BYTES + 64_000);
  });
});

describe('the newer-codec copies of an ad', () => {
  const ad = { id: 'ad-1', name: 'A', kind: 'video', url: `/api/media/${hash}.mp4`, poster: null, durationSeconds: 10, active: true };
  const type = 'video/webm; codecs="av01.0.08M.08"';
  const read = (value: unknown) => { const check = new Checker('ads', {} as ConstructorParameters<typeof Checker>[1]); const ads = checkAds([value], check); return { ads, problems: check.problems }; };
  it('keeps uploaded files', () => {
    const { ads, problems } = read({ ...ad, sources: [{ type, url: `/api/media/${hash}.webm` }] });
    expect(problems).toEqual([]);
    expect(ads[0]!.sources).toEqual([{ type, url: `/api/media/${hash}.webm` }]);
    expect(read(ad).ads[0]).not.toHaveProperty('sources');
  });
  it('refuses outside addresses and types', () => {
    expect(read({ ...ad, sources: [{ type, url: 'https://example.com/a.webm' }] }).problems).not.toEqual([]);
    expect(read({ ...ad, sources: [{ type: 'text/html', url: `/api/media/${hash}.webm` }] }).problems).not.toEqual([]);
  });
});

describe('what the editor is told after a video', () => {
  const file = new File(['x'], 'a.mp4', { type: 'video/mp4' });
  const outcome = (video: CompressionOutcome['video']): CompressionOutcome => ({ file, compressed: true, originalBytes: 9_000_000, outputBytes: 2_000_000, format: 'MP4 H.264 + AV1', width: 1920, height: 1080, notes: [], durationMs: 1, video });
  it('gives both sizes, the quality and the codecs', () => {
    const line = uploadedLine(outcome({ kept: false, reduced: null, score: { mean: .9876, p5: .9821 }, modern: { file: new File([new Uint8Array(1024)], 'a.webm'), type: 'video/webm', label: 'AV1', score: null } }));
    expect(line).toContain('8.6 MB → 1.9 MB + 1.0 KB AV1');
    expect(line).toContain('SSIM 0.988, worst 0.982');
  });
  it('never reduces the quality in silence', () => {
    expect(uploadedLine(outcome({ kept: false, reduced: 'QUALITY REDUCED to stay under 60 MB', score: null, modern: null }))).toContain('QUALITY REDUCED to stay under 60 MB / تم خفض الجودة');
  });
  it('says when the picture is the original one', () => {
    expect(uploadedLine(outcome({ kept: true, reduced: null, score: null, modern: null }))).toContain('picture unchanged');
  });
});
