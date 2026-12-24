// @vitest-environment jsdom
// The place card as a bottom sheet on a narrow screen (D-academy-7): apps/web/components/room-popup/RoomPopup.tsx, RoomPopupCard.tsx and place-sheet.css.
import React from 'react';
import { readFileSync } from 'node:fs';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Floor, Room, RoomContent } from '@wayfinding/map-engine';
import { RoomPopup } from '../../apps/web/components/room-popup/RoomPopup';
import { createPopupBridge } from '../../apps/web/components/room-popup/popupBridge';
import { DockedRoomCard } from '../../apps/web/components/low-reach/DockedRoomCard';
import floor from '../../data/buildings/B03/GF.json';

beforeAll(() => { globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver; });
let narrow = true;
beforeEach(() => {
  narrow = true;
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(max-width: 600px)' && narrow, media: query, addEventListener() {}, removeEventListener() {} }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const base = floor.rooms.find(item => item.polygon || item.displayFootprint) as unknown as Room;
const room: Room = { ...base, navigationPartial: true, navigationNote: { en: 'Mapped approach only', ar: 'المدخل الموضح فقط' } };
const content: RoomContent = { id: room.contentRef, description: { en: 'Live room description', ar: 'وصف الغرفة' }, placeholder: false, image: null, imageAlt: { en: 'Room photo', ar: 'صورة الغرفة' } };
const choice = { options: [{ id: 'elevator' as const, available: true, name: 'Lift 1' }, { id: 'escalator' as const, available: true, name: 'Escalator 1' }], down: false, onChoose: vi.fn(), onBack: vi.fn() };

function mount(props: Partial<React.ComponentProps<typeof RoomPopup>> = {}) {
  const bridge = createPopupBridge();
  const view = render(<RoomPopup bridge={bridge} room={room} content={content} floor={floor.floor as Floor} language="en" takeFocus={false} destinationLabel={false} reducedMotion={false} {...props} />);
  return { bridge, shell: view.container.querySelector<HTMLElement>('.room-popup')!, view };
}

describe('the place sheet', () => {
  it('is used only on a narrow screen, off the route screen', () => {
    const { shell, bridge, view } = mount();
    expect(shell.hasAttribute('data-sheet')).toBe(true);
    expect(bridge.sheet).toBe(true);
    // The name pill marks the block in place of the card's tail.
    expect(view.container.querySelector('.room-popup-label')?.textContent).toContain(room.code);
    cleanup();
    expect(mount({ routeScreen: true }).shell.hasAttribute('data-sheet')).toBe(false);
    expect(screen.queryByRole('button', { name: 'More' })?.classList.contains('rp-sheet-more')).not.toBe(true);
    cleanup(); narrow = false;
    const wide = mount();
    expect(wide.shell.hasAttribute('data-sheet')).toBe(false);
    expect(wide.view.container.querySelector('.rp-sheet-more')).toBeNull();
    expect(wide.view.container.querySelector('.room-popup-label')).toBeNull();
  });
  it('leaves the Low reach card alone', () => {
    const { container } = render(<DockedRoomCard room={room} content={content} floor={floor.floor as Floor} language="en" takeFocus={false} />);
    expect(container.querySelector('[data-sheet],.rp-sheet-more')).toBeNull();
  });
  it('puts More on the floor line, which opens the text and notes, and Less closes them', () => {
    const { view } = mount();
    const card = screen.getByTestId('room-details');
    const more = within(card.querySelector<HTMLElement>('.rp-meta')!).getByRole('button', { name: 'More' });
    expect(card.hasAttribute('data-more')).toBe(false);
    expect(view.container.querySelectorAll('.rp-more')).toHaveLength(1);
    // Closed, the card still says that the route has a note.
    expect(card.querySelector('.rp-desc>.rp-note-hint')?.textContent).toBe('Route note available');
    fireEvent.click(more);
    expect(card.hasAttribute('data-more')).toBe(true);
    expect(more.getAttribute('aria-expanded')).toBe('true');
    expect(card.querySelector('.rp-notes')?.textContent).toContain('Mapped approach only');
    fireEvent.click(within(card).getByRole('button', { name: 'Less' }));
    expect(card.hasAttribute('data-more')).toBe(false);
    expect(card.querySelector('.rp-notes')).toBeNull();
  });
  it('asks lift or escalator inside the sheet, without More', () => {
    const { shell } = mount({ choice });
    expect(shell.hasAttribute('data-sheet')).toBe(true);
    expect(within(shell).getByTestId('way-choice')).toBeTruthy();
    expect(shell.querySelector('.rp-sheet-more')).toBeNull();
  });
  it('hides the quick bar, keeps the controls above the sheet and frames the map above it', () => {
    const css = readFileSync('apps/web/components/room-popup/place-sheet.css', 'utf8');
    expect(css).toMatch(/:has\(>\.room-popup\[data-sheet\]\) \.quick-phone\{display:none\}/);
    expect(css).toMatch(/--nb-above:calc\(var\(--sheet-room,0px\)/);
    expect(css).toMatch(/\[data-tall\]\) :is\([^)]*\.map-floor-switch[^)]*\)\{visibility:hidden\}/);
    expect(css).toMatch(/\.map-free[^{]*\{inset:[^}]*--sheet-map/);
    expect(css.replace(/\/\*[\s\S]*?\*\//g, '').match(/#[0-9a-fA-F]{3,8}\b|rgba?\(|font-family|font-size:\s*[\d.]+px/g) ?? []).toEqual([]);
  });
});
