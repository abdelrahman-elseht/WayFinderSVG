// @vitest-environment jsdom
// Covers apps/web/components/room-popup/RoomPopup.tsx: focus into the card on open, Escape closes, focus returns to the opener;
// bridge publication; the compact Follow label. Placement itself is covered by tests/unit/room-popup-model.test.ts.
import { readFileSync } from 'node:fs';
import { useState } from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { Floor, Room, RoomContent } from '@wayfinding/map-engine';
import { RoomPopup } from '../../apps/web/components/room-popup/RoomPopup';
import { createPopupBridge } from '../../apps/web/components/room-popup/popupBridge';
import { RoomPopupCard } from '../../apps/web/components/room-popup/RoomPopupCard';
import { mapRasterFor } from '../../apps/web/lib/map-raster';
import { a11yStore } from '../../apps/web/components/a11y/a11y-store';
import { OfferMarksProvider } from '../../apps/web/components/offers/OfferMark';
import floor from '../../data/buildings/B03/GF.json';

beforeAll(() => { globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver; });
afterEach(() => { cleanup(); vi.restoreAllMocks(); a11yStore.set({ voiceMuted: false }); });
const room = floor.rooms.find(item => item.polygon || item.displayFootprint) as Room;
const content: RoomContent = { id: room.contentRef, description: { en: 'Live room description', ar: 'وصف الغرفة' }, placeholder: false, image: null, imageAlt: { en: 'Room photo', ar: 'صورة الغرفة' } };

const signed: RoomContent = { ...content, signLanguageVideo: { url: '/media/room.webm', transcript: { en: 'Supplied recording', ar: 'تسجيل مقدم' } } };

function Host({ bridge, label = false, language = 'en' as const, withDialog = false }: { bridge: ReturnType<typeof createPopupBridge>; label?: boolean; language?: 'en' | 'ar'; withDialog?: boolean }) {
  const [open, setOpen] = useState(false);
  return <div>
    <button data-room-id={room.id} onClick={() => setOpen(true)}>open {room.code}</button>
    {withDialog && <div role="dialog" aria-label="other dialog" />}
    {open && <RoomPopup bridge={bridge} room={room} content={content} floor={floor.floor as Floor} language={language} takeFocus destinationLabel={label} reducedMotion={false} onClose={() => setOpen(false)} />}
  </div>;
}

describe('room pop-up', () => {
  it('moves focus into the card on open, closes on Escape and returns focus to the list item', async () => {
    const bridge = createPopupBridge();
    render(<Host bridge={bridge} />);
    const opener = screen.getByRole('button', { name: `open ${room.code}` });
    opener.focus(); fireEvent.click(opener);
    const card = screen.getByTestId('room-details');
    // Focus moves in the next frame (D038: focus() forces a layout inside the tap).
    await waitFor(() => expect(document.activeElement).toBe(card));
    expect(card.contains(document.activeElement)).toBe(true);
    expect(bridge.targetId).toBe(room.id);
    expect(bridge.shell?.contains(card)).toBe(true);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByTestId('room-details')).toBeNull();
    expect(document.activeElement).toBe(opener);
    expect(bridge.targetId).toBeNull(); expect(bridge.shell).toBeNull();
  });

  it('returns focus to the list item when the card is closed with its own close button', () => {
    const bridge = createPopupBridge();
    render(<Host bridge={bridge} />);
    const opener = screen.getByRole('button', { name: `open ${room.code}` });
    opener.focus(); fireEvent.click(opener);
    fireEvent.click(screen.getByLabelText('Close'));
    expect(screen.queryByTestId('room-details')).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it('leaves Escape to an open dialog', () => {
    render(<Host bridge={createPopupBridge()} withDialog />);
    fireEvent.click(screen.getByRole('button', { name: `open ${room.code}` }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.getByTestId('room-details')).toBeTruthy();
  });

  it('keeps the card a normal labelled DOM element in en and ar with the close button first in tab order', () => {
    for (const language of ['en', 'ar'] as const) {
      const { unmount } = render(<Host bridge={createPopupBridge()} language={language} />);
      fireEvent.click(screen.getAllByRole('button')[0]);
      const card = screen.getByTestId('room-details');
      expect(card.getAttribute('aria-label')).toBeTruthy();
      expect(card.getAttribute('dir')).toBe(language === 'ar' ? 'rtl' : 'ltr');
      expect(card.closest('.room-popup')?.getAttribute('dir')).toBe(language === 'ar' ? 'rtl' : 'ltr');
      expect(card.querySelector('h2')?.textContent).toBe(room.name[language]);
      expect(card.querySelector('button')?.getAttribute('aria-label')).toBeTruthy();
      unmount();
    }
  });

  it('renders the compact Follow label (name and code, hidden from assistive tech) only for the destination', () => {
    const bridge = createPopupBridge();
    const { unmount } = render(<Host bridge={bridge} label />);
    fireEvent.click(screen.getAllByRole('button')[0]);
    const label = document.querySelector('.room-popup-label')!;
    expect(label.getAttribute('aria-hidden')).toBe('true');
    expect(label.textContent).toContain(room.name.en); expect(label.textContent).toContain(room.code);
    expect(label.querySelector('.rp-badge')?.textContent).toBe('G'); // white circle with the floor letter (ground floor)
    expect(bridge.growthId).toBe(room.id);
    unmount();
    render(<Host bridge={createPopupBridge()} />);
    fireEvent.click(screen.getAllByRole('button')[0]);
    expect(document.querySelector('.room-popup-label')).toBeNull();
  });

  it('renders the minimized chip as a labelled button that opens the card, and publishes minimized to the loop (D039)', () => {
    const bridge = createPopupBridge();
    const onExpand = vi.fn();
    render(<RoomPopup bridge={bridge} room={room} content={content} floor={floor.floor as Floor} language="en" takeFocus={false} destinationLabel minimized onExpand={onExpand} reducedMotion={false} onClose={() => {}} />);
    const chip = screen.getByTestId('room-popup-chip');
    expect(chip.tagName).toBe('BUTTON');
    expect(chip.closest('.room-popup-label')?.getAttribute('aria-hidden')).toBeNull();
    expect(chip.getAttribute('aria-label')).toContain(room.name.en); expect(chip.getAttribute('aria-label')).toContain('Show room details');
    expect(bridge.minimized).toBe(true);
    fireEvent.click(chip);
    expect(onExpand).toHaveBeenCalledTimes(1);
  });

  it('has no chip when the card is not minimized, and clears nothing else on unmount', () => {
    const bridge = createPopupBridge();
    const { unmount } = render(<RoomPopup bridge={bridge} room={room} content={content} floor={floor.floor as Floor} language="ar" takeFocus={false} destinationLabel={false} reducedMotion={false} onClose={() => {}} />);
    expect(screen.queryByTestId('room-popup-chip')).toBeNull();
    expect(bridge.minimized).toBe(false);
    unmount();
    expect(bridge.shell).toBeNull();
  });

  it('lays the card out as in mockup v5: photo hero with name and code, description, Start here and Go here', () => {
    const actions = { onClose: vi.fn(), onDestination: vi.fn(), onStart: vi.fn(), onSpeak: vi.fn(), onStop: vi.fn(), onSignLanguage: vi.fn() };
    render(<RoomPopupCard room={room} content={signed} floor={floor.floor as Floor} language="en" {...actions} />);
    const card = screen.getByTestId('room-details');
    const hero = card.querySelector('.rp-hero')!;
    expect(hero.querySelector('svg image')?.getAttribute('href')).toBe(mapRasterFor(floor.floor.mapAsset)?.url ?? floor.floor.mapAsset); // drawing crop until a photo exists
    expect(hero.querySelector('h2')?.textContent).toBe(room.name.en);
    expect(hero.querySelector('.rp-meta')?.textContent).toBe(`${room.code} · ${floor.floor.name.en}`);
    expect(hero.querySelector('.rp-close')).toBe(card.querySelector('button')); // close is first in tab order
    expect(hero.querySelectorAll('.rp-round').length).toBe(2); // close and mute
    const row = card.querySelector('.rp-actions')!;
    expect([...row.children].map(button => button.textContent)).toEqual(['Start here', 'Go here']);
    fireEvent.click(within(card).getByRole('button', { name: 'Go here' })); fireEvent.click(within(card).getByRole('button', { name: 'Start here' }));
    fireEvent.click(within(card).getByTestId('sign-language-action'));
    fireEvent.click(within(card).getByRole('button', { name: 'Close' }));
    for (const action of [actions.onClose, actions.onDestination, actions.onStart, actions.onSignLanguage]) expect(action).toHaveBeenCalledTimes(1);
    expect(within(card).queryByRole('button', { name: 'Replay description' })).toBeNull(); // the audio row is gone; voice is the mute toggle on the hero
    expect(within(card).getByTestId('sign-language-action').textContent).toBe('Sign language');
    expect(card.querySelector('.rp-desc-text')?.textContent).toBe('Live room description'); // spans split the words; the text itself is unchanged
  });

  it('puts a supplied photo in the hero slot and keeps the sign tile out when the room has no sign video', () => {
    render(<RoomPopupCard room={room} content={{ ...content, image: '/media/room.webp' }} floor={floor.floor as Floor} language="en" />);
    const hero = screen.getByTestId('room-details').querySelector('.rp-hero')!;
    expect(hero.querySelector('img.rp-photo')?.getAttribute('src')).toBe('/media/room.webp');
    expect(hero.querySelector('.rp-drawing')).toBeNull();
    expect(screen.queryByTestId('sign-language-action')).toBeNull();
  });

  it('shows Arabic labels, a partial-route note and the clamped description toggle when the text is cut off', () => {
    const qualified = { ...room, navigationPartial: true, navigationNote: { en: 'Mapped approach only', ar: 'المدخل الموضح فقط' } };
    const spy = vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(120);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(60);
    render(<RoomPopupCard room={qualified} content={signed} floor={floor.floor as Floor} language="ar" />);
    const card = screen.getByTestId('room-details');
    expect(within(card).getByRole('button', { name: 'اذهب إلى هنا' })).toBeTruthy();
    expect(within(card).getByRole('button', { name: 'ابدأ من هنا' })).toBeTruthy();
    // Notes are kept under the disclosure: a short hint while collapsed, the full notes after More.
    expect(within(card).queryByText('المدخل الموضح فقط')).toBeNull();
    expect(within(card).getByText('تتوفر ملاحظة عن المسار')).toBeTruthy();
    const more = within(card).getByRole('button', { name: 'المزيد' });
    expect(more.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(more);
    expect(within(card).getByRole('button', { name: 'أقل' }).getAttribute('aria-expanded')).toBe('true');
    expect(card.querySelector('.rp-desc-text')?.hasAttribute('data-open')).toBe(true);
    expect(card.querySelector('#room-popup-notes')?.textContent).toContain('المدخل الموضح فقط'); expect(card.querySelector('#room-popup-notes strong')?.textContent).toBe('مسار جزئي');
    expect(within(card).queryByText('تتوفر ملاحظة عن المسار')).toBeNull();
    spy.mockRestore();
  });

  it('has no hint when a room has no notes (confirmed outline, no partial route)', () => {
    render(<RoomPopupCard room={{ ...room, geometryStatus: 'confirmed', navigationPartial: false, navigationNote: undefined }} content={content} floor={floor.floor as Floor} language="en" />);
    expect(screen.queryByText('Route note available')).toBeNull();
  });

  it('mute toggle on the hero reads and writes the shared voiceMuted state, with aria-pressed and en/ar names', () => {
    for (const [language, mute, unmute] of [['en', 'Mute voice', 'Unmute voice'], ['ar', 'كتم الصوت', 'إلغاء كتم الصوت']] as const) {
      a11yStore.set({ voiceMuted: false });
      const { unmount } = render(<RoomPopupCard room={room} content={content} floor={floor.floor as Floor} language={language} />);
      const button = within(screen.getByTestId('room-details')).getByRole('button', { name: mute });
      expect(button.getAttribute('aria-pressed')).toBe('false'); expect(button.closest('.rp-hero')).toBeTruthy(); expect(button.querySelector('svg')).toBeTruthy();
      fireEvent.click(button);
      expect(a11yStore.get().voiceMuted).toBe(true); // what the header button and the accessibility panel read
      expect(within(screen.getByTestId('room-details')).getByRole('button', { name: unmute }).getAttribute('aria-pressed')).toBe('true');
      act(() => { a11yStore.set({ voiceMuted: false }); }); // changed elsewhere: the card follows
      expect(within(screen.getByTestId('room-details')).getByRole('button', { name: mute }).getAttribute('aria-pressed')).toBe('false');
      unmount();
    }
  });

  it('hides the mute toggle when voice is off in the CMS', () => {
    render(<RoomPopupCard room={room} content={content} floor={floor.floor as Floor} language="en" voiceAllowed={false} />);
    expect(screen.queryByRole('button', { name: 'Mute voice' })).toBeNull();
  });
});

describe('a shop\'s logo on the card (D130)', () => {
  const logo = `/api/media/${'d'.repeat(64)}.webp`;
  const shop = { ...room, place: { logo } } as unknown as Room;
  const card = (item: Room, language: 'en' | 'ar' = 'en') => { cleanup(); render(<RoomPopupCard room={item} content={content} floor={floor.floor as Floor} language={language} />); return screen.getByTestId('room-details'); };
  const parts = (element: HTMLElement) => [...element.children].map(child => child.classList[child.classList.length - 1]);

  it('heads the card below the photo, outside the body\'s scroll: logo, then name, code and floor, one heading; the same in Arabic', () => {
    for (const [language, dir] of [['en', 'ltr'], ['ar', 'rtl']] as const) {
      const element = card(shop, language);
      expect(element.getAttribute('dir')).toBe(dir); expect(parts(element)).toEqual(['rp-hero', 'rp-head', 'rp-body']);
      const head = element.querySelector<HTMLElement>('.rp-head')!; expect(parts(head)).toEqual(['rp-logo', 'rp-id']);
      expect(head.querySelector('.rp-logo img')!.getAttribute('src')).toBe(logo); expect(element.querySelector('.rp-over')).toBeNull();
      expect(within(element).getAllByRole('heading')).toHaveLength(1); expect(head.querySelector('.rp-meta')!.textContent).toBe(`${room.code} · ${floor.floor.name[language]}`);
    }
  });
  it('keeps the offers mark beside the place line, and on a card without a logo inside it, as before', () => {
    const marked = (item: Room) => { cleanup(); render(<OfferMarksProvider value={{ label: 'Offers', roomIds: new Set([room.id]) }}><RoomPopupCard room={item} content={content} floor={floor.floor as Floor} language="en" /></OfferMarksProvider>); return screen.getByTestId('offer-mark').parentElement!.className; };
    expect(marked(shop)).toBe('rp-id'); expect(marked(room)).toBe('rp-meta');
  });
  it('leaves a card without a logo, or with one that does not load, with the name on the photo', () => {
    const plain = card(room); expect(parts(plain)).toEqual(['rp-hero', 'rp-body']); expect(plain.querySelector('.rp-hero .rp-over h2')).toBeTruthy(); const markup = plain.innerHTML;
    const failing = card(shop); fireEvent.error(failing.querySelector('.rp-logo img')!); expect(parts(failing)).toEqual(['rp-hero', 'rp-body']); expect(failing.innerHTML).toBe(markup);
  });
  it('shows the bare logo in the lists, and a round one on the card, placed by the reading direction', () => {
    const css = readFileSync('apps/web/components/place-logo.css', 'utf8');
    for (const [, rule] of css.matchAll(/(?:\.place-logo|\.lr-logo|\.room-symbol-logo)\{([^}]*)\}/g)) expect(rule).not.toMatch(/background|border|box-shadow/);
    expect(css).toMatch(/\.rp-logo\{[^}]*border-radius:50%[^}]*border:var\(--rp-line-w\) solid var\(--rp-logo-line\)/); expect(css).not.toContain('box-shadow');
    expect(css).not.toMatch(/(?:margin|padding|inset)-(?:left|right)|[{;](?:left|right):/);
  });
});
