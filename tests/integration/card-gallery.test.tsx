// @vitest-environment jsdom
// The pictures and videos in the room card (components/room-popup/CardGallery.tsx) and their large view (MediaViewer.tsx). A video plays only in the viewer. jsdom plays no media:
// play, pause and load are stubbed to send the events a browser sends; the animations and the layout are checked in tests/e2e/card-gallery.qa.spec.ts.
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Floor, MediaItem, Room, RoomContent } from '@wayfinding/map-engine';
import { a11yStore } from '../../apps/web/components/a11y/a11y-store';
import { useIdleHeld } from '../../apps/web/components/idle/idleStore';
import { RoomPopupCard } from '../../apps/web/components/room-popup/RoomPopupCard';
import { NO_CARD_SPEECH, type CardSpeechController } from '../../apps/web/components/room-popup/cardSpeech';
import { MAX_UPSCALE, fitMedia } from '../../apps/web/components/room-popup/MediaViewer';
import { pauseCardMedia, swipedIndex } from '../../apps/web/components/room-popup/media-playback';
import gf from '../../data/buildings/B03/GF.json';

const room = gf.rooms.find(item => item.id === 'B03-GF-G-43') as unknown as Room;
const floor = gf.floor as unknown as Floor;
const picture = (name: string): MediaItem => ({ kind: 'image', url: `/media/${name}.avif`, alt: { en: `Picture ${name}`, ar: `صورة ${name}` } });
const VIDEO: MediaItem = { kind: 'video', url: '/media/clip.mp4', poster: '/media/clip.avif', alt: { en: 'A clip', ar: 'مقطع' } };
const content = (media?: MediaItem[], image: string | null = null): RoomContent => ({ id: room.contentRef, description: { en: 'Text.', ar: 'نص.' }, placeholder: false, image, imageAlt: { en: 'Alt', ar: 'بديل' }, ...(media ? { media } : {}) });
const speech = { ...NO_CARD_SPEECH, pause: vi.fn() } as CardSpeechController & { pause: ReturnType<typeof vi.fn> };
function Held() { return <span data-testid="held">{String(useIdleHeld())}</span>; }
const card = (value: RoomContent, language: 'en' | 'ar' = 'en') => render(<><Held /><RoomPopupCard room={room} content={value} floor={floor} language={language} speech={speech} onClose={() => {}} /></>);
const gallery = () => screen.getByTestId('card-gallery');
const at = () => gallery().dataset.index;
const swipe = (element: Element, dx: number, dy = 0) => {
  fireEvent.pointerDown(element, { pointerId: 1, button: 0, clientX: 200, clientY: 100 });
  fireEvent.pointerMove(element, { pointerId: 1, clientX: 200 + dx, clientY: 100 + dy });
  fireEvent.pointerUp(element, { pointerId: 1, clientX: 200 + dx, clientY: 100 + dy });
};
const tap = (element: Element) => swipe(element, 0);
const viewer = () => screen.findByRole('dialog', { name: 'Pictures and videos' });

beforeAll(() => {
  // jsdom has no PointerEvent: without it the coordinates of the swipe are lost.
  if (!window.PointerEvent) window.PointerEvent = class extends MouseEvent { pointerId: number; constructor(type: string, init: PointerEventInit = {}) { super(type, init); this.pointerId = init.pointerId ?? 0; } } as typeof PointerEvent;
});
let paused: WeakMap<HTMLMediaElement, boolean>;
beforeEach(() => {
  paused = new WeakMap(); speech.pause.mockClear();
  Object.defineProperty(HTMLMediaElement.prototype, 'paused', { configurable: true, get() { return paused.get(this) ?? true; } });
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function (this: HTMLMediaElement) { paused.set(this, false); fireEvent.play(this); return Promise.resolve(); });
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(function (this: HTMLMediaElement) { if (paused.get(this) === false) { paused.set(this, true); fireEvent.pause(this); } });
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); a11yStore.reset(); });

const bar = (name: string) => screen.getByRole('button', { name });
const large = async () => (await viewer()).querySelector('video')!;
const playIt = () => fireEvent.click(screen.getByTestId('card-video-play'));
const closeViewer = async () => { fireEvent.keyDown(await viewer(), { key: 'Escape' }); await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull()); };

describe('the photo slot', () => {
  it('keeps the drawing crop, not enlargeable, without pictures', () => {
    const view = card(content());
    expect(view.container.querySelector('.rp-drawing')).toBeTruthy();
    expect(screen.queryByTestId('card-gallery')).toBeNull();
    expect(screen.queryByTestId('card-picture')).toBeNull();
  });
  it('shows one picture with one request, without bars', () => {
    vi.useFakeTimers();
    const view = card(content(undefined, '/media/one.avif'));
    act(() => { vi.advanceTimersByTime(2000); });
    expect([...view.container.querySelectorAll('.rp-hero img, .rp-hero video')].map(node => node.getAttribute('src'))).toEqual(['/media/one.avif']);
    expect(screen.queryByRole('group', { name: 'Choose a picture or video' })).toBeNull();
    expect(screen.getByTestId('card-picture')).toBeTruthy(); // the picture itself opens the viewer (the expand button is gone)
  });
  it('loads the neighbours only after the card has settled, and no video file', () => {
    vi.useFakeTimers();
    const view = card(content([picture('a'), VIDEO, picture('c')]));
    const sources = () => [...view.container.querySelectorAll('.rp-hero img, .rp-hero video')].map(node => node.getAttribute('src'));
    expect(sources()).toEqual(['/media/a.avif']);
    act(() => { vi.advanceTimersByTime(700); });
    expect(sources()).toEqual(['/media/a.avif', '/media/clip.avif']);
    fireEvent.click(bar('Video 2 of 3')); // was the Next button
    expect(view.container.querySelector('video')).toBeNull(); // the poster stands for it until the viewer plays it
    expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
  });
  it('moves with the bars and a sideways swipe, mirrored in Arabic; a vertical drag and a tap do not move it', () => {
    card(content([picture('a'), picture('b'), picture('c')]));
    fireEvent.click(bar('Picture 2 of 3')); expect(at()).toBe('1');
    expect(bar('Picture 2 of 3').getAttribute('aria-current')).toBe('true');
    swipe(gallery(), -80); expect(at()).toBe('2');
    swipe(gallery(), -80); expect(at()).toBe('2');
    swipe(gallery(), 80); expect(at()).toBe('1');
    swipe(gallery(), 20, 80); expect(at()).toBe('1');
    swipe(gallery(), 20); expect(at()).toBe('1');
    expect(screen.getByRole('status', { name: '' }).textContent).toBe('2 / 3');
    cleanup(); card(content([picture('a'), picture('b')]), 'ar');
    swipe(gallery(), 80); expect(at()).toBe('1');
  });
  it.each([['en', 'ArrowRight', 'ArrowLeft', 'Picture 2 of 3'], ['ar', 'ArrowLeft', 'ArrowRight', 'الصورة 2 من 3']] as const)('moves the bars with the arrow keys and takes the focus along (%s)', (language, forward, back, name) => {
    card(content([picture('a'), picture('b'), picture('c')]), language);
    const bars = () => [...document.querySelectorAll<HTMLButtonElement>('.rp-bars button')];
    bars()[0]!.focus(); fireEvent.keyDown(bars()[0]!, { key: forward });
    expect(at()).toBe('1'); expect(document.activeElement).toBe(bar(name));
    fireEvent.keyDown(bars()[1]!, { key: back }); fireEvent.keyDown(bars()[0]!, { key: back });
    expect(at()).toBe('0'); expect(document.activeElement).toBe(bars()[0]);
  });
  it('skips a file that fails, and shows the drawing when none is left', () => {
    const view = card(content([picture('a'), picture('b')]));
    fireEvent.error(view.container.querySelector('img[src="/media/a.avif"]')!);
    expect(view.container.querySelector('.rp-photo')!.getAttribute('src')).toBe('/media/b.avif');
    fireEvent.error(view.container.querySelector('.rp-photo')!);
    expect(view.container.querySelector('.rp-drawing')).toBeTruthy();
  });
});

describe('a video', () => {
  it('has one play button on the card, which opens the viewer and plays it with sound; the voice and the idle reset wait', async () => {
    card(content([VIDEO]));
    expect(screen.getByTestId('card-video-play').getAttribute('aria-label')).toBe('Play video: A clip');
    playIt();
    const video = await large();
    await waitFor(() => expect(video.paused).toBe(false));
    expect(video.muted).toBe(false); expect(speech.pause).toHaveBeenCalled();
    expect(screen.getByTestId('held').textContent).toBe('true');
    tap(screen.getByTestId('viewer-frame')); expect(video.paused).toBe(true);
    expect(screen.getByTestId('held').textContent).toBe('false');
  });
  it('is silent when the visitor muted the voice', async () => {
    a11yStore.set({ voiceMuted: true });
    card(content([VIDEO])); playIt();
    expect((await large()).muted).toBe(true);
  });
  it('goes back to the poster at the end', async () => {
    card(content([VIDEO])); playIt();
    const video = await large();
    fireEvent.ended(video);
    expect(video.load).toHaveBeenCalled();
    expect(screen.getByTestId('viewer-video-toggle').getAttribute('aria-label')).toBe('Play video');
  });
  it.each([
    ['another item is shown', async () => { fireEvent.click((await viewer()).querySelector('.mv-next')!); }],
    ['a route speaks, starts or the kiosk resets', async () => { act(() => { pauseCardMedia(); }); }],
    ['another video starts', async () => { const other = document.createElement('video'); document.body.append(other); fireEvent.play(other); other.remove(); }],
  ])('stops when %s', async (_, happen) => {
    card(content([VIDEO, picture('a')])); playIt();
    const video = await large();
    await waitFor(() => expect(video.paused).toBe(false));
    await happen();
    expect(video.paused).toBe(true);
  });
  it('stops when speech begins', async () => {
    let listener = () => {}; let state = 'stopped';
    const talking: CardSpeechController = { ...NO_CARD_SPEECH, subscribe: next => { const before = listener; listener = () => { before(); next(); }; return () => {}; }, getState: () => ({ state: state as 'playing', charIndex: 0, text: '' }) };
    render(<RoomPopupCard room={room} content={content([VIDEO])} floor={floor} language="en" speech={talking} onClose={() => {}} />);
    playIt();
    const video = await large();
    await waitFor(() => expect(video.paused).toBe(false));
    state = 'playing'; act(() => { listener(); });
    expect(video.paused).toBe(true);
  });
  it('shows its own first frame on the card when it has no poster', () => {
    const view = card(content([{ ...VIDEO, poster: undefined } as MediaItem]));
    expect(view.container.querySelector('.rp-hero video')!.getAttribute('src')).toBe('/media/clip.mp4#t=0.1');
  });
  it('does not start by itself when reached by moving in the viewer', async () => {
    card(content([picture('a'), VIDEO]));
    fireEvent.click(screen.getByTestId('card-picture'));
    fireEvent.click((await viewer()).querySelector('.mv-next')!);
    expect((await large()).paused).toBe(true);
    await closeViewer();
  });
});

describe('the large view', () => {
  it('opens on a tap on the picture, and closes on a tap outside, not on the picture, or Escape', async () => {
    card(content([picture('a'), picture('b')]));
    fireEvent.click(screen.getByRole('button', { name: 'Enlarge: Picture a' }));
    const dialog = await viewer();
    tap(screen.getByTestId('viewer-frame'));
    expect(screen.queryByRole('dialog')).toBeTruthy();
    tap(dialog);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    fireEvent.click(screen.getByTestId('card-picture'));
    await closeViewer();
  });
  it('changes the item by a swipe anywhere, by arrows and by buttons, and the card follows', async () => {
    card(content([picture('a'), picture('b'), picture('c')]));
    fireEvent.click(screen.getByTestId('card-picture'));
    const dialog = await viewer();
    swipe(dialog, -80); expect(at()).toBe('1');
    expect(screen.queryByRole('dialog')).toBeTruthy();
    fireEvent.keyDown(dialog, { key: 'ArrowRight' }); expect(at()).toBe('2');
    fireEvent.keyDown(dialog, { key: 'ArrowLeft' }); expect(at()).toBe('1');
    swipe(screen.getByTestId('viewer-frame'), 80); expect(at()).toBe('0');
    fireEvent.click(dialog.querySelector('.mv-next')!); expect(at()).toBe('1');
    expect(dialog.querySelector('[role=status]')!.textContent).toBe('2 / 3');
    fireEvent.click(dialog.querySelector('.mv-close')!);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});

describe('sizes and swipes', () => {
  it('keeps the shape, fits the box and enlarges at most 1.5 times', () => {
    expect(fitMedia({ width: 1152, height: 756 }, { width: 2000, height: 1000 })).toEqual({ width: 1152, height: 576 });
    expect(fitMedia({ width: 1152, height: 756 }, { width: 400, height: 300 })).toEqual({ width: 400 * MAX_UPSCALE, height: 300 * MAX_UPSCALE });
    expect(fitMedia({ width: 100, height: 100 }, undefined)).toEqual({ width: 100, height: 100 });
  });
  it('steps by one, stays at the ends and ignores a short move', () => {
    expect([swipedIndex(1, -50, 3, false), swipedIndex(1, -50, 3, true), swipedIndex(1, -30, 3, false), swipedIndex(0, 50, 3, false)]).toEqual([2, 0, 1, 0]);
  });
});
