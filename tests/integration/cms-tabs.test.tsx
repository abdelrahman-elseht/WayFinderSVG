// @vitest-environment jsdom
// Ownership: the Content studio shell (CmsEditor.tsx, CmsTabs.tsx): sticky global bar, ARIA tabs, URL tab, panels that stay mounted, floor colours tab,
// Media sub-blocks and the relabelled kiosk buttons. Room editing itself is covered by cms-editor.test.tsx.
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { Floor, Room, RoomContent } from '@wayfinding/map-engine';
import CmsEditor from '../../apps/web/components/admin/CmsEditor';
import { DEFAULT_KIOSK_SETTINGS } from '../../apps/web/lib/kiosk-settings-store';
import { CURATION_ROOMS } from '../../apps/web/lib/low-reach-room-ids';
import floor from '../../data/buildings/B03/GF.json';

vi.mock('next/dynamic', async () => {
  const { default: Preview } = await import('../../apps/web/components/RoomBlockPreview');
  return { default: () => Preview };
});
beforeEach(() => { vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null); window.history.replaceState(null, '', '/cms?floorId=GF'); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const rooms = floor.rooms.slice(0, 2) as Room[];
const contents: RoomContent[] = rooms.map((room, index) => ({
  id: room.id,
  description: { en: `Room ${index + 1} description`, ar: `Room ${index + 1} Arabic description` },
  placeholder: false,
  image: `/media/room-${index + 1}.webp`,
  imageAlt: { en: `Room ${index + 1} photo`, ar: `Room ${index + 1} Arabic photo` },
  signLanguageVideo: { url: `/media/room-${index + 1}.mp4` },
}));
const settings = { draft: { ...DEFAULT_KIOSK_SETTINGS }, published: { ...DEFAULT_KIOSK_SETTINGS } };
const REVISION = 'a'.repeat(64);

function mount(extra: Partial<React.ComponentProps<typeof CmsEditor>> = {}) {
  return render(<CmsEditor floorId="GF" rooms={rooms} floor={floor.floor as Floor} contents={contents} published={contents} revision={REVISION}
    kiosk={{ initial: settings, revision: REVISION, curationRooms: CURATION_ROOMS }} {...extra} />);
}
const tab = (name: RegExp) => screen.getByRole('tab', { name });
const open = (name: RegExp) => fireEvent.click(tab(name));
const descriptionFields = () => within(screen.getByRole('article').querySelector('.cms-localized') as HTMLElement).getAllByRole('textbox') as HTMLTextAreaElement[];
const bar = () => document.querySelector('.cms-bar') as HTMLElement;

describe('CMS tabs', () => {
  it('renders a tablist with three tabs, one selected, each controlling a tabpanel', () => {
    mount();
    const list = screen.getByRole('tablist');
    const tabs = within(list).getAllByRole('tab');
    expect(tabs.map(item => item.textContent)).toEqual(['Rooms / الغرف', 'Floor colours / ألوان الطابق', 'Kiosk settings / إعدادات الكشك']);
    expect(tabs.map(item => item.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false']);
    expect(tabs.map(item => item.tabIndex)).toEqual([0, -1, -1]);
    for (const item of tabs) {
      const panel = document.getElementById(item.getAttribute('aria-controls')!)!;
      expect(panel.getAttribute('role')).toBe('tabpanel');
      expect(panel.getAttribute('aria-labelledby')).toBe(item.id);
      expect(panel.hidden).toBe(item.getAttribute('aria-selected') !== 'true');
    }
    expect(screen.getAllByRole('tabpanel')).toHaveLength(1); // hidden panels are not exposed
  });

  it('moves between tabs with the arrow keys, Home and End and writes ?tab= to the URL while keeping floorId', () => {
    mount();
    fireEvent.keyDown(tab(/^Rooms/), { key: 'ArrowRight' });
    expect(tab(/^Floor colours/).getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(tab(/^Floor colours/));
    expect(new URLSearchParams(window.location.search).get('tab')).toBe('colours');
    expect(new URLSearchParams(window.location.search).get('floorId')).toBe('GF');
    fireEvent.keyDown(tab(/^Floor colours/), { key: 'End' });
    expect(tab(/^Kiosk settings/).getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(tab(/^Kiosk settings/), { key: 'ArrowRight' });
    expect(tab(/^Rooms/).getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(tab(/^Rooms/), { key: 'ArrowLeft' });
    expect(tab(/^Kiosk settings/).getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(tab(/^Kiosk settings/), { key: 'Home' });
    expect(tab(/^Rooms/).getAttribute('aria-selected')).toBe('true');
    expect(new URLSearchParams(window.location.search).get('tab')).toBe('rooms');
  });

  it('opens the Kiosk tab when the page passes the ?tab=kiosk value', () => {
    mount({ initialTab: 'kiosk' });
    expect(tab(/^Kiosk settings/).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByTestId('kiosk-settings').closest('[role=tabpanel]')!.hasAttribute('hidden')).toBe(false);
    expect(screen.getByRole('article', { hidden: true }).closest('[role=tabpanel]')!.hasAttribute('hidden')).toBe(true);
    expect(screen.getByRole('button', { name: /^Save kiosk settings/ })).toBeTruthy();
  });

  it('keeps an unsaved description edit, the other panels and the upload status when switching tabs', async () => {
    const compressed = new File([new Uint8Array(2048)], 'photo.avif', { type: 'image/avif' });
    vi.doMock('../../apps/web/lib/media-compress', () => ({ compressForUpload: async () => ({ file: compressed, compressed: true, originalBytes: 4096, outputBytes: 2048, format: 'AVIF', width: 800, height: 600, notes: [], durationMs: 1 }) }));
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ url: `/api/media/${'b'.repeat(64)}.avif`, type: 'image/avif' })));
    mount();
    fireEvent.change(descriptionFields()[0], { target: { value: 'Edited but not saved' } });
    fireEvent.change(screen.getByLabelText(/Add pictures or videos/), { target: { files: [new File([new Uint8Array(10)], 'p.jpg', { type: 'image/jpeg' })] } });
    await waitFor(() => expect(screen.getByText(/Uploaded: /)).toBeTruthy());
    const uploadLine = screen.getByText(/Uploaded: /).textContent;
    open(/^Kiosk settings/);
    fireEvent.click(screen.getByTestId('setting-braille'));
    expect((screen.getByTestId('setting-braille') as HTMLInputElement).checked).toBe(true);
    open(/^Floor colours/); open(/^Rooms/);
    expect(descriptionFields()[0].value).toBe('Edited but not saved');
    expect(screen.getByText(/Uploaded: /).textContent).toBe(uploadLine);
    // The upload is added after the picture the room has, which stays the cover.
    expect(screen.getAllByTestId('media-item').map(item => item.querySelector('img')!.getAttribute('src'))).toEqual(['/media/room-1.webp', `/api/media/${'b'.repeat(64)}.avif`]);
    expect((screen.getByLabelText(/^Image URL/) as HTMLInputElement).value).toBe('/media/room-1.webp');
    open(/^Kiosk settings/);
    expect((screen.getByTestId('setting-braille') as HTMLInputElement).checked).toBe(true);
    vi.doUnmock('../../apps/web/lib/media-compress');
  });
});

describe('CMS global bar', () => {
  it('holds the content Save draft and Publish buttons, the floor select, status and the Navigation editor link on every tab', () => {
    mount();
    for (const name of [/^Rooms/, /^Floor colours/, /^Kiosk settings/]) {
      open(name);
      const header = within(bar());
      expect(header.getByRole('button', { name: /^Save draft/ })).toBeTruthy();
      expect(header.getByRole('button', { name: /^Publish/ })).toBeTruthy();
      expect(header.getByRole('link', { name: /^Navigation editor/ }).getAttribute('href')).toBe('/admin');
      expect(header.getByLabelText('CMS floor')).toBeTruthy();
      expect(header.getByRole('status').textContent).toContain('Draft loaded');
      expect(header.getByRole('heading', { level: 1 }).textContent).toBe('Content studio / استوديو المحتوى');
    }
    expect(screen.getAllByRole('button', { name: /^Save draft/ })).toHaveLength(1);
  });

  it('shows an unsaved-changes marker after an edit and clears it after a successful save', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ revision: 'c'.repeat(64) }) }));
    mount();
    expect(screen.queryByTestId('cms-dirty')).toBeNull();
    fireEvent.change(descriptionFields()[0], { target: { value: 'Changed' } });
    expect(screen.getByTestId('cms-dirty').textContent).toContain('Unsaved changes');
    fireEvent.change(descriptionFields()[0], { target: { value: contents[0].description.en } });
    expect(screen.queryByTestId('cms-dirty')).toBeNull();
    fireEvent.change(descriptionFields()[0], { target: { value: 'Changed again' } });
    fireEvent.click(within(bar()).getByRole('button', { name: /^Save draft/ }));
    await screen.findByText('Draft saved safely; public content is unchanged.');
    expect(screen.queryByTestId('cms-dirty')).toBeNull();
  });
});

describe('CMS Floor colours tab', () => {
  it('lists the colour categories, keeps them out of the room form and sends tab edits with the content save', async () => {
    const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ revision: 'd'.repeat(64) }) });
    vi.stubGlobal('fetch', fetcher);
    mount({ colorGroups: [{ id: 'g1', name: 'Labs', color: '#336699' }] });
    const roomsPanel = screen.getByRole('article');
    expect(within(roomsPanel).queryByLabelText('Category name: Labs')).toBeNull();
    expect(within(roomsPanel).getByRole('button', { name: /^Manage colour categories/ })).toBeTruthy();
    fireEvent.click(within(roomsPanel).getByRole('button', { name: /^Manage colour categories/ }));
    expect(tab(/^Floor colours/).getAttribute('aria-selected')).toBe('true');
    const panel = screen.getByRole('tabpanel');
    expect(within(panel).getByLabelText('Category name: Labs')).toBeTruthy();
    expect(within(panel).getByLabelText('Category hex: Labs')).toBeTruthy();
    expect(within(panel).getByRole('button', { name: 'Delete category: Labs' })).toBeTruthy();
    fireEvent.change(within(panel).getByLabelText('Category name: Labs'), { target: { value: 'Laboratories' } });
    fireEvent.change(within(panel).getByLabelText('Category hex: Laboratories'), { target: { value: '#112233' } });
    fireEvent.change(within(panel).getByLabelText(/^New category name/), { target: { value: 'Quiet' } });
    fireEvent.click(within(panel).getByRole('button', { name: /^Create category/ }));
    expect(screen.getByTestId('cms-dirty')).toBeTruthy();
    fireEvent.click(within(bar()).getByRole('button', { name: /^Save draft/ }));
    await screen.findByText('Draft saved safely; public content is unchanged.');
    const payload = JSON.parse(fetcher.mock.calls[0][1].body);
    expect(payload.colorGroups.map((group: { name: string; color: string }) => [group.name, group.color])).toEqual([['Laboratories', '#112233'], ['Quiet', '#2d7f74']]);
    expect(payload.action).toBe('save');
  });
});

describe('CMS Rooms tab layout', () => {
  it('orders Text, Colour and Media in the editor and keeps each upload next to its URL field', () => {
    mount();
    const editor = screen.getByRole('article');
    const sections = [...editor.querySelectorAll(':scope > fieldset.cms-section')];
    expect(sections.map(item => item.querySelector(':scope > legend')!.textContent)).toEqual(['Text / النص', 'Colour / اللون', 'Media / الوسائط']);
    const text = within(sections[0] as HTMLElement); const colour = within(sections[1] as HTMLElement);
    expect(text.getByRole('group', { name: /Roof name on the map/ })).toBeTruthy();
    expect(text.getByRole('button', { name: /^Use source name/ })).toBeTruthy();
    expect(text.getByLabelText(/Mark as placeholder copy/)).toBeTruthy();
    expect(colour.getByLabelText(/^Assign color category/)).toBeTruthy();
    expect(colour.getByLabelText(/Map block color/)).toBeTruthy();
    const sticker = text.getByText(/Visible map sticker label/).closest('.cms-localized')!;
    expect(sticker.nextElementSibling!.textContent).toMatch(/^Use source name/);

    const image = within(screen.getByTestId('cms-media-image')); const video = within(screen.getByTestId('cms-media-video'));
    expect(image.getByLabelText(/Add pictures or videos/)).toBeTruthy();
    expect(image.getByLabelText(/^Image URL/)).toBeTruthy();
    expect(image.getByText(/Image alt text/)).toBeTruthy();
    for (const label of [/Upload sign-language video/, /^Video URL/, /Upload video poster/, /^Poster URL/, /^Caption tracks JSON/]) expect(video.getByLabelText(label)).toBeTruthy();
    expect(video.getByText(/^Transcript/)).toBeTruthy();
    const order = [/Upload sign-language video/, /^Video URL/, /Upload video poster/, /^Poster URL/].map(label => video.getByLabelText(label));
    order.slice(1).forEach((node, index) => expect(order[index].compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy());
    const media = sections[2];
    expect(media.lastElementChild!.textContent).toMatch(/Upload JPEG, PNG, WebP or AVIF/);
    expect(media.lastElementChild!.textContent).toContain('الرفع');
  });

  it('puts Arabic next to the English on the room list controls', () => {
    mount();
    expect(screen.getByText(/^Search rooms/).textContent).toBe('Search rooms / بحث عن الغرف');
    expect(screen.getByText(/^Filter by category/).textContent).toMatch(/^Filter by category \/ تصفية حسب الفئة/);
    expect(screen.getByRole('button', { name: `Edit ${rooms[0].code}` }).textContent).toBe('Edit / تعديل');
  });
});

describe('CMS Kiosk settings tab', () => {
  it('relabels the kiosk buttons, says the settings are for all floors and flags unsaved edits until saved', async () => {
    const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ revision: 'e'.repeat(64), published: settings.published }) });
    vi.stubGlobal('fetch', fetcher);
    mount({ initialTab: 'kiosk' });
    const panel = within(screen.getByTestId('kiosk-settings'));
    expect(panel.getByTestId('settings-save').textContent).toBe('Save kiosk settings حفظ إعدادات الكشك');
    expect(panel.getByTestId('settings-publish').textContent).toBe('Publish kiosk settings نشر إعدادات الكشك');
    expect(panel.queryByRole('button', { name: /^Save draft/ })).toBeNull();
    expect(panel.getByTestId('kiosk-settings-scope').textContent).toMatch(/apply to all floors and are published separately from room content/);
    expect(panel.getByRole('group', { name: /Stepping categories/ })).toBeTruthy();
    expect(panel.queryByText(/Categories on this floor/)).toBeNull();
    expect(screen.queryByTestId('cms-kiosk-dot')).toBeNull();
    fireEvent.click(panel.getByTestId('setting-braille'));
    expect(screen.getByTestId('cms-kiosk-dot')).toBeTruthy();
    expect(panel.getByTestId('kiosk-unsaved')).toBeTruthy();
    fireEvent.click(panel.getByTestId('settings-save'));
    await waitFor(() => expect(panel.getByTestId('settings-status').textContent).toContain('Draft saved'));
    expect(JSON.parse(fetcher.mock.calls[0][1].body).settings.brailleEnabled).toBe(true);
    await waitFor(() => expect(screen.queryByTestId('cms-kiosk-dot')).toBeNull());
    expect(panel.queryByTestId('kiosk-unsaved')).toBeNull();
  });
});
