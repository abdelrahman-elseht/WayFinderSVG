// @vitest-environment jsdom
// The route voice inside the real WayfindingApp (GF and 01 data, map stubbed): a cue is never cut by the floor change or the next cue (the arrow
// waits, at most 4 s), the floor reached is said at a floor change, and a language without an installed voice is silent with a hint.
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FloorBundle, FloorData, RoomContent } from '@wayfinding/map-engine';
import { validateFloorBundle } from '@wayfinding/map-engine';
import type { TTSEndReason, TTSService, TTSSpeakOptions } from '@wayfinding/audio';
import { WayfindingApp } from '../../apps/web/components/WayfindingApp';
import { FLOOR_NOTICE_MAX_MS, FLOOR_NOTICE_MS } from '../../apps/web/components/FloorChangeNotice';
import { HOLD_CAP_MS } from '../../apps/web/lib/route-voice';
import { a11yStore } from '../../apps/web/components/a11y/a11y-store';
import { multiFloorNavigation } from '../../apps/web/lib/multi-floor-navigation';
import gf from '../../data/buildings/B03/GF.json'; import gfGraph from '../../data/buildings/B03/GF.graph.json'; import gfContent from '../../content/B03/GF.json';
import first from '../../data/buildings/B03/01.json'; import firstGraph from '../../data/buildings/B03/01.graph.json'; import firstContent from '../../content/B03/01.json';

type MapProps = { onSelect: (id: string) => void };
import { otherLanguage } from '../fixtures/main-screen';
const browser = vi.hoisted(() => ({ map: {} as MapProps }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }) }));
vi.mock('next/dynamic', () => ({ default: () => (props: MapProps) => { browser.map = props; return <div data-testid="floor-map" />; } }));
vi.mock('@react-three/drei', () => ({ Html: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
beforeEach(() => { a11yStore._resetForTests(); });
afterEach(() => { cleanup(); a11yStore._resetForTests(); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

type Playback = { phase: () => string; progress: () => number; duration: () => number };
const playback = () => (window as unknown as { __playback: Playback }).__playback;

interface Said { text: string; language: string; at: number; end: number; reason: TTSEndReason | null; options?: TTSSpeakOptions }

/** A voice that behaves like the adapter: one utterance at a time, a new one cancels the old. `wps` 0 = it speaks until `finish()`. */
function fakeVoice(clock: () => number, wps: number, missing: Set<string>) {
  const said: Said[] = []; let current: Said | null = null; const listeners = new Set<() => void>();
  const end = (reason: TTSEndReason) => { const item = current; if (!item) return; current = null; item.end = clock(); item.reason = reason; item.options?.onEnd?.(reason); };
  const service: TTSService = {
    speak: (text, language, options) => {
      end('stopped');
      if (missing.has(language) || a11yStore.get().voiceMuted) { options?.onEnd?.('unavailable'); return; }
      current = { text, language, at: clock(), end: wps ? clock() + 300 + text.split(/\s+/).length / wps * 1000 : Infinity, reason: null, options }; said.push(current);
      options?.onStart?.();
    },
    stop: () => end('stopped'),
    setMuted: muted => { if (muted) end('stopped'); },
    isSupported: () => true,
    hasVoice: language => !missing.has(language),
    onVoicesChanged: listener => { listeners.add(listener); return () => { listeners.delete(listener); }; },
  };
  return {
    service, said, texts: () => said.map(item => item.text), current: () => current,
    finish: () => act(() => end('ended')),
    frame: () => { if (current && clock() >= current.end) act(() => end('ended')); },
    install: (language: string) => act(() => { missing.delete(language); listeners.forEach(listener => listener()); }),
  };
}

async function openFlow({ language = 'en' as 'en' | 'ar', wps = 2, missing = [] as string[] } = {}) {
  const bundles: FloorBundle[] = [
    validateFloorBundle(structuredClone(gf), structuredClone(gfGraph), structuredClone(gfContent), { allowUnsafeGeometry: true }),
    validateFloorBundle(structuredClone(first), structuredClone(firstGraph), structuredClone(firstContent), { allowUnsafeGeometry: true }),
  ];
  const rooms = [...(gf as unknown as FloorData).rooms, ...(first as unknown as FloorData).rooms];
  let now = 0; let frames = 0; const due = new Map<number, FrameRequestCallback>();
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  // The idle queue's slice must end although this clock stands still, or a job that waits for a download loops for ever: every question costs 1 ms.
  vi.stubGlobal('requestIdleCallback', (callback: IdleRequestCallback) => window.setTimeout(() => { let left = 8; callback({ didTimeout: false, timeRemaining: () => left-- }); }, 32));
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { due.set(++frames, callback); return frames; });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => { due.delete(id); });
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  const voice = fakeVoice(() => now, wps, new Set(missing));
  const ground = bundles[0];
  render(<WayfindingApp floorData={ground.floorData} graph={ground.graph} contents={ground.contents as RoomContent[]} floorBundles={bundles}
    routeGraph={multiFloorNavigation(bundles)} floorOptions={bundles.map(bundle => bundle.floorData.floor)} audioService={voice.service} />);
  if (language === 'ar') fireEvent.click(otherLanguage());
  fireEvent.change(screen.getByTestId('destination-select'), { target: { value: rooms.find(room => room.code === 'F-23')!.id } });
  fireEvent.click(await screen.findByTestId('way-escalator'));
  await waitFor(() => expect(screen.getByTestId('route-card').className).toContain('ok'));
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  const step = () => { now += 20; voice.frame(); act(() => { const run = [...due.values()]; due.clear(); run.forEach(callback => callback(now)); }); act(() => { vi.advanceTimersByTime(20); }); };
  const run = (until: () => boolean, limit = 120_000) => { for (let spent = 0; spent <= limit; spent += 20) { if (until()) return true; step(); } return until(); };
  const wait = (ms: number) => { for (let spent = 0; spent < ms; spent += 20) step(); };
  /** Past the floor notice, with every earlier cue ended, to the first cue after it: from there the voice ends only when told to. */
  const toSecondCue = () => {
    let shown = false;
    expect(run(() => { if (notice()) shown = true; if (voice.current()) voice.finish(); return shown && !notice() && playback().phase() === 'playing'; })).toBe(true);
    const before = voice.said.length;
    expect(run(() => voice.said.length > before)).toBe(true);
    return voice.said.length;
  };
  const shown = () => screen.getByTestId('live-status').textContent ?? '';
  return { voice, run, wait, now: () => now, rooms, toSecondCue, shown };
}
const notice = () => document.querySelector('[data-testid=floor-notice]:not(.is-closing)');
const SENTENCE = { en: 'Going to First Floor. You can drag back if you missed something.', ar: 'الذهاب إلى الدور الأول. يمكنك السحب للخلف إذا فاتك شيء.' };
const isReached = (text: string) => text === SENTENCE.en || text === SENTENCE.ar;
/** The arrow stands still for 200 ms while the route plays. */
function held(flow: { wait: (ms: number) => void }) { const at = playback().progress(); flow.wait(200); return playback().phase() === 'playing' && playback().progress() === at; }

describe('a route cue is never cut', () => {
  it.each(['en', 'ar'] as const)('through the floor change (%s): every cue ends by itself and the floor is said once, after it', async language => {
    const flow = await openFlow({ language });
    let shown = '';
    expect(flow.run(() => { if (notice()) shown = flow.shown(); return playback().phase() === 'complete'; })).toBe(true);
    flow.wait(10_000);
    expect(flow.voice.said.filter(item => item.reason === 'stopped').map(item => item.text)).toEqual([]);
    const reached = flow.voice.said.filter(item => isReached(item.text));
    expect(reached).toHaveLength(1);
    expect(reached[0].text).toBe(SENTENCE[language]);
    expect(shown).toContain(reached[0].text.split('. ')[0]); // the words of the notice's own title
    expect(reached[0].language).toBe(language);
    const before = flow.voice.said[flow.voice.said.indexOf(reached[0]) - 1];
    expect(reached[0].at).toBeGreaterThanOrEqual(before.end);
  });
});

describe('the arrow waits for the voice', () => {
  it('holds where the next cue starts, shows as playing, and goes on without a jump when the cue ends', async () => {
    const flow = await openFlow({ wps: 0 });
    const count = flow.toSecondCue();
    expect(flow.run(() => held(flow))).toBe(true);
    expect(flow.voice.said).toHaveLength(count);
    expect(screen.getByTestId('route-toggle').textContent).toContain('Pause');
    const at = playback().progress();
    flow.voice.finish(); flow.wait(40);
    expect(playback().progress()).toBeGreaterThan(at);
    expect(playback().progress()).toBeLessThan(at + 100 / playback().duration());
    expect(flow.voice.said).toHaveLength(count + 1);
  });
  it('waits at most the cap for a voice that never ends', async () => {
    const flow = await openFlow({ wps: 0 });
    const count = flow.toSecondCue();
    flow.run(() => held(flow));
    const at = playback().progress(); const from = flow.now();
    expect(flow.run(() => playback().progress() > at)).toBe(true);
    expect(flow.now() - from).toBeLessThanOrEqual(HOLD_CAP_MS);
    expect(flow.now() - from).toBeGreaterThan(HOLD_CAP_MS - 600);
  });
  it('Pause and Continue work during a hold and the cue is not said again', async () => {
    const flow = await openFlow({ wps: 0 });
    const count = flow.toSecondCue();
    flow.run(() => held(flow));
    fireEvent.click(screen.getByTestId('route-toggle'));
    expect(playback().phase()).toBe('paused'); expect(flow.voice.current()).not.toBeNull();
    fireEvent.click(screen.getByTestId('route-toggle'));
    expect(playback().phase()).toBe('playing'); flow.wait(100);
    expect(flow.voice.said).toHaveLength(count);
  });
  it('dragging during a hold stops the cue and moves', async () => {
    const flow = await openFlow({ wps: 0 });
    const count = flow.toSecondCue();
    flow.run(() => held(flow));
    fireEvent.keyDown(screen.getByTestId('route-scrubber-slider'), { key: 'End' });
    expect(playback().progress()).toBe(1); expect(flow.voice.current()).toBeNull();
  });
  it('mute ends the hold; unmute says the cut cue again while its point is ahead', async () => {
    const flow = await openFlow({ wps: 0 });
    const count = flow.toSecondCue();
    flow.run(() => held(flow));
    fireEvent.click(document.querySelector('.header-audio')!);
    expect(flow.voice.current()).toBeNull();
    const at = playback().progress(); flow.wait(200);
    expect(playback().progress()).toBeGreaterThan(at);
  });
  it('a language switch stops the cue and says it again in the new language', async () => {
    const flow = await openFlow({ wps: 0 });
    flow.toSecondCue();
    const cut = flow.voice.current()!;
    fireEvent.click(otherLanguage()); flow.wait(100);
    expect(cut.reason).toBe('stopped');
    expect(flow.run(() => !!flow.voice.current(), 1000)).toBe(true);
    expect(flow.voice.current()!.language).toBe('ar');
  });
  it('End silences the cue', async () => {
    const flow = await openFlow({ wps: 0 });
    const count = flow.toSecondCue();
    flow.run(() => held(flow));
    fireEvent.click(screen.getByTestId('route-end'));
    expect(flow.voice.current()).toBeNull(); expect(playback().phase()).toBe('idle');
  });
  it('a card closed while a route cue is spoken does not cut it', async () => {
    const flow = await openFlow({ wps: 0 });
    flow.run(() => flow.voice.said.length === 1);
    act(() => browser.map.onSelect(flow.rooms.find(room => room.code === 'G-24')!.id));
    fireEvent.click(within(screen.getByTestId('room-details')).getByRole('button', { name: /close/i }));
    expect(flow.voice.current()).not.toBeNull();
  });
});

describe('the floor sentence', () => {
  /** Plays to the notice with every cue ended at once, so the floor sentence is the utterance being spoken. */
  async function atNotice() {
    const flow = await openFlow({ wps: 0 });
    expect(flow.run(() => { if (flow.voice.current() && !notice()) flow.voice.finish(); return !!notice(); })).toBe(true);
    if (!isReached(flow.voice.current()!.text)) flow.voice.finish();
    expect(flow.voice.current()!.text).toBe(SENTENCE.en);
    const words = ['floor-notice-title', 'floor-notice-hint'].map(id => screen.getByTestId(id).textContent);
    expect(flow.voice.current()!.text).toBe(`${words.join('. ')}.`);
    return flow;
  }
  it('keeps the notice up until it ends', async () => {
    const flow = await atNotice();
    flow.wait(FLOOR_NOTICE_MS + 1000); expect(notice()).not.toBeNull(); expect(playback().phase()).toBe('paused');
    flow.voice.finish(); flow.wait(200);
    expect(notice()).toBeNull(); expect(playback().phase()).toBe('playing');
  });
  it('keeps the notice up no longer than the cap', async () => {
    const flow = await atNotice();
    flow.wait(FLOOR_NOTICE_MAX_MS - 200); expect(notice()).not.toBeNull();
    flow.wait(400); expect(notice()).toBeNull();
  });
  it.each([
    ['a tap', () => fireEvent.pointerDown(screen.getByTestId('floor-notice'))],
    ['a key', () => fireEvent.keyDown(window, { key: 'x' })],
    ['Continue', () => fireEvent.click(screen.getByTestId('route-toggle'))],
  ])('%s ends the notice and its sentence at once, and the route goes on', async (_, action) => {
    const flow = await atNotice(); const sentence = flow.voice.current()!; const at = playback().progress();
    action();
    expect(playback().phase()).toBe('playing'); expect(sentence.reason).toBe('stopped');
    flow.wait(200); expect(playback().progress()).toBeGreaterThan(at);
    expect(flow.voice.texts().filter(isReached)).toHaveLength(1);
  });
  it('a tap while the cue before it is still spoken leaves that cue and drops the sentence', async () => {
    const flow = await openFlow({ wps: 0 });
    expect(flow.run(() => !!notice())).toBe(true);
    const cue = flow.voice.current()!;
    fireEvent.pointerDown(screen.getByTestId('floor-notice'));
    expect(cue.reason).toBeNull();
    flow.voice.finish(); flow.wait(200);
    expect(flow.voice.texts().filter(isReached)).toEqual([]);
  });
  it.each([
    ['End', () => fireEvent.click(screen.getByTestId('route-end'))],
    ['mute', () => fireEvent.click(document.querySelector('.header-audio')!)],
    ['a language switch', () => fireEvent.click(otherLanguage())],
    ['a drag', () => fireEvent.keyDown(screen.getByTestId('route-scrubber-slider'), { key: 'Home' })],
  ])('stops on %s and is not said again', async (_, action) => {
    const flow = await atNotice(); const sentence = flow.voice.current()!;
    action(); flow.wait(200);
    expect(sentence.reason).toBe('stopped');
    expect(flow.voice.texts().filter(isReached)).toHaveLength(1);
  });
});

describe('a language without an installed voice', () => {
  const HINT = 'لا يوجد صوت عربي مثبّت على هذا الجهاز.';
  it('says nothing, does not slow or hold the route, and is enabled when the voice appears', async () => {
    const flow = await openFlow({ language: 'ar', wps: 0, missing: ['ar'] });
    act(() => browser.map.onSelect(flow.rooms.find(room => room.code === 'G-24')!.id));
    let card = within(screen.getByTestId('room-details'));
    expect((card.getByTestId('tts-toggle') as HTMLButtonElement).disabled).toBe(true);
    expect(card.getByTestId('tts-toggle').getAttribute('title')).toBe(HINT);
    expect(card.queryByTestId('tts-restart')).toBeNull(); // was Rewind: Start again is only there while the card speaks, so the hint is on Listen
    expect(flow.run(() => playback().phase() === 'complete', playback().duration() + 8000)).toBe(true);
    expect(flow.voice.said).toEqual([]);
    flow.voice.install('ar');
    act(() => browser.map.onSelect(flow.rooms.find(room => room.code === 'G-24')!.id));
    card = within(screen.getByTestId('room-details'));
    expect((card.getByTestId('tts-toggle') as HTMLButtonElement).disabled).toBe(false);
  });
  it('the card says why in the accessibility panel, in the current language only', async () => {
    const flow = await openFlow({ language: 'ar', missing: ['ar'] });
    fireEvent.click(screen.getByTestId('a11y-button'));
    await act(async () => { vi.useRealTimers(); await new Promise(resolve => setTimeout(resolve, 50)); });
    expect(await screen.findByText(HINT)).toBeTruthy();
    fireEvent.click(otherLanguage());
    expect(screen.queryByText(HINT)).toBeNull();
    expect(screen.queryByText('No English voice is installed on this device.')).toBeNull();
  });
});
