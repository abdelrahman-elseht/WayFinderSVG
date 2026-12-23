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
afterEach(() => { cleanup(); window.localStorage.clear(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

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
const choose = () => fireEvent.click(screen.getByTestId(`room-${rooms[0].code}`));
const about = () => screen.getByTestId('room-about-en') as HTMLTextAreaElement;
const openRow = (testid: string) => { const line = screen.getByTestId(testid); if (line.getAttribute('aria-expanded') !== 'true') fireEvent.click(line); };
const head = () => document.querySelector('.cms-head') as HTMLElement;

describe('CMS tabs', () => {
  it('renders a tablist with the Home page first, one tab selected, each controlling a tabpanel', () => {
    mount();
    const list = screen.getByRole('tablist');
    const tabs = within(list).getAllByRole('tab');
    expect(tabs.map(item => item.textContent)).toEqual(['Home', 'Rooms', 'Map colours', 'Kiosk']);
    expect(tabs.map(item => item.getAttribute('aria-selected'))).toEqual(['false', 'true', 'false', 'false']);
    expect(tabs.map(item => item.tabIndex)).toEqual([-1, 0, -1, -1]);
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
    fireEvent.keyDown(tab(/^Rooms/), { key: 'ArrowDown' });
    expect(tab(/^Map colours/).getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(tab(/^Map colours/));
    expect(new URLSearchParams(window.location.search).get('tab')).toBe('colours');
    expect(new URLSearchParams(window.location.search).get('floorId')).toBe('GF');
    fireEvent.keyDown(tab(/^Map colours/), { key: 'End' });
    expect(tab(/^Kiosk/).getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(tab(/^Kiosk/), { key: 'ArrowRight' });
    expect(tab(/^Home/).getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(tab(/^Home/), { key: 'ArrowDown' });
    expect(tab(/^Rooms/).getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(tab(/^Rooms/), { key: 'ArrowUp' });
    fireEvent.keyDown(tab(/^Home/), { key: 'ArrowLeft' });
    expect(tab(/^Kiosk/).getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(tab(/^Kiosk/), { key: 'Home' });
    expect(tab(/^Home/).getAttribute('aria-selected')).toBe('true');
    expect(new URLSearchParams(window.location.search).get('tab')).toBe('home');
  });

  it('opens the Kiosk tab when the page passes the ?tab=kiosk value', () => {
    mount({ initialTab: 'kiosk' });
    expect(tab(/^Kiosk/).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByTestId('kiosk-settings').closest('[role=tabpanel]')!.hasAttribute('hidden')).toBe(false);
    expect(document.querySelector('[data-page=rooms]')!.closest('[role=tabpanel]')!.hasAttribute('hidden')).toBe(true);
    expect(screen.getByRole('button', { name: /^Save kiosk settings/ })).toBeTruthy();
  });

  it('keeps an unsaved description edit, the other panels and the upload status when switching tabs', async () => {
    const compressed = new File([new Uint8Array(2048)], 'photo.avif', { type: 'image/avif' });
    vi.doMock('../../apps/web/lib/media-compress', () => ({ compressForUpload: async () => ({ file: compressed, compressed: true, originalBytes: 4096, outputBytes: 2048, format: 'AVIF', width: 800, height: 600, notes: [], durationMs: 1 }) }));
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ url: `/api/media/${'b'.repeat(64)}.avif`, type: 'image/avif' })));
    mount(); choose();
    fireEvent.change(about(), { target: { value: 'Edited but not saved' } });
    fireEvent.change(screen.getByLabelText(/Add pictures or videos/), { target: { files: [new File([new Uint8Array(10)], 'p.jpg', { type: 'image/jpeg' })] } });
    await waitFor(() => expect(screen.getByText(/Uploaded: /)).toBeTruthy());
    const uploadLine = screen.getByText(/Uploaded: /).textContent;
    open(/^Kiosk/);
    fireEvent.click(screen.getByTestId('setting-braille'));
    expect((screen.getByTestId('setting-braille') as HTMLInputElement).checked).toBe(true);
    open(/^Map colours/); open(/^Rooms/);
    expect(about().value).toBe('Edited but not saved');
    expect(screen.getByText(/Uploaded: /).textContent).toBe(uploadLine);
    // The upload is added after the picture the room has, which stays the cover.
    expect(screen.getAllByTestId('media-item').map(item => item.querySelector('img')!.getAttribute('src'))).toEqual(['/media/room-1.webp', `/api/media/${'b'.repeat(64)}.avif`]);
    openRow('room-media-link'); expect((screen.getByLabelText(/^Picture link \(the cover\)/) as HTMLInputElement).value).toBe('/media/room-1.webp');
    open(/^Kiosk/);
    expect((screen.getByTestId('setting-braille') as HTMLInputElement).checked).toBe(true);
    vi.doUnmock('../../apps/web/lib/media-compress');
  });
});

describe('CMS header and menu', () => {
  it('holds the Save draft and Publish buttons, the floor select and status on the pages without steps, and the path editor link in the menu on every page', () => {
    mount();
    for (const name of [/^Rooms/, /^Map colours/, /^Kiosk/]) {
      open(name);
      expect(screen.getByRole('link', { name: 'Map paths editor' }).getAttribute('href')).toBe('/admin');
      expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Content studio');
      expect(within(head()).getByTestId('language-switch')).toBeTruthy();
      if (name.source.startsWith('^Rooms')) { expect(within(head()).queryByRole('button', { name: /^Publish/ })).toBeNull(); continue; }
      const header = within(head());
      expect(header.getByRole('button', { name: /^Save draft/ })).toBeTruthy();
      expect(header.getByRole('button', { name: /^Publish/ })).toBeTruthy();
      expect(header.getByLabelText('CMS floor')).toBeTruthy();
      expect(header.getByRole('status').textContent).toContain('Draft loaded');
    }
  });

  it('switches the interface language, keeps it for the next visit and leaves both content fields side by side', () => {
    const first = mount(); choose();
    fireEvent.click(screen.getByTestId('language-ar'));
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('استوديو المحتوى');
    expect((document.querySelector('.cms-shell') as HTMLElement).dir).toBe('rtl');
    expect(screen.getByRole('tab', { selected: true }).textContent).toBe('الغرف');
    expect([about().value, (screen.getByTestId('room-about-ar') as HTMLTextAreaElement).value]).toEqual(['Room 1 description', 'Room 1 Arabic description']);
    first.unmount(); mount();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('استوديو المحتوى');
  });

  it('opens and closes the menu from its button, and closes it when a page is chosen or on Escape', () => {
    mount();
    const button = screen.getByRole('button', { name: 'Menu' }); const side = document.querySelector('.cms-side') as HTMLElement;
    fireEvent.click(button); expect(button.getAttribute('aria-expanded')).toBe('true'); expect(side.hasAttribute('data-open')).toBe(true);
    open(/^Kiosk/); expect(side.hasAttribute('data-open')).toBe(false);
    fireEvent.click(button); fireEvent.keyDown(side, { key: 'Escape' }); expect(side.hasAttribute('data-open')).toBe(false); expect(document.activeElement).toBe(button);
  });

  it('shows an unsaved-changes marker after an edit and clears it after a successful save', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ revision: 'c'.repeat(64) }) }));
    mount(); choose();
    expect(screen.queryByTestId('cms-dirty')).toBeNull();
    fireEvent.change(about(), { target: { value: 'Changed' } });
    expect(screen.getByTestId('cms-dirty')).toBeTruthy();
    fireEvent.change(about(), { target: { value: contents[0].description.en } });
    expect(screen.queryByTestId('cms-dirty')).toBeNull();
    fireEvent.change(about(), { target: { value: 'Changed again' } });
    fireEvent.click(screen.getByTestId('cms-save'));
    await screen.findByText('Draft saved safely; public content is unchanged.');
    expect(screen.queryByTestId('cms-dirty')).toBeNull();
  });
});

describe('CMS Map colours page', () => {
  it('lists the colour categories, keeps them out of the room form and sends its edits with the content save', async () => {
    const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ revision: 'd'.repeat(64) }) });
    vi.stubGlobal('fetch', fetcher);
    mount({ colorGroups: [{ id: 'g1', name: 'Labs', color: '#336699' }] }); choose(); openRow('room-row-map');
    const roomsPanel = screen.getByRole('article');
    expect(within(roomsPanel).queryByLabelText('Category name: Labs')).toBeNull();
    fireEvent.click(within(roomsPanel).getByRole('button', { name: 'Manage colour groups' }));
    expect(tab(/^Map colours/).getAttribute('aria-selected')).toBe('true');
    const panel = screen.getByRole('tabpanel');
    expect(within(panel).getByLabelText('Category name: Labs')).toBeTruthy();
    expect(within(panel).getByLabelText('Category hex: Labs')).toBeTruthy();
    expect(within(panel).getByRole('button', { name: 'Delete category: Labs' })).toBeTruthy();
    fireEvent.change(within(panel).getByLabelText('Category name: Labs'), { target: { value: 'Laboratories' } });
    fireEvent.change(within(panel).getByLabelText('Category hex: Laboratories'), { target: { value: '#112233' } });
    fireEvent.change(within(panel).getByLabelText(/^New category name/), { target: { value: 'Quiet' } });
    fireEvent.click(within(panel).getByRole('button', { name: /^Create category/ }));
    expect(screen.getByTestId('cms-dirty')).toBeTruthy();
    fireEvent.click(within(head()).getByRole('button', { name: /^Save draft/ }));
    await screen.findByText('Draft saved safely; public content is unchanged.');
    const payload = JSON.parse(fetcher.mock.calls[0][1].body);
    expect(payload.colorGroups.map((group: { name: string; color: string }) => [group.name, group.color])).toEqual([['Laboratories', '#112233'], ['Quiet', '#2d7f74']]);
    expect(payload.action).toBe('save');
  });
});

describe('CMS Rooms page layout', () => {
  it('is three numbered steps, with later steps as headings only until a room is chosen', () => {
    mount();
    const steps = () => [...document.querySelectorAll('[data-page=rooms] .st-step')];
    expect(steps().map(step => step.querySelector('h3')!.textContent)).toEqual(['1Choose a room', '2Change what you need', '3Check and publish']);
    expect(steps().map(step => step.hasAttribute('data-reached'))).toEqual([true, false, false]);
    expect(screen.queryByRole('article')).toBeNull();
    choose();
    expect(steps().map(step => step.hasAttribute('data-reached'))).toEqual([true, true, true]);
  });

  it('keeps one secondary setting open at a time, each naming its value', () => {
    mount(); choose();
    const rows = () => [...screen.getByRole('article').querySelectorAll<HTMLButtonElement>('.st-row>.st-line')];
    expect(rows().map(line => line.textContent)).toEqual(['Web link and file rules', 'Status of the textConfirmed', 'Sign language videoHas a video', 'Name and colour on the mapAutomatic']);
    expect(rows().map(line => line.getAttribute('aria-expanded'))).toEqual(['false', 'false', 'false', 'false']);
    openRow('room-row-sign'); openRow('room-row-status');
    expect(rows().map(line => line.getAttribute('aria-expanded'))).toEqual(['false', 'true', 'false', 'false']);
    const video = within(screen.getByTestId('cms-media-video'));
    for (const label of ['Video link', 'Picture link', /^What is said in the video \(English\)/]) expect(video.getByLabelText(label)).toBeTruthy();
    fireEvent.click(video.getByRole('button', { name: 'Captions', hidden: true }));
    expect(video.getByLabelText('Caption tracks (JSON)')).toBeTruthy();
    openRow('room-row-map');
    const map = within(screen.getByRole('article'));
    expect(map.getByRole('group', { name: 'Name on the map' })).toBeTruthy();
    expect(map.getByRole('button', { name: 'Use the original name' })).toBeTruthy();
    expect(map.getByLabelText('Colour group')).toBeTruthy(); expect(map.getByLabelText('Room colour')).toBeTruthy();
  });

  it('groups the rooms into those that need text and those ready, with a picture on every row', () => {
    mount({ contents: [{ ...contents[0], placeholder: true }, contents[1]] });
    const list = screen.getByTestId('room-list');
    expect([...list.querySelectorAll('h4')].map(node => node.textContent)).toEqual(['Needs text', 'Ready']);
    expect(list.querySelectorAll('li')).toHaveLength(2);
    expect(list.querySelectorAll('li img, li svg')).toHaveLength(2);
    expect(screen.getByRole('button', { name: `Edit ${rooms[0].code} ${rooms[0].name.en}` })).toBeTruthy();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Find a room' }), { target: { value: rooms[1].code } });
    expect(list.querySelectorAll('li')).toHaveLength(1);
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
