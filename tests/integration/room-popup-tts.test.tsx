// @vitest-environment jsdom
// Covers the card's speech features (F2 Rewind / Pause / Play, F3 80/20 action row, F4 karaoke highlight and tap-to-seek, F5 notes spoken):
// apps/web/components/room-popup/RoomPopupCard.tsx, cardSpeech.ts, room-popup.css and low-reach.css.
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { Floor, Room, RoomContent } from '@wayfinding/map-engine';
import type { TTSService, TTSSpeakOptions } from '@wayfinding/audio';
import { t } from '@wayfinding/i18n';
import { RoomPopupCard } from '../../apps/web/components/room-popup/RoomPopupCard';
import { buildCardSpeech, createCardSpeech } from '../../apps/web/components/room-popup/cardSpeech';
import { a11yStore } from '../../apps/web/components/a11y/a11y-store';
import floor from '../../data/buildings/B03/GF.json';

beforeAll(() => { globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver; });
afterEach(() => { cleanup(); vi.restoreAllMocks(); a11yStore.set({ voiceMuted: false }); });

const base = floor.rooms.find(item => item.polygon || item.displayFootprint) as unknown as Room;
const room: Room = { ...base, geometryStatus: 'candidate', navigationPartial: true, navigationNote: { en: 'Mapped approach only', ar: 'المدخل الموضح فقط' } };
const content: RoomContent = { id: room.contentRef, description: { en: 'First sentence here. Second one follows. Third sentence ends.', ar: 'الجملة الأولى هنا. الجملة الثانية تتبع. الجملة الثالثة تنتهي.' }, placeholder: false, image: null, imageAlt: { en: 'Room photo', ar: 'صورة الغرفة' } };

function setup(language: 'en' | 'ar' = 'en', props: Partial<React.ComponentProps<typeof RoomPopupCard>> = {}) {
  let options: TTSSpeakOptions | undefined;
  const speak = vi.fn((_text: string, _language: string, next?: TTSSpeakOptions) => { options = next; });
  const stop = vi.fn();
  const service: TTSService = { speak, stop, setMuted: vi.fn(), isSupported: () => true };
  const speech = createCardSpeech(() => service);
  const model = buildCardSpeech(room, content, language);
  render(<RoomPopupCard room={room} content={content} floor={floor.floor as Floor} language={language} speech={speech} {...props} />);
  const card = screen.getByTestId('room-details');
  return { speech, speak, stop, model, card, events: () => options!, words: () => [...card.querySelectorAll<HTMLElement>('.rp-desc-text [data-testid="tts-word"]')] };
}

describe('F5/F4: spoken text and highlighted words are the same text', () => {
  it('speaks the description and the More notes, in the card language and order', () => {
    for (const language of ['en', 'ar'] as const) {
      const { model } = setup(language);
      expect(model.text).toContain(content.description[language]);
      for (const note of [t(language, 'geometryCandidate'), t(language, 'partialRoute'), room.navigationNote![language], t(language, 'partialRouteNote')]) expect(model.text).toContain(note);
      cleanup();
    }
  });

  it('renders the description as whole-word spans whose text concatenates to the spoken description, with no tab stops', () => {
    const { card, model, words } = setup('en');
    const paragraph = card.querySelector('.rp-desc-text')!;
    expect(paragraph.textContent).toBe(model.description.text);
    expect(words().map(word => word.textContent).join('')).toBe(model.description.text);
    for (const word of words()) { expect(model.text.slice(Number(word.dataset.start), Number(word.dataset.start) + word.textContent!.length)).toBe(word.textContent); expect(word.hasAttribute('tabindex')).toBe(false); expect(word.getAttribute('role')).toBeNull(); }
    expect(card.getAttribute('data-tts-state')).toBe('stopped');
    expect(card.querySelector('[data-spoken]')).toBeNull(); // nothing is faded while stopped
  });

  it('keeps Arabic words whole (shaping intact) and mirrors the actions row', () => {
    const { words, model } = setup('ar');
    expect(words().map(word => word.textContent).join('')).toBe(model.description.text);
    expect(words().every(word => /^\S+\s*$/.test(word.textContent!))).toBe(true);
    expect(screen.getByTestId('room-details').getAttribute('dir')).toBe('rtl');
  });

  it('marks words spoken as boundary events arrive and shows the notes words after More opens itself when speech reaches them', () => {
    const { speech, model, card, events, words } = setup('en');
    act(() => speech.speak(model.text, 'en', 0));
    expect(card.getAttribute('data-tts-state')).toBe('playing');
    expect(words().every(word => word.dataset.spoken === 'false')).toBe(true);
    const second = words().find(word => word.textContent!.startsWith('Second'))!;
    act(() => events().onBoundary?.({ charIndex: Number(second.dataset.start) }));
    const flags = words().map(word => word.dataset.spoken);
    expect(flags.slice(0, flags.indexOf('false')).every(flag => flag === 'true')).toBe(true);
    expect(second.dataset.spoken).toBe('true');
    expect(second.hasAttribute('data-current')).toBe(true);
    expect(words().at(-1)!.dataset.spoken).toBe('false');
    expect(card.querySelector('#room-popup-notes')).toBeNull();
    // Speech reaches the notes, which sit under More: the card opens them by itself and highlights the note words.
    act(() => events().onBoundary?.({ charIndex: model.notes[1].start }));
    expect(card.querySelector('#room-popup-notes')).not.toBeNull();
    expect(within(card).getByRole('button', { name: 'Less' }).getAttribute('aria-expanded')).toBe('true');
    const noteWords = [...card.querySelectorAll<HTMLElement>('#room-popup-notes [data-testid="tts-word"]')];
    expect(noteWords.map(word => word.textContent).join('')).toBe(model.notes.map(part => part.text).join(''));
    expect(noteWords.find(word => word.dataset.current !== undefined)?.textContent).toContain(model.notes[1].text.split(' ')[0]);
    expect(words().every(word => word.dataset.spoken === 'true')).toBe(true);
    // The end of speech clears the highlight.
    act(() => events().onEnd?.('ended'));
    expect(card.getAttribute('data-tts-state')).toBe('stopped');
    expect(card.querySelector('[data-spoken]')).toBeNull();
  });

  it('does not re-open More after the visitor pressed Less during the same speech', () => {
    const { speech, model, card, events } = setup('en');
    act(() => speech.speak(model.text, 'en', 0));
    act(() => events().onBoundary?.({ charIndex: model.notes[0].start }));
    fireEvent.click(within(card).getByRole('button', { name: 'Less' }));
    act(() => events().onBoundary?.({ charIndex: model.notes[1].start }));
    expect(card.querySelector('#room-popup-notes')).toBeNull();
  });
});

describe('F4: tap a word to seek', () => {
  it('restarts speech from that word and the highlight continues from there', () => {
    const { words, speak, model, card } = setup('en');
    const target = words().find(word => word.textContent!.startsWith('Third'))!;
    fireEvent.click(target);
    expect(speak).toHaveBeenLastCalledWith(model.text, 'en', expect.objectContaining({ startAt: Number(target.dataset.start) }));
    expect(card.getAttribute('data-tts-state')).toBe('playing');
    expect(target.dataset.spoken).toBe('true');
    expect(words().find(word => word.textContent!.startsWith('ends'))!.dataset.spoken).toBe('false');
  });

  it('does nothing when voice is muted, unsupported, switched off, or the card has no speech wiring', () => {
    a11yStore.set({ voiceMuted: true });
    const muted = setup('en');
    fireEvent.click(muted.words()[3]);
    expect(muted.speak).not.toHaveBeenCalled();
    cleanup(); a11yStore.set({ voiceMuted: false });
    const unsupported = setup('en', { audioSupported: false });
    fireEvent.click(unsupported.words()[3]);
    expect(unsupported.speak).not.toHaveBeenCalled();
    cleanup();
    const off = setup('en', { voiceAllowed: false });
    expect(() => fireEvent.click(off.words()[3])).not.toThrow();
    expect(off.speak).not.toHaveBeenCalled();
    cleanup();
    render(<RoomPopupCard room={room} content={content} floor={floor.floor as Floor} language="en" />);
    expect(() => fireEvent.click(screen.getAllByTestId('tts-word')[2])).not.toThrow();
  });
});

describe('F2: Rewind, Pause and Play', () => {
  it('Pause cancels the voice and keeps the highlight; Play continues from the start of that word', () => {
    const { speech, model, card, stop, speak, events, words } = setup('en');
    act(() => speech.speak(model.text, 'en', 0));
    const toggle = within(card).getByTestId('tts-toggle');
    expect(toggle.getAttribute('aria-label')).toBe('Pause'); expect(toggle.dataset.action).toBe('pause');
    const second = words().find(word => word.textContent!.startsWith('Second'))!;
    const old = events();
    act(() => old.onBoundary?.({ charIndex: Number(second.dataset.start) + 3, estimated: true }));
    fireEvent.click(toggle);
    expect(stop).toHaveBeenCalledOnce();
    act(() => old.onEnd?.('stopped')); // the cancelled utterance reports late
    expect(card.getAttribute('data-tts-state')).toBe('paused');
    expect(second.hasAttribute('data-current')).toBe(true);
    expect(words().at(-1)!.dataset.spoken).toBe('false');
    expect(toggle.getAttribute('aria-label')).toBe('Continue'); expect(toggle.dataset.action).toBe('play');
    fireEvent.click(toggle);
    expect(speak).toHaveBeenLastCalledWith(model.text, 'en', expect.objectContaining({ startAt: Number(second.dataset.start) }));
    expect(card.getAttribute('data-tts-state')).toBe('playing');
    // After a natural end Play starts from the beginning.
    act(() => events().onEnd?.('ended'));
    expect(toggle.getAttribute('aria-label')).toBe('Play');
    fireEvent.click(toggle);
    expect(speak).toHaveBeenLastCalledWith(model.text, 'en', expect.objectContaining({ startAt: 0 }));
  });

  it('keeps More closed after Less through a pause and continue', () => {
    const { speech, model, card, events } = setup('en');
    act(() => speech.speak(model.text, 'en', 0));
    act(() => events().onBoundary?.({ charIndex: model.notes[0].start }));
    fireEvent.click(within(card).getByRole('button', { name: 'Less' }));
    fireEvent.click(within(card).getByTestId('tts-toggle'));
    fireEvent.click(within(card).getByTestId('tts-toggle'));
    act(() => events().onBoundary?.({ charIndex: model.notes[1].start }));
    expect(card.querySelector('#room-popup-notes')).toBeNull();
  });

  it('Rewind while paused goes to the sentence before the paused word and plays; a tapped word seeks and plays', () => {
    const { speech, model, card, events, speak, words } = setup('en');
    act(() => speech.speak(model.text, 'en', 0));
    act(() => events().onBoundary?.({ charIndex: model.text.indexOf('Third sentence') }));
    act(() => speech.pause());
    fireEvent.click(within(card).getByTestId('tts-rewind'));
    expect(speak).toHaveBeenLastCalledWith(model.text, 'en', expect.objectContaining({ startAt: model.text.indexOf('Second one') }));
    expect(card.getAttribute('data-tts-state')).toBe('playing');
    act(() => speech.pause());
    const target = words().find(word => word.textContent!.startsWith('ends'))!;
    fireEvent.click(target);
    expect(speak).toHaveBeenLastCalledWith(model.text, 'en', expect.objectContaining({ startAt: Number(target.dataset.start) }));
    expect(card.getAttribute('data-tts-state')).toBe('playing');
  });

  it('a pause belongs to its text: another text shows Play and starts from the beginning', () => {
    const { speech, model, card, speak } = setup('en');
    act(() => speech.speak('Another room. Its own words.', 'en', 14));
    act(() => speech.pause());
    expect(card.getAttribute('data-tts-state')).toBe('stopped');
    expect(card.querySelector('[data-spoken]')).toBeNull();
    const toggle = within(card).getByTestId('tts-toggle');
    expect(toggle.getAttribute('aria-label')).toBe('Play');
    fireEvent.click(toggle);
    expect(speak).toHaveBeenLastCalledWith(model.text, 'en', expect.objectContaining({ startAt: 0 }));
  });

  it('a muted card whose store was stopped shows no pause and has disabled controls', () => {
    const { speech, model, card } = setup('en');
    act(() => speech.speak(model.text, 'en', 5));
    act(() => speech.pause());
    act(() => { a11yStore.set({ voiceMuted: true }); speech.stop(); });
    expect(card.getAttribute('data-tts-state')).toBe('stopped');
    expect(card.querySelector('[data-spoken]')).toBeNull();
    expect((within(card).getByTestId('tts-toggle') as HTMLButtonElement).disabled).toBe(true);
  });

  it('Rewind shows a circular arrow that is not mirrored in Arabic', () => {
    for (const language of ['en', 'ar'] as const) {
      const icon = within(setup(language).card).getByTestId('tts-rewind').querySelector('svg')!;
      expect(icon.classList.contains('lucide-rotate-ccw')).toBe(true);
      expect(icon.classList.contains('rp-mirror')).toBe(false);
      cleanup();
    }
  });

  it('Rewind jumps to the start of the previous sentence, and to the beginning from the first sentence or when stopped', () => {
    const { speech, model, card, events, speak } = setup('en');
    const rewind = within(card).getByTestId('tts-rewind');
    fireEvent.click(rewind); // stopped: from the start
    expect(speak).toHaveBeenLastCalledWith(model.text, 'en', expect.objectContaining({ startAt: 0 }));
    const thirdStart = model.text.indexOf('Third sentence');
    act(() => events().onBoundary?.({ charIndex: thirdStart + 6 }));
    fireEvent.click(rewind);
    expect(speak).toHaveBeenLastCalledWith(model.text, 'en', expect.objectContaining({ startAt: model.text.indexOf('Second one') }));
    act(() => events().onBoundary?.({ charIndex: 2 }));
    fireEvent.click(rewind);
    expect(speak).toHaveBeenLastCalledWith(model.text, 'en', expect.objectContaining({ startAt: 0 }));
    expect(speech.getState().state).toBe('playing');
  });

  it('is hidden when voice is off in the CMS, disabled without audio support or while muted, and labelled in Arabic', () => {
    const off = setup('en', { voiceAllowed: false });
    expect(within(off.card).queryByTestId('tts-rewind')).toBeNull(); expect(within(off.card).queryByTestId('tts-toggle')).toBeNull();
    cleanup();
    const unsupported = setup('en', { audioSupported: false });
    expect((within(unsupported.card).getByTestId('tts-rewind') as HTMLButtonElement).disabled).toBe(true);
    expect((within(unsupported.card).getByTestId('tts-toggle') as HTMLButtonElement).disabled).toBe(true);
    cleanup();
    a11yStore.set({ voiceMuted: true });
    const muted = setup('en');
    expect((within(muted.card).getByTestId('tts-toggle') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(within(muted.card).getByTestId('tts-toggle'));
    expect(muted.speak).not.toHaveBeenCalled();
    cleanup(); a11yStore.set({ voiceMuted: false });
    const arabic = setup('ar');
    expect(within(arabic.card).getByTestId('tts-rewind').getAttribute('aria-label')).toBe('ترجيع');
    expect(within(arabic.card).getByTestId('tts-toggle').getAttribute('aria-label')).toBe('تشغيل');
    act(() => arabic.speech.speak(arabic.model.text, 'ar', 0));
    expect(within(arabic.card).getByTestId('tts-toggle').getAttribute('aria-label')).toBe('إيقاف مؤقت');
    act(() => arabic.speech.pause());
    expect(within(arabic.card).getByTestId('tts-toggle').getAttribute('aria-label')).toBe('متابعة');
    expect(within(arabic.card).getByRole('group').getAttribute('aria-label')).toBe('صوت وصف الغرفة');
  });

  it('sits in the hero next to the mute toggle without changing the close / mute buttons or the Start / Go order', () => {
    const { card } = setup('en');
    expect(card.querySelectorAll('.rp-hero .rp-round').length).toBe(2);
    expect(card.querySelectorAll('.rp-hero .rp-tts .rp-tts-btn').length).toBe(2);
    expect([...card.querySelector('.rp-actions')!.children].map(button => button.textContent)).toEqual(['Start here', 'Go here']);
  });
});

describe('F3: Start here 20% / Go here 80%', () => {
  const css = (file: string) => fs.readFileSync(path.resolve(file), 'utf8');
  it('splits the floating card row 1fr : 4fr (20 : 80), keeps the gap and a readable wrapped Start label', () => {
    const popup = css('apps/web/components/room-popup/room-popup.css');
    expect(popup).toMatch(/\.rp-actions\{display:grid;grid-template-columns:minmax\(0,1fr\) minmax\(0,4fr\);gap:var\(--rp-gap-s\)/);
    const start = popup.match(/\.rp-start\{[^}]*\}/)![0];
    expect(start).toContain('white-space:normal');
    expect(start).not.toMatch(/text-overflow|overflow:hidden/);
    expect(popup).toMatch(/\.rp-btn\{min-height:var\(--rp-btn-h\);height:auto/);
  });
  it('applies the same split in the low reach dock', () => {
    const dock = css('apps/web/components/low-reach/low-reach.css');
    expect(dock).toMatch(/\.lr-dock \.rp-actions\{grid-template-columns:minmax\(0,1fr\) minmax\(0,4fr\)/);
    expect(dock).toContain('.lr-dock .rp-btn{min-height:var(--lr-t)');
  });
  it('respects reduced motion for the word highlight and keeps the buttons at least 44px', () => {
    const popup = css('apps/web/components/room-popup/room-popup.css');
    expect(popup).toContain('[data-a11y-motion=reduced] .rp-word{transition:none}');
    expect(popup).toMatch(/@media\(prefers-reduced-motion:reduce\)\{\.rp-word\{transition:none\}\}/);
    // 36px circle plus a 5px hit-area inset on every side = 46px
    expect(Number(popup.match(/--rp-close:(\d+)px/)![1]) + 2 * Number(popup.match(/\.rp-tts-btn::before\{[^}]*inset:-(\d+)px/)![1])).toBeGreaterThanOrEqual(44);
  });
});
