import { describe, expect, it } from 'vitest';
import { pickVideo, playsWell } from '../../apps/web/lib/video-source';

const sources = [{ type: 'video/webm; codecs="av01.0.08M.08"', url: '/api/media/modern.webm' }];
const answer = (supported: boolean, smooth: boolean, powerEfficient: boolean) => async () => ({ supported, smooth, powerEfficient });

describe('which file a device plays', () => {
  it('takes the newer codec only when it plays well', () => {
    expect(playsWell({ supported: true, smooth: true, powerEfficient: true }, true)).toBe(true);
    expect(playsWell({ supported: true, smooth: true, powerEfficient: false }, false)).toBe(true);
    expect(playsWell({ supported: true, smooth: true, powerEfficient: false }, true)).toBe(false);
    expect(playsWell({ supported: true, smooth: false, powerEfficient: true }, false)).toBe(false);
    expect(playsWell({ supported: false, smooth: true, powerEfficient: true }, false)).toBe(false);
  });
  it('falls back to the H.264 address', async () => {
    expect(await pickVideo('/a.mp4', sources, answer(true, true, true), true)).toBe('/api/media/modern.webm');
    expect(await pickVideo('/a.mp4', sources, answer(true, true, false), true)).toBe('/a.mp4');
    expect(await pickVideo('/a.mp4', sources, answer(false, false, false), false)).toBe('/a.mp4');
    expect(await pickVideo('/a.mp4', undefined, answer(true, true, true), false)).toBe('/a.mp4');
  });
});
