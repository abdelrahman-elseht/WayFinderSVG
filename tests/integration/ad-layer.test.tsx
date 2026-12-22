// @vitest-environment jsdom
// The ad layer over a page (T104 to T106): waking takes the whole gesture, any key wakes, focus lands on the first control.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AdLayer, { WAKE_CLICK_GRACE_MS, WAKE_MAX_MS, type WokenBy } from '../../apps/web/components/ads/AdLayer';
import type { LoopAd } from '../../apps/web/lib/ad-loop';

const ads: LoopAd[] = [{ id: 'one', kind: 'image', url: '/sample/one', durationSeconds: 5, name: 'Sample picture' }, { id: 'two', kind: 'video', url: '/sample/two', durationSeconds: 5, name: 'Sample video' }];
const play = vi.fn(async () => {}), pause = vi.fn(), load = vi.fn();
let room: ReturnType<typeof vi.fn>; let covered: boolean[];
const page = (open: boolean, list = ads, wokenBy: WokenBy = null) => <div className="wayfinding-app"><button onClick={room as () => void}>First control</button><AdLayer ads={list} open={open} wokenBy={wokenBy} reducedMotion={false} onCovered={onCovered} files={files} /></div>;
const onCovered = (value: boolean) => { covered.push(value); };
const files = { load: async (ad: LoopAd) => `blob:${ad.id}`, release: vi.fn() };
const settle = () => act(async () => { await vi.advanceTimersByTimeAsync(0); });
/** The browser finishes drawing whatever is being prepared. */
const drawn = async () => { await settle(); for (const image of document.querySelectorAll('img')) fireEvent.load(image); for (const video of document.querySelectorAll('video')) fireEvent.canPlay(video); await settle(); };
beforeEach(() => {
  vi.useFakeTimers(); room = vi.fn(); covered = []; files.release.mockClear(); play.mockClear(); pause.mockClear(); load.mockClear();
  Object.defineProperties(HTMLMediaElement.prototype, { play: { configurable: true, value: play }, pause: { configurable: true, value: pause }, load: { configurable: true, value: load } });
});
afterEach(() => { cleanup(); vi.useRealTimers(); });
const layer = () => screen.queryByTestId('ad-layer');
const open = async () => { const view = render(page(true)); await drawn(); return view; };

describe('ad layer', () => {
  it('covers the page only once an ad can be drawn, and says so in both languages', async () => {
    render(page(true)); await settle(); expect(layer()!.hasAttribute('data-covering')).toBe(false);
    await drawn(); expect(layer()!.hasAttribute('data-covering')).toBe(true); expect(covered.at(-1)).toBe(true);
    const dialog = screen.getByRole('dialog', { name: /Touch the screen or press any key to open the map.*المس الشاشة/ }); expect(document.activeElement).toBe(dialog);
  });
  it('plays a video muted, looping and only while it shows, and gives its decoder back', async () => {
    await open(); await drawn(); const video = document.querySelector('video')!;
    expect(video.muted).toBe(true); expect(video.loop).toBe(true); expect(play).not.toHaveBeenCalled();
    await act(async () => { await vi.advanceTimersByTimeAsync(5000); }); expect(play).toHaveBeenCalledTimes(1);
    await drawn(); await act(async () => { await vi.advanceTimersByTimeAsync(5500); }); expect(document.contains(video)).toBe(false); expect(video.hasAttribute('src')).toBe(false); expect(load).toHaveBeenCalled();
  });
  it('a touch removes the ads at once but keeps its click away from the page (T105)', async () => {
    const view = await open();
    view.rerender(page(false, ads, 'pointer')); // the idle controller heard the touch and closed the layer
    expect(document.querySelector('img')).toBeNull(); expect(covered.at(-1)).toBe(false); expect(layer()!.hasAttribute('data-held')).toBe(true); // the sheet is still under the finger
    fireEvent.pointerUp(layer()!); fireEvent.click(layer()!); expect(layer()).toBeNull(); expect(room).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('First control')); expect(room).toHaveBeenCalledTimes(1);
  });
  it('a long press, a touch without a click and a cancelled touch all end cleanly', async () => {
    const view = await open(); view.rerender(page(false, ads, 'pointer'));
    await act(async () => { await vi.advanceTimersByTimeAsync(5000); }); expect(layer()).not.toBeNull();
    fireEvent.pointerUp(layer()!); await act(async () => { await vi.advanceTimersByTimeAsync(WAKE_CLICK_GRACE_MS); }); expect(layer()).toBeNull();
    view.rerender(page(true)); await drawn(); view.rerender(page(false, ads, 'pointer')); fireEvent.pointerCancel(layer()!); expect(layer()).toBeNull();
  });
  it('never leaves a dead screen when the end of the gesture is lost', async () => {
    for (const cause of ['pointer', 'key'] as const) { const view = await open(); view.rerender(page(false, ads, cause)); expect(layer()).not.toBeNull(); await act(async () => { await vi.advanceTimersByTimeAsync(WAKE_MAX_MS); }); expect(layer()).toBeNull(); view.unmount(); }
  });
  it('any key wakes, does not reach the page, and leaves the focus on the first control (T106)', async () => {
    const view = await open(); const seen = vi.fn(); document.addEventListener('keydown', seen);
    view.rerender(page(false, ads, 'key')); fireEvent.keyDown(layer()!, { key: 'Enter', repeat: true });
    expect(seen).not.toHaveBeenCalled(); expect(room).not.toHaveBeenCalled();
    fireEvent.keyUp(layer()!, { key: 'Enter' }); expect(layer()).toBeNull(); expect(document.activeElement).toBe(screen.getByText('First control'));
    fireEvent.keyDown(document.body, { key: 'Tab' }); expect(seen).toHaveBeenCalledTimes(1); document.removeEventListener('keydown', seen);
  });
  it('a mouse move wakes with nothing left behind', async () => { const view = await open(); view.rerender(page(false)); expect(layer()).toBeNull(); expect(files.release).toHaveBeenCalled(); });
  it('a broken picture is skipped, and with none left the page shows', async () => {
    render(page(true, [ads[0]])); await settle(); fireEvent.error(document.querySelector('img')!); await settle(); expect(layer()!.hasAttribute('data-covering')).toBe(false);
  });
  it('starts again from the first ad at the next rest', async () => {
    const view = await open(); await drawn(); await act(async () => { await vi.advanceTimersByTimeAsync(5000); }); expect(document.querySelector('.is-shown')!.tagName).toBe('VIDEO');
    view.rerender(page(false)); view.rerender(page(true)); await drawn(); expect(document.querySelector('.is-shown')!.tagName).toBe('IMG');
  });
});
