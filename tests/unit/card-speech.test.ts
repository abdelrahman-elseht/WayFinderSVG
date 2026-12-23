import { describe, expect, it, vi } from 'vitest';
import { createBrowserTTS } from '@wayfinding/audio';
import type { Room, RoomContent } from '@wayfinding/map-engine';
import type { TTSService, TTSSpeakOptions } from '@wayfinding/audio';
import { t } from '@wayfinding/i18n';
import { buildCardSpeech, createCardSpeech, splitWords, wordStart } from '../../apps/web/components/room-popup/cardSpeech';
import floor from '../../data/buildings/B03/GF.json';

const base = floor.rooms.find(item => item.polygon || item.displayFootprint) as unknown as Room;
const content = { description: { en: 'First sentence here. Second one follows! Third?', ar: 'الجملة الأولى هنا. الجملة الثانية تتبع.' } } as Pick<RoomContent, 'description'>;
const plain: Room = { ...base, geometryStatus: 'confirmed', navigationPartial: false, navigationNote: undefined };
const partial: Room = { ...base, geometryStatus: 'candidate', navigationPartial: true, navigationNote: { en: 'Mapped approach only', ar: 'المدخل الموضح فقط' } };

describe('card speech model (single source for the spoken text and the highlighted words)', () => {
  it('speaks name, code and description for a confirmed room with no notes, as before', () => {
    const model = buildCardSpeech(plain, content, 'en');
    expect(model.text).toBe(`${plain.name.en}. ${plain.code}. ${content.description.en}`);
    expect(model.notes).toEqual([]);
  });

  it('adds the notes that sit under More, in the same order and language', () => {
    for (const language of ['en', 'ar'] as const) {
      const model = buildCardSpeech(partial, content, language);
      const expected = [t(language, 'geometryCandidate'), t(language, 'partialRoute'), partial.navigationNote![language], t(language, 'partialRouteNote')];
      expect(model.notes.map(part => part.text)).toEqual(expected);
      expect(model.notes.map(part => part.id)).toEqual(['status', 'partialRoute', 'routeNote', 'partialNote']);
      expect(model.text.indexOf(content.description[language])).toBeLessThan(model.text.indexOf(expected[0]));
      let cursor = model.text.indexOf(content.description[language]);
      for (const note of expected) { const at = model.text.indexOf(note, cursor); expect(at).toBeGreaterThan(cursor); cursor = at; }
    }
  });

  it('keeps every part at its exact offset and words that concatenate to the part', () => {
    for (const language of ['en', 'ar'] as const) {
      const model = buildCardSpeech(partial, content, language);
      for (const part of [model.description, ...model.notes]) {
        expect(model.text.slice(part.start, part.start + part.text.length)).toBe(part.text);
        const words = splitWords(part);
        expect(words.map(word => word.text).join('')).toBe(part.text);
        for (const word of words) expect(model.text.slice(word.start, word.start + word.text.length)).toBe(word.text);
      }
    }
  });

  it('falls back to the unavailable text and records where each sentence starts', () => {
    const empty = buildCardSpeech(plain, undefined, 'en');
    expect(empty.description.text).toBe(t('en', 'descriptionUnavailable'));
    const model = buildCardSpeech(plain, content, 'en');
    expect(model.sentenceStarts[0]).toBe(0);
    for (const start of model.sentenceStarts.slice(1)) expect(model.text[start - 1]).toBe(' ');
    expect(model.text.slice(model.sentenceStarts.at(-1))).toBe('Third?');
  });

});

function fakeService() {
  let options: TTSSpeakOptions | undefined;
  const speak = vi.fn((_text: string, _language: string, next?: TTSSpeakOptions) => { options = next; });
  const stop = vi.fn();
  const service: TTSService = { speak, stop, setMuted: vi.fn(), isSupported: () => true };
  return { service, speak, stop, events: () => options! };
}

describe('card speech store', () => {
  it('starts from an offset, follows boundaries, ends, and ignores events from a superseded call', () => {
    const { service, speak, events } = fakeService();
    const store = createCardSpeech(() => service);
    const seen = vi.fn(); store.subscribe(seen);
    store.speak('Hello world. Bye now.', 'en', 13);
    expect(speak).toHaveBeenCalledWith('Hello world. Bye now.', 'en', expect.objectContaining({ startAt: 13 }));
    expect(store.getState()).toEqual({ state: 'playing', charIndex: 13, text: 'Hello world. Bye now.' });
    const old = events();
    events().onBoundary?.({ charIndex: 17 });
    expect(store.getState().charIndex).toBe(17);
    store.speak('Hello world. Bye now.', 'en', 0);
    old.onBoundary?.({ charIndex: 20 }); old.onEnd?.('ended'); // late events of the first call
    expect(store.getState()).toMatchObject({ state: 'playing', charIndex: 0 });
    events().onEnd?.('ended');
    expect(store.getState()).toMatchObject({ state: 'stopped', charIndex: -1 });
    expect(seen).toHaveBeenCalled();
  });

  it('stop() cancels the service and clears the highlight at once', () => {
    const { service, stop } = fakeService();
    const store = createCardSpeech(() => service);
    store.speak('Some text.', 'en');
    store.stop();
    expect(stop).toHaveBeenCalledOnce();
    expect(store.getState()).toMatchObject({ state: 'stopped', charIndex: -1 });
  });

  it('finds the start of the word at a position, for English and Arabic', () => {
    const text = 'Hello big world. Bye';
    expect([0, 3, 6, 8, 9, 12, 15].map(at => wordStart(text, at))).toEqual([0, 0, 6, 6, 6, 10, 10]);
    expect(wordStart(text, -1)).toBe(0);
    expect(wordStart(text, 99)).toBe(17);
    expect(wordStart('', 0)).toBe(0);
    const arabic = 'الجملة الأولى هنا';
    expect(wordStart(arabic, arabic.indexOf('الأولى') + 3)).toBe(arabic.indexOf('الأولى'));
    expect(wordStart(arabic, arabic.length - 1)).toBe(arabic.indexOf('هنا'));
  });

  it('pause() keeps the text and the word, ignores the cancelled utterance, and stop() then clears it', () => {
    const { service, stop, events } = fakeService();
    const store = createCardSpeech(() => service);
    store.pause();
    expect(stop).not.toHaveBeenCalled();
    store.speak('Hello world. Bye now.', 'en');
    const old = events();
    old.onBoundary?.({ charIndex: 9, estimated: true }); // the middle of "world."
    stop.mockImplementationOnce(() => old.onEnd?.('stopped')); // the adapter ends the call inside stop()
    store.pause();
    expect(stop).toHaveBeenCalledOnce();
    expect(store.getState()).toEqual({ state: 'paused', charIndex: 6, text: 'Hello world. Bye now.' });
    old.onBoundary?.({ charIndex: 17 }); old.onEnd?.('stopped'); // late events
    expect(store.getState()).toMatchObject({ state: 'paused', charIndex: 6 });
    store.stop();
    expect(store.getState()).toMatchObject({ state: 'stopped', charIndex: -1 });
  });

  it('does nothing without a supported service or for blank text', () => {
    const none = createCardSpeech(() => null);
    expect(() => { none.speak('Text', 'en'); none.stop(); }).not.toThrow();
    const { service, speak } = fakeService();
    const unsupported = createCardSpeech(() => ({ ...service, isSupported: () => false }));
    unsupported.speak('Text', 'en');
    createCardSpeech(() => service).speak('   ', 'en');
    expect(speak).not.toHaveBeenCalled();
    expect(unsupported.getState().state).toBe('stopped');
  });
});

describe('highlight never moves backwards', () => {
  it('ignores a boundary behind the current one until the next speak()', () => {
    let boundary: (b: { charIndex: number }) => void = () => {};
    const speech = createCardSpeech(() => ({ isSupported: () => true, stop: () => {}, setMuted: () => {}, speak: (_t, _l, o) => { boundary = o!.onBoundary!; } }));
    speech.speak('one two three', 'en');
    boundary({ charIndex: 8 }); boundary({ charIndex: 0 });
    expect(speech.getState().charIndex).toBe(8);
    speech.speak('one two three', 'en', 0);
    boundary({ charIndex: 4 });
    expect(speech.getState().charIndex).toBe(4);
  });

  it('drops the indexes of a voice that restarts them per sentence and carries on by estimate', () => {
    vi.useFakeTimers();
    let utterance: { onboundary: (e: { name: string; charIndex: number }) => void } | null = null;
    vi.stubGlobal('SpeechSynthesisUtterance', class { constructor() { utterance = this as never; } });
    vi.stubGlobal('speechSynthesis', { speak: () => {}, cancel: () => {}, getVoices: () => [] });
    vi.stubGlobal('window', globalThis);
    const seen: number[] = [];
    createBrowserTTS().speak('aaaa bbbb cccc. dddd eeee ffff. gggg hhhh iiii.', 'en', { onBoundary: b => seen.push(b.charIndex) });
    for (const charIndex of [0, 5, 10, 0, 5, 10, 0, 5]) utterance!.onboundary({ name: 'word', charIndex });
    vi.advanceTimersByTime(2000);
    expect(seen.slice(0, 3)).toEqual([0, 5, 10]);
    expect(seen.length).toBeGreaterThan(3);
    expect(seen).toEqual([...seen].sort((x, y) => x - y));
    vi.useRealTimers(); vi.unstubAllGlobals();
  });
});
