// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Floor, Room, RoomContent } from '@wayfinding/map-engine';
import CmsEditor from '../../apps/web/components/admin/CmsEditor';
import floor from '../../data/buildings/B03/GF.json';

vi.mock('next/dynamic', async () => {
  const { default: Preview } = await import('../../apps/web/components/RoomBlockPreview');
  return { default: () => Preview };
});
beforeEach(() => { vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null); });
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

function mount() {
  render(<CmsEditor floorId="GF" rooms={rooms} floor={floor.floor as Floor} contents={contents} published={contents} revision={'a'.repeat(64)} />);
}

function openTab(name: RegExp) { fireEvent.click(screen.getByRole('tab', { name })); }
const ROOMS = /^Rooms/; const COLOURS = /^Map colours/;
const bulkButton = () => screen.getByTestId('rooms-bulk');
const bulk = () => { if (bulkButton().getAttribute('aria-pressed') !== 'true') fireEvent.click(bulkButton()); };
const singleRoom = () => { if (bulkButton().getAttribute('aria-pressed') === 'true') fireEvent.click(bulkButton()); };
const choose = (index: number) => { singleRoom(); fireEvent.click(screen.getByTestId(`room-${rooms[index].code}`)); };
const selectBoth = () => { bulk(); rooms.forEach(room => fireEvent.click(screen.getByRole('checkbox', { name: `${room.code} ${room.name.en}` }))); };
const on = (section: string) => { const box = screen.getByTestId(`bulk-switch-${section}`) as HTMLInputElement; if (!box.checked) fireEvent.click(box); };
const openRow = (testid: string) => { const line = screen.getByTestId(testid); if (line.getAttribute('aria-expanded') !== 'true') fireEvent.click(line); };
const closeRow = (testid: string) => { const line = screen.getByTestId(testid); if (line.getAttribute('aria-expanded') === 'true') fireEvent.click(line); };
const addColour = (name: string, color?: string) => {
  fireEvent.click(screen.getByTestId('colour-add'));
  fireEvent.change(screen.getByTestId('colour-name'), { target: { value: name } });
  if (color) fireEvent.change(screen.getByTestId('colour-pick'), { target: { value: color } });
  fireEvent.click(screen.getByTestId('colour-create'));
};
const listed = (name: string) => within(screen.getByTestId('colour-list')).getByRole('button', { name: new RegExp(`^${name}`) });
const deleteColour = () => { openRow('colour-delete-row'); fireEvent.click(screen.getByTestId('colour-delete')); };
const about = (language: 'en' | 'ar' = 'en') => screen.getByTestId(`room-about-${language}`) as HTMLTextAreaElement;
const sticker = (language: 'en' | 'ar') => screen.getByTestId(`room-sticker-${language}`) as HTMLInputElement;
const group = () => screen.getByLabelText('Colour group') as HTMLSelectElement;
const blockPreview = () => screen.getByRole('region', { name: /Room block preview|\u0645\u0639\u0627\u064a\u0646\u0629 \u0645\u062c\u0633\u0645/ });
const card = () => screen.getByTestId('visitor-preview');
const save = () => fireEvent.click(screen.getByTestId('cms-save'));
const apply = () => fireEvent.click(screen.getByTestId('bulk-apply'));
const language = (which: 'en' | 'ar') => fireEvent.click(screen.getByTestId(`language-${which}`));

function expectRoom(index: number, description = contents[index].description.en) {
  expect([about('en').value, about('ar').value]).toEqual([description, contents[index].description.ar]);
  openRow('room-media-link');
  expect((screen.getByLabelText(/^Picture link \(the cover\)/) as HTMLInputElement).value).toBe(contents[index].image);
  openRow('room-row-sign');
  expect((screen.getByLabelText('Video link') as HTMLInputElement).value).toBe(contents[index].signLanguageVideo!.url);
  // The preview is the visitor's own card.
  expect(within(card()).getByRole('heading', { level: 2 }).textContent).toBe(rooms[index].name.en);
  expect(card().textContent).toContain(description);
  expect(card().querySelector('img')!.getAttribute('src')).toBe(contents[index].image);
}

describe('CMS room editing', () => {
  it.each(['en', 'ar'] as const)('saves a %s-only sticker and previews the other source name', async written => {
    const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ revision: 'b'.repeat(64) }) });
    vi.stubGlobal('fetch', fetcher);
    mount(); choose(0); openRow('room-row-map');
    const label = written === 'en' ? 'Welcome sticker' : '\u0645\u0631\u062d\u0628\u0627';
    fireEvent.change(sticker(written), { target: { value: label } });
    language(written);
    expect(blockPreview().textContent).toContain(label);
    const alternate = written === 'en' ? 'ar' : 'en';
    fireEvent.change(sticker(alternate), { target: { value: '   ' } });
    language(alternate);
    expect(blockPreview().textContent).toContain(rooms[0].name[alternate]);
    fireEvent.change(sticker(alternate), { target: { value: '' } });
    expect(blockPreview().textContent).toContain(rooms[0].name[alternate]);
    language('en'); save();
    await screen.findByText('Draft saved safely; public content is unchanged.');
    expect(JSON.parse(fetcher.mock.calls[0][1].body).contents[0].presentation.stickerLabel).toEqual({ en: '', ar: '', [written]: label });
  });

  it.each(['first', 'second', ''])('applies %s from an explicit mixed selection and preserves individual content', async target => {
    const user = userEvent.setup();
    const assigned = contents.map((item, index) => ({ ...item, presentation: { colorGroupId: index ? 'second' : 'first' } }));
    render(<CmsEditor floorId="GF" rooms={rooms} floor={floor.floor as Floor} contents={assigned} published={assigned} revision={'a'.repeat(64)} colorGroups={[{ id: 'first', name: 'First group', color: '#123456' }, { id: 'second', name: 'Second group', color: '#abcdef' }]} />);
    selectBoth(); on('colour');
    expect(group().selectedOptions[0].textContent).toBe('Different in each room');
    expect(group().selectedOptions[0].disabled).toBe(true);
    for (const [index] of rooms.entries()) {
      choose(index); openRow('room-row-map');
      expect(group().value).toBe(index ? 'second' : 'first');
    }
    bulk(); on('colour');
    expect(group().selectedOptions[0].textContent).toBe('Different in each room');
    await user.selectOptions(group(), target);
    apply(); on('colour');
    expect(screen.queryByRole('option', { name: 'Different in each room' })).toBeNull();
    for (const [index] of rooms.entries()) {
      choose(index); openRow('room-row-map');
      expect(group().value).toBe(target);
      expectRoom(index);
    }
  });

  it('aligns fields, preview and edits with the chosen room while keeping the rooms ticked for several', () => {
    mount(); selectBoth(); choose(1);
    expectRoom(1);
    fireEvent.change(about(), { target: { value: 'Updated second room' } });
    expectRoom(1, 'Updated second room');
    choose(0); expectRoom(0);
    choose(1); expectRoom(1, 'Updated second room');
    bulk();
    for (const room of rooms) expect((screen.getByRole('checkbox', { name: `${room.code} ${room.name.en}` }) as HTMLInputElement).checked).toBe(true);
  });

  it('applies explicit bulk edits to both selected rooms', () => {
    mount(); selectBoth(); on('about');
    fireEvent.change(about(), { target: { value: 'Shared description' } });
    apply();
    choose(1); expectRoom(1, 'Shared description');
    choose(0); expectRoom(0, 'Shared description');
  });

  it('describes supported uploads and existing file references without obsolete storage claims', () => {
    mount(); choose(0); openRow('room-media-link');
    expect(screen.getByText(/JPEG, PNG, WebP or AVIF.*MP4 or WebM.*20 MB.*AVIF.*720p/)).toBeTruthy();
    expect(screen.getByText(/paste an existing file reference or an HTTP\(S\) link/)).toBeTruthy();
    expect(screen.queryByText(/does not claim file upload support/)).toBeNull();
    expect(screen.queryByPlaceholderText(/no upload storage is configured/)).toBeNull();
    openRow('room-row-sign');
    expect((screen.getByLabelText('Video link') as HTMLInputElement).placeholder).toBe('/api/media/video.mp4 or https://example.com/video.webm');
  });

  it('names the rooms of a bulk edit instead of previewing one of them', () => {
    mount(); selectBoth(); on('about');
    expect(about().value).toBe(''); // the two differ, so no room's text is offered as the template
    expect(screen.queryByTestId('visitor-preview')).toBeNull();
    for (const room of rooms) expect(screen.getByTestId('bulk-rooms').textContent).toContain(room.name.en);
    fireEvent.change(about(), { target: { value: 'Both drafts updated' } });
    apply(); choose(1);
    expect(card().textContent).toContain('Both drafts updated');
  });

  it('creates, renames, recolors and assigns a category to multiple rooms without publishing', () => {
    mount(); selectBoth();
    openTab(COLOURS);
    addColour('Visitor spaces', '#123456');
    openTab(ROOMS); on('colour');
    const option = screen.getByRole('option', { name: 'Visitor spaces' }) as HTMLOptionElement;
    fireEvent.change(group(), { target: { value: option.value } });
    apply();
    choose(0); openRow('room-row-map');
    expect(blockPreview().getAttribute('data-color')).toBe('#123456');
    openTab(COLOURS);
    expect(listed('Visitor spaces').textContent).toContain('2 rooms');
    fireEvent.change(screen.getByTestId('colour-name'), { target: { value: 'Welcome spaces' } });
    fireEvent.change(screen.getByTestId('colour-hex'), { target: { value: '#aa3377' } });
    openTab(ROOMS);
    expect(screen.getByRole('option', { name: 'Welcome spaces' })).toBeTruthy();
    for (const [index] of rooms.entries()) {
      choose(index);
      expect(blockPreview().getAttribute('data-color')).toBe('#aa3377');
    }
    openTab(COLOURS);
    deleteColour();
    expect(screen.getByRole('alert').textContent).toContain('off all its rooms');
    openTab(ROOMS);
    bulk(); on('colour');
    fireEvent.change(group(), { target: { value: '' } });
    apply();
    openTab(COLOURS);
    deleteColour();
    openTab(ROOMS); on('colour');
    expect(screen.queryByRole('option', { name: 'Welcome spaces' })).toBeNull();
  });

  it('shows live room color and switches the full card to Arabic with inert actions', () => {
    mount(); choose(0); openRow('room-row-map');
    fireEvent.change(screen.getByLabelText('Room colour'), { target: { value: '#ff3366' } });
    expect(blockPreview().getAttribute('data-color')).toBe('#ff3366');
    fireEvent.change(sticker('en'), { target: { value: 'Unsaved welcome sticker' } });
    expect(within(blockPreview()).getByText(/Unsaved welcome sticker/)).toBeTruthy();
    closeRow('room-row-map');
    expect(within(card()).getByRole('heading', { level: 2 }).textContent).toBe(rooms[0].name.en);
    language('ar');
    expect(card().querySelector('[dir=rtl]')).toBeTruthy();
    expect(card().textContent).toContain(contents[0].description.ar);
    expect(within(card()).getByRole('heading', { level: 2, hidden: true }).textContent).toBe(rooms[0].name.ar);
    expect(card().hasAttribute('inert') || !!card().querySelector('[inert]')).toBe(true);
  });

  it('sends groups and assignments with content in one save and retains errors from stale writes', async () => {
    const fetcher = vi.fn().mockResolvedValue({ ok: false, status: 409, json: async () => ({ error: 'Content changed since it was loaded. Reload before saving.' }) });
    vi.stubGlobal('fetch', fetcher);
    mount();
    openTab(COLOURS);
    addColour('Draft group');
    openTab(ROOMS); choose(0); openRow('room-row-map');
    const option = screen.getByRole('option', { name: 'Draft group' }) as HTMLOptionElement;
    fireEvent.change(group(), { target: { value: option.value } });
    save();
    expect((await screen.findByRole('alert')).textContent).toContain('Reload before saving');
    expect(screen.getByTestId('cms-status').textContent).toBe('Save failed. Nothing was changed: the room texts, pictures and colour groups are not saved.');
    const payload = JSON.parse(fetcher.mock.calls[0][1].body);
    expect(payload.colorGroups).toEqual([{ id: option.value, name: 'Draft group', color: '#2d7f74' }]);
    expect(payload.contents[0].presentation.colorGroupId).toBe(option.value);
    expect(payload.action).toBe('save');
    expect(payload.floorId).toBe('GF');
    expect(blockPreview().getAttribute('data-color')).toBe('#2d7f74');
  });

  it('shows Publish and Save for later only once something changed, and names it', async () => {
    const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ revision: 'b'.repeat(64) }) });
    vi.stubGlobal('fetch', fetcher);
    mount();
    expect(screen.queryByRole('article')).toBeNull(); // step 2 is only a heading until a room is chosen
    choose(0);
    expect(screen.queryByTestId('cms-publish')).toBeNull(); expect(screen.queryByTestId('cms-save')).toBeNull();
    fireEvent.change(about(), { target: { value: 'New text' } });
    expect(screen.getByTestId('cms-changes').textContent).toBe(`You changed: ${rooms[0].name.en}: the text.`);
    save();
    await screen.findByText('Draft saved safely; public content is unchanged.');
    expect(screen.queryByTestId('cms-save')).toBeNull(); expect(screen.getByTestId('cms-publish')).toBeTruthy();
    fireEvent.click(screen.getByTestId('cms-publish'));
    await screen.findByText('Published content is live for the public app.');
    expect(screen.queryByTestId('cms-publish')).toBeNull(); expect(screen.queryByTestId('cms-changes')).toBeNull();
    expect(fetcher.mock.calls.map(call => JSON.parse(call[1].body).action)).toEqual(['save', 'publish']);
  });
});

describe('CMS roof name controls', () => {
  it('edits roofText through labelled controls, warns on low contrast, allows saving, and resets to absent', async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ revision: 'r2' }), { status: 200 }));
    vi.stubGlobal('fetch', fetcher);
    mount(); choose(0); openRow('room-row-map');
    const group = screen.getByRole('group', { name: 'Name on the map' });
    fireEvent.change(within(group).getByLabelText(/^Text colour/), { target: { value: '#cccccc' } });
    expect(group.querySelector('#cms-roof-contrast')!.textContent).toMatch(/Below 4\.5:1/);
    fireEvent.change(within(group).getByLabelText(/What to show/), { target: { value: 'both' } });
    fireEvent.change(within(group).getByLabelText(/Text size/), { target: { value: 'larger' } });
    fireEvent.click(within(group).getByLabelText(/^Show the name on the map/));
    save();
    await screen.findByText('Draft saved safely; public content is unchanged.');
    expect(screen.queryByRole('alert')).toBeNull();
    const saved = JSON.parse((fetcher.mock.calls[0] as unknown as [string, { body: string }])[1].body).contents[0].presentation.roofText;
    expect(saved).toEqual({ color: '#cccccc', content: 'both', size: 'larger', hidden: true });
    fireEvent.click(within(group).getByRole('button', { name: /^Back to the original look/ }));
    save();
    await vi.waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
    expect(JSON.parse((fetcher.mock.calls[1] as unknown as [string, { body: string }])[1].body).contents[0].presentation?.roofText).toBeUndefined();
  });
});

describe('CMS media compression before upload', () => {
  it('compresses the chosen image, uploads the compressed file, shows per-field progress and the size line', async () => {
    const compressed = new File([new Uint8Array(96 * 1024)], 'photo.avif', { type: 'image/avif' });
    vi.doMock('../../apps/web/lib/media-compress', () => ({
      compressForUpload: async (_file: File, kind: string, onProgress: (percent: number) => void) => {
        expect(kind).toBe('image'); onProgress(42);
        return { file: compressed, compressed: true, originalBytes: 3.4 * 1024 * 1024, outputBytes: compressed.size, format: 'AVIF', width: 1600, height: 900, notes: [], durationMs: 5 };
      },
    }));
    const uploaded: File[] = [];
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => { uploaded.push((init.body as FormData).get('file') as File); return Response.json({ url: `/api/media/${'a'.repeat(64)}.avif`, type: 'image/avif' }); }));
    mount(); choose(0);
    const original = new File([new Uint8Array(1024)], 'photo.jpg', { type: 'image/jpeg' });
    const input = screen.getByLabelText(/Add pictures or videos/) as HTMLInputElement;
    expect(input.accept).toContain('image/avif');
    fireEvent.change(input, { target: { files: [original] } });
    await waitFor(() => expect(screen.getByText(/Uploaded: 3\.4 MB → 96 KB \(AVIF, 1600×900\)/)).toBeTruthy());
    expect(uploaded).toHaveLength(1);
    expect(uploaded[0].name).toBe('photo.avif'); expect(uploaded[0].type).toBe('image/avif');
    // The upload is added after the picture the room has, which stays the cover.
    expect(screen.getAllByTestId('media-item').map(item => item.querySelector('img')!.getAttribute('src'))).toEqual(['/media/room-1.webp', `/api/media/${'a'.repeat(64)}.avif`]);
    openRow('room-media-link'); expect((screen.getByLabelText(/^Picture link \(the cover\)/) as HTMLInputElement).value).toBe('/media/room-1.webp');
    vi.doUnmock('../../apps/web/lib/media-compress');
  });
});
