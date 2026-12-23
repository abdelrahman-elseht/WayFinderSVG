// @vitest-environment jsdom
// Ownership: bulk edit in the Content studio writes nothing until "Change N rooms", and then only the settings switched on (components/admin/bulk-fields.tsx,
// rooms/RoomsPage.tsx).
import React from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Floor, Room, RoomContent } from '@wayfinding/map-engine';
import CmsEditor from '../../apps/web/components/admin/CmsEditor';
import floor from '../../data/buildings/B03/GF.json';

vi.mock('next/dynamic', () => ({ default: () => () => null }));
beforeEach(() => { vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const rooms = floor.rooms.slice(0, 2) as Room[];
const contents: RoomContent[] = [
  { id: rooms[0].contentRef, description: { en: 'First text', ar: 'نص مشترك' }, placeholder: false, image: '/media/one.webp', imageAlt: { en: 'One', ar: 'واحد' }, signLanguageVideo: { url: '/media/one.mp4', transcript: { en: 'Signed one', ar: 'أ' } } },
  { id: rooms[1].contentRef, description: { en: 'Second text', ar: 'نص مشترك' }, placeholder: true, image: '/media/two.webp', imageAlt: { en: 'Two', ar: 'اثنان' }, presentation: { roofText: { size: 'larger' } } },
];
const article = () => screen.getByRole('article');
/** Turns a setting of bulk edit on, if it is off. */
const on = (section: string) => { const box = screen.getByTestId(`bulk-switch-${section}`) as HTMLInputElement; if (!box.checked) fireEvent.click(box); };
/** Opens a one-line setting, if it is closed. */
const openRow = (testid: string) => { const line = screen.getByTestId(testid); if (line.getAttribute('aria-expanded') !== 'true') fireEvent.click(line); };
const about = (language: 'en' | 'ar' = 'en') => screen.getByTestId(`room-about-${language}`) as HTMLTextAreaElement;
const description = () => [about('en'), about('ar')];
const applyButton = () => screen.queryByTestId('bulk-apply');
const apply = () => fireEvent.click(applyButton()!);
const bulkButton = () => screen.getByTestId('rooms-bulk');
const bulk = () => { if (bulkButton().getAttribute('aria-pressed') !== 'true') fireEvent.click(bulkButton()); };
const singleRoom = () => { if (bulkButton().getAttribute('aria-pressed') === 'true') fireEvent.click(bulkButton()); };
const tick = (index: number) => fireEvent.click(screen.getByRole('checkbox', { name: `${rooms[index].code} ${rooms[index].name.en}` }));
const select = (count = 2) => rooms.slice(0, count).forEach((_, index) => tick(index));
const single = (index: number) => { singleRoom(); fireEvent.click(screen.getByTestId(`room-${rooms[index].code}`)); };
const mount = () => render(<CmsEditor floorId="GF" rooms={rooms} floor={floor.floor as Floor} contents={contents} published={contents} revision={'a'.repeat(64)} />);
const open = () => { mount(); bulk(); select(); };
/** Something has been written to a room and is not saved. Typed but unapplied values also count as unsaved, but not as written. */
const dirty = () => screen.queryByTestId('cms-dirty');
const written = () => dirty()?.hasAttribute('data-written') ?? false;
const value = (name: string | RegExp) => within(article()).getByLabelText(name) as HTMLInputElement;
const cover = () => { openRow('room-media-link'); return value(/^Picture link \(the cover\)/); };
const videoLink = () => { const button = within(article()).getByRole('button', { name: 'Use a web link instead' }); if (!within(article()).queryByLabelText('Video link')) fireEvent.click(button); return value('Video link'); };

describe('CMS bulk edit', () => {
  it('shows a value only when every selected room has it, with every setting off at first', () => {
    open();
    expect(article().querySelectorAll('textarea')).toHaveLength(0); // a setting that is off shows no control
    expect(applyButton()).toBeNull();
    on('about'); on('status'); on('media'); on('name');
    expect(description().map(box => box.value)).toEqual(['', 'نص مشترك']);
    expect(about().placeholder).toMatch(/^Different in each room/);
    expect(cover().value).toBe('');
    expect((screen.getByTestId('room-placeholder') as HTMLInputElement).indeterminate).toBe(true);
    expect(value(/^Text size/).value).toBe('__mixed__');
    expect(within(article()).queryAllByTestId('media-item')).toHaveLength(0);
    expect(applyButton()).toBeNull();
  });

  it('writes nothing while typing, writes only that field on Change, and Undo takes it back', () => {
    open(); on('about');
    fireEvent.change(about(), { target: { value: 'S' } });
    fireEvent.change(about(), { target: { value: 'Shared' } });
    expect(written()).toBe(false); expect(dirty()).toBeTruthy();
    expect(applyButton()!.textContent).toBe('Change 2 rooms');
    expect(screen.getByTestId('bulk-summary').textContent).toBe('In these 2 rooms, the text will change. Visitors see it after you publish.');
    // The rooms are named before anything is written.
    for (const room of rooms) expect(screen.getByTestId('bulk-rooms').textContent).toContain(room.name.en);
    apply();
    expect(written()).toBe(true);
    fireEvent.click(screen.getByTestId('bulk-undo'));
    expect(dirty()).toBeNull();
    on('about'); fireEvent.change(about(), { target: { value: 'Shared' } }); apply();
    for (const [index, item] of contents.entries()) { single(index); expect(description().map(box => box.value)).toEqual(['Shared', item.description.ar]); }
  });

  it('keeps every other kind of field unwritten until Change, and writes what needs a video only to rooms with one', () => {
    open();
    on('status'); fireEvent.click(screen.getByTestId('room-placeholder'));
    on('name'); fireEvent.change(screen.getByTestId('room-sticker-en'), { target: { value: 'Desk' } });
    fireEvent.change(value(/^Text size/), { target: { value: 'smaller' } });
    on('colour'); fireEvent.change(within(article()).getByLabelText<HTMLInputElement>('Room colour', { selector: 'input[type=color]' }), { target: { value: '#ff0000' } });
    on('media'); fireEvent.change(cover(), { target: { value: '/media/new.webp' } });
    on('sign');
    // The transcript only fits the one room that already has a video.
    fireEvent.change(within(screen.getByTestId('cms-media-video')).getByLabelText(/^What is said in the video/), { target: { value: 'Signed' } });
    expect(written()).toBe(false);
    expect(screen.getByTestId('bulk-rooms').closest('section')!.textContent).toContain('only to rooms with a video: 1 of 2');
    apply();
    single(1);
    openRow('room-row-status'); expect((screen.getByTestId('room-placeholder') as HTMLInputElement).checked).toBe(true);
    openRow('room-row-map'); expect((screen.getByTestId('room-sticker-en') as HTMLInputElement).value).toBe('Desk');
    expect(value(/^Text size/).value).toBe('smaller');
    expect(within(article()).getByLabelText<HTMLInputElement>('Room colour', { selector: 'input[type=color]' }).value).toBe('#ff0000');
    expect(cover().value).toBe('/media/new.webp');
    openRow('room-row-sign'); expect(within(screen.getByTestId('cms-media-video')).queryByLabelText(/^What is said/)).toBeNull();
    single(0); openRow('room-row-sign');
    expect((within(screen.getByTestId('cms-media-video')).getByLabelText(/^What is said in the video/) as HTMLTextAreaElement).value).toBe('Signed');
    expect(videoLink().value).toBe('/media/one.mp4');
  });

  it('writes a video link and the summary typed for it in one Change', () => {
    open(); on('sign');
    fireEvent.change(videoLink(), { target: { value: '/media/new.mp4' } });
    fireEvent.change(within(screen.getByTestId('cms-media-video')).getByLabelText(/^What is said in the video/), { target: { value: 'Signed' } });
    apply();
    for (const index of [0, 1]) {
      single(index); openRow('room-row-sign');
      expect(videoLink().value).toBe('/media/new.mp4');
      expect((within(screen.getByTestId('cms-media-video')).getByLabelText(/^What is said in the video/) as HTMLTextAreaElement).value).toBe('Signed');
    }
  });

  it('forgets what was typed for a setting that is switched off', () => {
    open(); on('about'); on('status');
    fireEvent.change(about(), { target: { value: 'Typed' } });
    fireEvent.click(screen.getByTestId('room-placeholder'));
    fireEvent.click(screen.getByTestId('bulk-switch-about'));
    expect(screen.getByTestId('bulk-summary').textContent).toBe('In these 2 rooms, the status of the text will change. Visitors see it after you publish.');
    apply();
    for (const [index, item] of contents.entries()) { single(index); expect(about().value).toBe(item.description.en); }
  });

  it('keeps a typed value when a room is added, and applies it to the rooms selected at Change', () => {
    mount(); bulk(); select(1); on('about');
    fireEvent.change(about(), { target: { value: 'Typed' } });
    tick(1);
    expect(about().value).toBe('Typed'); expect(applyButton()!.textContent).toBe('Change 2 rooms'); expect(written()).toBe(false);
    apply();
    for (const index of [0, 1]) { single(index); expect(about().value).toBe('Typed'); }
  });

  it('keeps typed values over leaving and re-entering bulk mode', () => {
    open(); on('about'); fireEvent.change(about(), { target: { value: 'Typed' } });
    single(0);
    expect(about().value).toBe('First text'); expect(dirty()).toBeTruthy(); expect(written()).toBe(false);
    bulk();
    expect(about().value).toBe('Typed'); expect(applyButton()).toBeTruthy();
  });

  it('forgets Undo when the selection changes', () => {
    open(); on('about'); fireEvent.change(about(), { target: { value: 'Shared' } }); apply();
    expect(screen.getByTestId('bulk-undo')).toBeTruthy();
    tick(1);
    expect(screen.queryByTestId('bulk-undo')).toBeNull();
  });

  it('lets typed values be cancelled when no room is left selected', () => {
    open(); on('about'); fireEvent.change(about(), { target: { value: 'Typed' } });
    tick(0); tick(1);
    expect((applyButton() as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByTestId('bulk-cancel'));
    expect(dirty()).toBeNull();
  });

  it('offers no field while no room is selected', () => {
    mount(); bulk();
    expect(screen.queryByRole('article')).toBeNull();
    expect(screen.queryByTestId('bulk-switch-about')).toBeNull();
  });
});
