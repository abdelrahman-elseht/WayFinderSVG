// @vitest-environment jsdom
// Ownership: unsaved work in the Content studio survives a floor change and leaving the page (components/admin/leave-guard.tsx).
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Floor, Room, RoomContent } from '@wayfinding/map-engine';
import CmsEditor from '../../apps/web/components/admin/CmsEditor';
import { navigate } from '../../apps/web/components/admin/navigate';
import { CURATION_ROOMS } from '../../apps/web/lib/low-reach-room-ids';
import { emptyVenue, stableText, type VenueData } from '../../apps/web/lib/venue';
import type { VenueAdminState } from '../../apps/web/lib/venue-admin';
import { DEFAULT_KIOSK_SETTINGS, type SettingsStoreState } from '../../apps/web/lib/kiosk-settings-store';
import floor from '../../data/buildings/B03/GF.json';

vi.mock('next/dynamic', () => ({ default: () => () => null }));
vi.mock('../../apps/web/components/admin/navigate', () => ({ navigate: vi.fn() }));

const rooms = floor.rooms.slice(0, 1) as Room[];
const contents: RoomContent[] = [{ id: rooms[0].contentRef, description: { en: 'a', ar: 'b' }, placeholder: false, image: null, imageAlt: { en: '', ar: '' } }];
const now = Date.parse('2026-12-22T10:00:00Z');
const state = (draft: VenueData = emptyVenue(), published: VenueData = emptyVenue()): VenueAdminState => ({ draft, published, closures: [], revision: 'a'.repeat(64), closuresRevision: 'c'.repeat(64), unpublished: stableText(draft) !== stableText(published), passwordIsShort: false, now, listeningSince: now - 3_600_000, screens: [] });
const mount = (props: Partial<React.ComponentProps<typeof CmsEditor>> = {}) => render(<CmsEditor floorId="GF" rooms={rooms} floor={floor.floor as Floor} contents={contents} published={contents} revision={'a'.repeat(64)} {...props} />);
const choose = () => fireEvent.click(screen.getByTestId(`room-${rooms[0].code}`));
const description = () => screen.getByTestId('room-about-en') as HTMLTextAreaElement;
const edit = () => { if (!screen.queryByTestId('room-about-en')) choose(); fireEvent.change(description(), { target: { value: 'Changed' } }); };
const openTab = (name: RegExp) => fireEvent.click(screen.getByRole('tab', { name }));
/** The floor is chosen in step 1 on the pages drawn as steps, and in the header on the others. */
const FLOOR_NAMES: Record<string, string> = { GF: 'Ground', '01': 'First', '02': 'Second' };
const floorSelect = () => screen.getByLabelText('CMS floor') as HTMLSelectElement;
const goTo = (id: string) => screen.queryByLabelText('CMS floor') ? fireEvent.change(floorSelect(), { target: { value: id } }) : fireEvent.click(screen.getByTestId(`rooms-floor-${id}`));
const shownFloor = () => screen.getByRole('button', { name: FLOOR_NAMES.GF }).getAttribute('aria-pressed');
const ask = () => screen.queryByRole('alertdialog');
const press = async (name: RegExp) => { await act(async () => { fireEvent.click(within(ask()!).getByRole('button', { name })); }); };
const unloadStopped = () => { const event = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(event); return event.defaultPrevented; };
const okFetch = () => { const fetcher = vi.fn(async (_url: string, _init?: RequestInit) => Response.json({ revision: 'b'.repeat(64) })); vi.stubGlobal('fetch', fetcher); return fetcher; };

beforeEach(() => { window.history.replaceState(null, '', '/cms?floorId=GF'); vi.mocked(navigate).mockClear(); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('floor change with unsaved room edits', () => {
  it('changes at once when nothing is unsaved', () => {
    mount(); expect(unloadStopped()).toBe(false); goTo('01');
    expect(ask()).toBeNull(); expect(navigate).toHaveBeenCalledWith('/cms?floorId=01&tab=rooms');
  });
  it('asks first; Stay keeps the edit and the floor, and Escape does the same', async () => {
    mount(); edit(); goTo('01');
    expect(ask()).toBeTruthy(); expect(navigate).not.toHaveBeenCalled(); expect(shownFloor()).toBe('true');
    expect(document.activeElement).toBe(within(ask()!).getByRole('button', { name: /^Stay/ }));
    await press(/^Stay/); expect(ask()).toBeNull(); expect(description().value).toBe('Changed'); expect(navigate).not.toHaveBeenCalled();
    goTo('02'); fireEvent.keyDown(ask()!, { key: 'Escape' }); expect(ask()).toBeNull();
  });
  it('Discard leaves without saving and without a second prompt', async () => {
    const fetcher = okFetch(); mount(); edit(); expect(unloadStopped()).toBe(true); goTo('02'); await press(/^Discard/);
    expect(navigate).toHaveBeenCalledWith('/cms?floorId=02&tab=rooms'); expect(fetcher).not.toHaveBeenCalled(); expect(unloadStopped()).toBe(false);
  });
  it('Save draft saves, then leaves', async () => {
    const fetcher = okFetch(); mount(); edit(); goTo('01'); await press(/^Save draft/);
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/cms?floorId=01&tab=rooms'));
    expect(JSON.parse(String(fetcher.mock.calls[0][1]!.body))).toMatchObject({ action: 'save', floorId: 'GF' });
  });
  it('says what was saved and what was not when only part of the save works', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
      if (url === '/api/admin/content') return Response.json({ revision: 'b'.repeat(64) });
      return Response.json({ error: 'The venue changed.' }, { status: 409 });
    }));
    mount({ venue: { initial: state(), rooms: CURATION_ROOMS } });
    edit(); openTab(/^Settings/); fireEvent.click(screen.getByTestId('venue-row-idle')); fireEvent.change(screen.getByTestId('venue-idle-seconds'), { target: { value: '45' } });
    fireEvent.click(screen.getByRole('link', { name: /^Map paths editor/ })); await press(/^Save draft/);
    await waitFor(() => expect(ask()!.textContent).toContain('Not saved: shops, points and settings / المحلات والنقاط والإعدادات. Saved: room content / محتوى الغرف.'));
    expect(navigate).not.toHaveBeenCalled();
  });
  it('stays and says why when the save fails', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: 'Content changed since it was loaded.' }, { status: 409 })));
    mount(); edit(); goTo('01'); await press(/^Save draft/);
    await waitFor(() => expect(ask()!.textContent).toContain('Content changed since it was loaded.'));
    expect(navigate).not.toHaveBeenCalled(); expect(description().value).toBe('Changed');
  });
  it('asks before the path editor link too', async () => {
    mount(); edit(); fireEvent.click(screen.getByRole('link', { name: /^Map paths editor/ }));
    expect(ask()).toBeTruthy(); await press(/^Discard/); expect(navigate).toHaveBeenCalledWith('/admin');
  });
});

describe('a change for several rooms that is typed but not applied', () => {
  const two = floor.rooms.slice(0, 2) as Room[];
  const both: RoomContent[] = two.map(room => ({ id: room.contentRef, description: { en: 'a', ar: 'b' }, placeholder: false, image: null, imageAlt: { en: '', ar: '' } }));
  const typed = () => {
    mount({ rooms: two, contents: both, published: both });
    fireEvent.click(screen.getByTestId('rooms-bulk'));
    two.forEach(room => fireEvent.click(screen.getByRole('checkbox', { name: `${room.code} ${room.name.en}` })));
    fireEvent.click(screen.getByTestId('bulk-switch-about'));
    fireEvent.change(description(), { target: { value: 'Changed' } });
  };
  const singleRoom = () => fireEvent.click(screen.getByTestId('rooms-bulk'));
  const footer = (testid: string) => screen.getByTestId(testid);
  const blocked = /typed but not applied.*Change the rooms or cancel first.*مكتوب ولم يُطبَّق/;

  it('counts as unsaved: status, browser prompt and the floor change question', async () => {
    typed();
    expect(screen.getByTestId('cms-dirty')).toBeTruthy(); expect(unloadStopped()).toBe(true);
    goTo('01'); expect(ask()).toBeTruthy(); expect(navigate).not.toHaveBeenCalled();
    await press(/^Discard/); expect(navigate).toHaveBeenCalledWith('/cms?floorId=01&tab=rooms');
  });
  it('asks before the path editor link too', () => {
    typed(); fireEvent.click(screen.getByRole('link', { name: /^Map paths editor/ })); expect(ask()).toBeTruthy();
  });
  it('is not saved or published by the Map colours page buttons, which say why and show the fields', async () => {
    const fetcher = okFetch(); typed(); singleRoom();
    for (const testid of ['colours-save', 'colours-publish']) {
      openTab(/^Map colours/);
      await act(async () => { fireEvent.click(footer(testid)); });
      expect(screen.getByRole('alert').textContent).toMatch(blocked);
      expect(screen.getByRole('tab', { selected: true }).textContent).toBe('Rooms');
      expect(screen.getByTestId('rooms-bulk').getAttribute('aria-pressed')).toBe('true'); expect(description().value).toBe('Changed');
    }
    expect(fetcher).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('bulk-cancel'));
    expect(screen.queryByRole('alert')).toBeNull(); expect(screen.queryByTestId('cms-dirty')).toBeNull();
  });
  it('keeps the visitor on the page on Save draft in the leave dialog, and Stay then shows the fields', async () => {
    const fetcher = okFetch(); typed(); singleRoom(); goTo('01'); await press(/^Save draft/);
    expect(ask()!.textContent).toMatch(blocked); expect(fetcher).not.toHaveBeenCalled(); expect(navigate).not.toHaveBeenCalled();
    await press(/^Stay/); expect(ask()).toBeNull(); expect(description().value).toBe('Changed');
  });
});

describe('unsaved venue and kiosk edits', () => {
  it('asks on a floor change and saves the venue draft', async () => {
    const sent: { action: string }[] = [];
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => { const body = JSON.parse(String(init.body)); sent.push(body); return Response.json(state(body.draft)); }));
    mount({ initialTab: 'venue', venue: { initial: state(), rooms: CURATION_ROOMS } });
    fireEvent.click(screen.getByTestId('venue-row-idle')); fireEvent.change(screen.getByTestId('venue-idle-seconds'), { target: { value: '45' } }); expect(unloadStopped()).toBe(true);
    openTab(/^Rooms/); goTo('01'); // the settings page has no floor: it is chosen on a page that has one
    await press(/^Save draft/);
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/cms?floorId=01&tab=rooms'));
    expect(sent.map(item => item.action)).toEqual(['save']);
  });
  it('guards unsaved kiosk settings and saves them', async () => {
    const settings = { draft: DEFAULT_KIOSK_SETTINGS, published: DEFAULT_KIOSK_SETTINGS } as unknown as SettingsStoreState;
    const urls: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => { urls.push(url); const body = JSON.parse(String(init.body)); return Response.json({ revision: 'd'.repeat(64), draft: body.settings, published: DEFAULT_KIOSK_SETTINGS }); }));
    mount({ initialTab: 'kiosk', kiosk: { initial: settings, revision: 'a'.repeat(64), curationRooms: CURATION_ROOMS } });
    fireEvent.click(screen.getAllByRole('switch')[0]); expect(unloadStopped()).toBe(true);
    goTo('01'); await press(/^Save draft/);
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/cms?floorId=01&tab=kiosk'));
    expect(urls).toEqual(['/api/admin/settings']);
  });
});
