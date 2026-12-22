// @vitest-environment jsdom
// Ownership: bulk edit in the Content studio writes nothing until "Apply to N rooms" on a field (components/admin/bulk-fields.tsx).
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
const texts = (label: RegExp) => within(within(article()).getByText(label).closest('.cms-localized') as HTMLElement).getAllByRole('textbox') as HTMLTextAreaElement[];
const description = () => texts(/^Description$|^Description /);
const applyButtons = () => within(article()).queryAllByRole('button', { name: /^Apply to \d+ rooms?/ });
const apply = () => fireEvent.click(applyButtons()[0]);
const bulk = () => fireEvent.click(screen.getByRole('button', { name: /^Bulk edit selected/ }));
const select = (count = 2) => rooms.slice(0, count).forEach(room => fireEvent.click(within(screen.getByRole('button', { name: `Edit ${room.code}` }).closest('label')!).getByRole('checkbox')));
const single = (index: number) => fireEvent.click(screen.getByRole('button', { name: `Edit ${rooms[index].code}` }));
const mount = () => render(<CmsEditor floorId="GF" rooms={rooms} floor={floor.floor as Floor} contents={contents} published={contents} revision={'a'.repeat(64)} />);
const open = () => { mount(); select(); bulk(); };
/** Something has been written to a room and is not saved. Typed but unapplied values also count as unsaved, but not as written. */
const dirty = () => screen.queryByTestId('cms-dirty');
const written = () => dirty()?.hasAttribute('data-written') ?? false;
const field = (name: RegExp) => within(article()).getByLabelText(name) as HTMLInputElement;

describe('CMS bulk edit', () => {
  it('shows a value only when every selected room has it', () => {
    open();
    expect(description().map(box => box.value)).toEqual(['', 'نص مشترك']);
    expect(description()[0].placeholder).toMatch(/^Different in each room/);
    expect(field(/^Image URL/).value).toBe('');
    expect(field(/^Mark as placeholder/).indeterminate).toBe(true);
    expect(field(/^Text size/).value).toBe('__mixed__');
    expect(within(article()).queryAllByTestId('media-item')).toHaveLength(0);
    expect(applyButtons()).toHaveLength(0);
  });

  it('writes nothing while typing, writes only that field on Apply, and Undo takes it back', () => {
    open();
    fireEvent.change(description()[0], { target: { value: 'S' } });
    fireEvent.change(description()[0], { target: { value: 'Shared' } });
    expect(written()).toBe(false); expect(dirty()).toBeTruthy();
    expect(applyButtons().map(button => button.textContent)).toEqual([expect.stringMatching(/^Apply to 2 rooms/)]);
    apply();
    expect(written()).toBe(true);
    expect(description()[0].value).toBe('Shared');
    fireEvent.click(within(article()).getByRole('button', { name: /^Undo/ }));
    expect(dirty()).toBeNull();
    fireEvent.change(description()[0], { target: { value: 'Shared' } }); apply();
    for (const [index, item] of contents.entries()) { single(index); expect(description().map(box => box.value)).toEqual(['Shared', item.description.ar]); }
  });

  it('keeps every other kind of field unwritten until its own Apply', () => {
    open();
    fireEvent.click(field(/^Mark as placeholder/));
    fireEvent.change(texts(/^Visible map sticker label/)[0], { target: { value: 'Desk' } });
    fireEvent.change(field(/^Text size/), { target: { value: 'smaller' } });
    fireEvent.change(field(/^Map block color/), { target: { value: '#ff0000' } });
    fireEvent.change(field(/^Image URL/), { target: { value: '/media/new.webp' } });
    fireEvent.change(field(/^Video URL/), { target: { value: '/media/new.mp4' } });
    fireEvent.change(texts(/^Transcript/)[0], { target: { value: 'Signed' } });
    expect(written()).toBe(false);
    // The transcript only fits the one room that already has a video.
    expect(applyButtons().map(button => button.textContent!.match(/^Apply to \d+ rooms?/)![0])).toEqual([...Array(6).fill('Apply to 2 rooms'), 'Apply to 1 room']);
    while (applyButtons().length) apply();
    single(1);
    expect(field(/^Mark as placeholder/).checked).toBe(true);
    expect(texts(/^Visible map sticker label/)[0].value).toBe('Desk');
    expect(field(/^Text size/).value).toBe('smaller');
    expect(field(/^Image URL/).value).toBe('/media/new.webp');
    expect(field(/^Video URL/).value).toBe('/media/new.mp4');
    single(0); expect(texts(/^Transcript/)[0].value).toBe('Signed');
  });

  const tick = (index: number) => fireEvent.click(within(screen.getByRole('button', { name: `Edit ${rooms[index].code}` }).closest('label')!).getByRole('checkbox'));
  const singleRoom = () => fireEvent.click(screen.getByRole('button', { name: /^Single room/ }));

  it('keeps a typed value when a room is added, and applies it to the rooms selected at Apply', () => {
    mount(); select(1); bulk();
    fireEvent.change(description()[0], { target: { value: 'Typed' } });
    tick(1);
    expect(description()[0].value).toBe('Typed'); expect(applyButtons()[0].textContent).toMatch(/^Apply to 2 rooms/); expect(written()).toBe(false);
    apply();
    for (const index of [0, 1]) { single(index); expect(description()[0].value).toBe('Typed'); }
  });

  it('keeps typed values over leaving and re-entering bulk mode', () => {
    open(); fireEvent.change(description()[0], { target: { value: 'Typed' } });
    singleRoom();
    expect(description()[0].value).not.toBe('Typed'); expect(dirty()).toBeTruthy(); expect(written()).toBe(false);
    bulk();
    expect(description()[0].value).toBe('Typed'); expect(applyButtons()).toHaveLength(1);
  });

  it('forgets Undo when the selection changes', () => {
    open(); fireEvent.change(description()[0], { target: { value: 'Shared' } }); apply();
    expect(within(article()).getByRole('button', { name: /^Undo/ })).toBeTruthy();
    tick(1);
    expect(within(article()).queryByRole('button', { name: /^Undo/ })).toBeNull();
  });

  it('lets typed values be cancelled when no room is left selected', () => {
    open(); fireEvent.change(description()[0], { target: { value: 'Typed' } });
    tick(0); tick(1);
    fireEvent.click(within(article()).getByRole('button', { name: /^Cancel typed values/ }));
    expect(dirty()).toBeNull();
  });

  it('disables every field while no room is selected', () => {
    mount(); bulk();
    const controls = [...article().querySelectorAll<HTMLInputElement>('.cms-section :is(input,textarea,select)')];
    expect(controls.length).toBeGreaterThan(10);
    expect(controls.filter(control => !control.matches(':disabled')).map(control => control.outerHTML)).toEqual([]);
  });
});
