// @vitest-environment jsdom
// Covers the card's speech features (F2 Listen / Pause / Continue / Start again, F3 the main button and the row of actions, F4 karaoke highlight and tap-to-seek, F5 notes spoken):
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

  it('marks words spoken as boundary events arrive and highlights the note words under More, which opens itself as speech starts', () => {
    const { speech, model, card, events, words } = setup('en');
    act(() => speech.speak(model.text, 'en', 0));
    expect(card.getAttribute('data-tts-state')).toBe('playing');
    // Open from the start: opening later would move the highlighted word up the screen (the card grows upward).
    expect(card.querySelector('#room-popup-notes')).not.toBeNull();
    expect(words().every(word => word.dataset.spoken === 'false')).toBe(true);
    const second = words().find(word => word.textContent!.startsWith('Second'))!;
    act(() => events().onBoundary?.({ charIndex: Number(second.dataset.start) }));
    const flags = words().map(word => word.dataset.spoken);
    expect(flags.slice(0, flags.indexOf('false')).every(flag => flag === 'true')).toBe(true);
    expect(second.dataset.spoken).toBe('true');
    expect(second.hasAttribute('data-current')).toBe(true);
    expect(words().at(-1)!.dataset.spoken).toBe('false');
    // Speech reaches the notes: their words are highlighted.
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

describe('no scroll bar in the card', () => {
  it('hides the bar of both cards and fades only what scrolls', () => {
    for (const [file, box] of [['room-popup.css', '.rp-scroll'], ['dock-card.css', '.rp-body']]) {
      const css = fs.readFileSync(path.resolve(__dirname, '../../apps/web/components/room-popup', file), 'utf8');
      expect(css).toContain(`${box}:where(`);
      expect(css).toContain('scrollbar-width:none');
      expect(css).toContain('::-webkit-scrollbar{display:none}');
      expect(css).toContain('animation-timeline:scroll(self)');
    }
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

describe('F2: Listen, Pause, Continue and Start again', () => {
  it('Pause cancels the voice and keeps the highlight; Continue goes on from the start of that word', () => {
    const { speech, model, card, stop, speak, events, words } = setup('en');
    act(() => speech.speak(model.text, 'en', 0));
    const toggle = within(card).getByTestId('tts-toggle');
    expect(toggle.textContent).toBe('Pause'); expect(toggle.dataset.action).toBe('pause');
    const second = words().find(word => word.textContent!.startsWith('Second'))!;
    const old = events();
    act(() => old.onBoundary?.({ charIndex: Number(second.dataset.start) + 3, estimated: true }));
    fireEvent.click(toggle);
    expect(stop).toHaveBeenCalledOnce();
    act(() => old.onEnd?.('stopped')); // the cancelled utterance reports late
    expect(card.getAttribute('data-tts-state')).toBe('paused');
    expect(second.hasAttribute('data-current')).toBe(true);
    expect(words().at(-1)!.dataset.spoken).toBe('false');
    expect(toggle.textContent).toBe('Continue'); expect(toggle.dataset.action).toBe('play');
    fireEvent.click(toggle);
    expect(speak).toHaveBeenLastCalledWith(model.text, 'en', expect.objectContaining({ startAt: Number(second.dataset.start) }));
    expect(card.getAttribute('data-tts-state')).toBe('playing');
    // After a natural end Listen starts from the beginning.
    act(() => events().onEnd?.('ended'));
    expect(toggle.textContent).toBe('Listen');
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

  it('Start again while paused plays from the beginning; a tapped word seeks and plays', () => {
    const { speech, model, card, events, speak, words } = setup('en');
    act(() => speech.speak(model.text, 'en', 0));
    act(() => events().onBoundary?.({ charIndex: model.text.indexOf('Third sentence') }));
    act(() => speech.pause());
    fireEvent.click(within(card).getByTestId('tts-restart')); // was Rewind (previous sentence): the chosen design's button says "Start again"
    expect(speak).toHaveBeenLastCalledWith(model.text, 'en', expect.objectContaining({ startAt: 0 }));
    expect(card.getAttribute('data-tts-state')).toBe('playing');
    act(() => speech.pause());
    const target = words().find(word => word.textContent!.startsWith('ends'))!;
    fireEvent.click(target);
    expect(speak).toHaveBeenLastCalledWith(model.text, 'en', expect.objectContaining({ startAt: Number(target.dataset.start) }));
    expect(card.getAttribute('data-tts-state')).toBe('playing');
  });

  it('a pause belongs to its text: another text shows Listen and starts from the beginning', () => {
    const { speech, model, card, speak } = setup('en');
    act(() => speech.speak('Another room. Its own words.', 'en', 14));
    act(() => speech.pause());
    expect(card.getAttribute('data-tts-state')).toBe('stopped');
    expect(card.querySelector('[data-spoken]')).toBeNull();
    const toggle = within(card).getByTestId('tts-toggle');
    expect(toggle.textContent).toBe('Listen');
    fireEvent.click(toggle);
    expect(speak).toHaveBeenLastCalledWith(model.text, 'en', expect.objectContaining({ startAt: 0 }));
  });

  it('a muted card whose store was stopped shows no pause; Listen is there to unmute and speak', () => {
    const { speech, model, card, speak } = setup('en');
    act(() => speech.speak(model.text, 'en', 5));
    act(() => speech.pause());
    act(() => { a11yStore.set({ voiceMuted: true }); speech.stop(); });
    expect(card.getAttribute('data-tts-state')).toBe('stopped');
    expect(card.querySelector('[data-spoken]')).toBeNull();
    const toggle = within(card).getByTestId('tts-toggle') as HTMLButtonElement;
    expect(toggle.disabled).toBe(false); expect(toggle.textContent).toBe('Listen'); // was disabled: the card's own unmute button is gone
    fireEvent.click(toggle);
    expect(a11yStore.get().voiceMuted).toBe(false);
    expect(speak).toHaveBeenLastCalledWith(model.text, 'en', expect.objectContaining({ startAt: 0 }));
  });

  it('Start again shows a circular arrow that is not mirrored in Arabic', () => {
    for (const language of ['en', 'ar'] as const) {
      const view = setup(language);
      act(() => view.speech.speak(view.model.text, language, 0));
      const icon = within(view.card).getByTestId('tts-restart').querySelector('svg')!;
      expect(icon.classList.contains('lucide-rotate-ccw')).toBe(true);
      expect(icon.classList.contains('rp-mirror')).toBe(false);
      cleanup();
    }
  });

  it('keeps Sign language usable for the whole time the card speaks; Start again is one slot more', () => {
    const onSignLanguage = vi.fn();
    const { speech, model, card, events } = setup('en', { content: { ...content, signLanguageVideo: { url: '/sign.mp4' } }, onSignLanguage } as never);
    const row = () => [...card.querySelectorAll<HTMLButtonElement>('.rp-row button')];
    const labels = () => row().map(button => button.textContent);
    expect(labels()).toEqual(['Listen', 'Sign language', 'Start from there']);
    const [first, sign] = row();
    first.focus(); fireEvent.click(first);
    expect(labels()).toEqual(['Pause', 'Sign language', 'Start again', 'Start from there']);
    expect(row()[0]).toBe(first); expect(row()[1]).toBe(sign); expect(document.activeElement).toBe(first);
    fireEvent.click(sign); expect(onSignLanguage).toHaveBeenCalledTimes(1); expect(sign.disabled).toBe(false);
    act(() => speech.pause());
    expect(labels()).toEqual(['Continue', 'Sign language', 'Start again', 'Start from there']);
    fireEvent.click(row()[1]); expect(onSignLanguage).toHaveBeenCalledTimes(2);
    sign.focus(); act(() => speech.speak(model.text, 'en', 0)); act(() => events().onEnd?.('ended'));
    expect(labels()).toEqual(['Listen', 'Sign language', 'Start from there']);
    expect(row()[1]).toBe(sign); expect(document.activeElement).toBe(sign);
  });

  it('without a sign video, focus on Start again goes to Listen when speech ends', () => {
    const { card, events } = setup('en');
    const row = () => [...card.querySelectorAll<HTMLButtonElement>('.rp-row button')];
    expect(row().map(button => button.textContent)).toEqual(['Listen', 'Start from there']);
    fireEvent.click(row()[0]);
    row()[1].focus(); expect(row()[1].textContent).toBe('Start again');
    act(() => events().onEnd?.('ended'));
    expect(document.activeElement).toBe(row()[0]);
  });

  it('is absent when voice is off in the CMS, disabled without audio support or an installed voice, and labelled in Arabic', () => {
    const off = setup('en', { voiceAllowed: false });
    expect(within(off.card).queryByTestId('tts-restart')).toBeNull(); expect(within(off.card).queryByTestId('tts-toggle')).toBeNull();
    cleanup();
    const unsupported = setup('en', { audioSupported: false });
    expect((within(unsupported.card).getByTestId('tts-toggle') as HTMLButtonElement).disabled).toBe(true);
    cleanup();
    const missing = setup('en', { voiceMissing: true });
    const button = within(missing.card).getByTestId('tts-toggle') as HTMLButtonElement;
    expect(button.disabled).toBe(true); expect(button.title).toBe(t('en', 'noInstalledVoice'));
    cleanup();
    const arabic = setup('ar');
    expect(within(arabic.card).getByTestId('tts-toggle').textContent).toBe('استمع');
    act(() => arabic.speech.speak(arabic.model.text, 'ar', 0));
    expect(within(arabic.card).getByTestId('tts-toggle').textContent).toBe('إيقاف مؤقت');
    expect(within(arabic.card).getByTestId('tts-restart').textContent).toBe('من البداية');
    act(() => arabic.speech.pause());
    expect(within(arabic.card).getByTestId('tts-toggle').textContent).toBe('متابعة');
    expect(within(arabic.card).getByRole('group').getAttribute('aria-label')).toBe('إجراءات أخرى');
  });

  it('keeps Close as the only button on the picture, with Go there above the row', () => {
    const { card } = setup('en');
    expect(card.querySelectorAll('.rp-hero button').length).toBe(1);
    expect([...card.querySelectorAll('.rp-actions button')].map(button => button.textContent)).toEqual(['Go there', 'Listen', 'Start from there']);
  });
});

describe('F3: one main button and equal actions under it', () => {
  // The selectors are scoped to the pop-up with :where() (the docked card of Low reach keeps its own sheet); the scope is left out here.
  const css = (file: string) => fs.readFileSync(path.resolve(file), 'utf8').replace(/:where\(\.(room-popup|lr-dock)[^)]*\)/g, '');
  it('gives the row equal columns and a height that does not change with its labels', () => {
    const popup = css('apps/web/components/room-popup/room-popup.css');
    expect(popup).toMatch(/\.rp-row\{display:grid;grid-auto-flow:column;grid-auto-columns:minmax\(0,1fr\);gap:var\(--rp-gap-xs\)\}/); // and no negative margin: the row keeps Go there's margins
    expect(popup).toMatch(/\.rp-actions\{flex:none;display:grid;gap:var\(--rp-gap-s\)/);
    const act_ = popup.match(/\.rp-act\{[^}]*\}/)![0];
    expect(act_).toContain('min-height:var(--rp-act-h)');
    expect(act_).not.toMatch(/text-overflow|overflow:hidden|white-space:nowrap/);
    expect(popup).toMatch(/\.rp-btn\{min-height:var\(--rp-btn-h\);height:auto/);
  });
  it('respects reduced motion for the word highlight and keeps the buttons at least 44px', () => {
    const popup = css('apps/web/components/room-popup/room-popup.css');
    expect(popup).toContain('[data-a11y-motion=reduced] .rp-word{transition:none}');
    expect(popup).toMatch(/@media\(prefers-reduced-motion:reduce\)\{\s*\.rp-word\{transition:none\}\s*\}/);
    for (const token of ['--rp-btn-h', '--rp-act-h']) expect(Number(popup.match(new RegExp(`${token}:(\\d+)px`))![1])).toBeGreaterThanOrEqual(44);
    // 36px close circle plus a 6px hit-area inset on every side = 48px
    expect(Number(popup.match(/--rp-close:(\d+)px/)![1]) + 2 * Number(popup.match(/\.rp-round::before\{[^}]*inset:-(\d+)px/)![1])).toBeGreaterThanOrEqual(44);
    expect(popup).toMatch(/\.rp-more\{[^}]*min-height:44px/);
  });
  it('keeps every text of the card at 4.5:1 over an all-white picture: the identity row is solid card navy where its text begins', () => {
    const popup = css('apps/web/components/room-popup/room-popup.css'); const head = popup;
    const token = (name: string) => popup.match(new RegExp(`${name}:(#[0-9A-Fa-f]{6})`))![1];
    const light = (hex: string) => { const [r, g, b] = [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16) / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r! + .7152 * g! + .0722 * b!; };
    const contrast = (a: string, b: string) => { const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x); return (hi! + .05) / (lo! + .05); };
    for (const ink of ['--rp-on', '--rp-on-soft']) expect(contrast(token(ink), token('--rp-navy'))).toBeGreaterThanOrEqual(4.5);
    // The fade above the text is exactly as tall as the row's top padding, and ends in the solid colour.
    expect(head).toMatch(/\.rp-head\{[^}]*padding:var\(--rp-fade-h\)[^;]*;background:linear-gradient\(var\(--rp-navy-0\),var\(--rp-navy\) var\(--rp-fade-h\)\)/);
  });
});
