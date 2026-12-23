// @vitest-environment jsdom
// Ownership: the CMS Categories tab (D163) in the real studio: the start list, rename, add with groups, a place in two categories, order by keyboard and by
// pointer, delete, save, publish, problems, a stale revision and the question before leaving. Names are invented.
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Floor, Room, RoomContent } from '@wayfinding/map-engine';
import CmsEditor from '../../apps/web/components/admin/CmsEditor';
import { changes, moveTo, pruned } from '../../apps/web/components/admin/venue/categories/categories-model';
import { CURATION_ROOMS } from '../../apps/web/lib/low-reach-room-ids';
import { emptyVenue, stableText, type VenueData } from '../../apps/web/lib/venue';
import type { VenueAdminState } from '../../apps/web/lib/venue-admin';
import floor from '../../data/buildings/B03/GF.json';

vi.mock('next/dynamic', () => ({ default: () => () => null }));
const rooms = floor.rooms.slice(0, 1) as Room[];
const contents: RoomContent[] = [{ id: rooms[0].contentRef, description: { en: 'a', ar: 'b' }, placeholder: false, image: null, imageAlt: { en: '', ar: '' } }];
const now = Date.parse('2026-12-22T10:00:00Z');
const state = (draft: VenueData = emptyVenue(), published: VenueData = emptyVenue(), revision = 'a'): VenueAdminState => ({ draft, published, closures: [], revision: revision.repeat(64), closuresRevision: 'c'.repeat(64), unpublished: stableText(draft) !== stableText(published), passwordIsShort: false, now, listeningSince: now - 3_600_000, screens: [] });
const mount = (initial = state()) => render(<CmsEditor floorId="GF" rooms={rooms} floor={floor.floor as Floor} contents={contents} published={contents} revision={'a'.repeat(64)} initialTab="categories" venue={{ initial, rooms: CURATION_ROOMS }} />);
const tab = () => screen.getByTestId('categories-tab');
const rowIds = () => [...tab().querySelectorAll('[data-testid^="category-row-"]')].map(row => row.getAttribute('data-testid')!.slice('category-row-'.length));
const choose = (id: string) => fireEvent.click(screen.getByTestId(`category-row-${id}`));
const nameBox = (language: 'en' | 'ar', at = 0) => screen.getAllByTestId(`category-name-${language}`)[at] as HTMLInputElement;
const type = (language: 'en' | 'ar', value: string, at = 0) => fireEvent.change(nameBox(language, at), { target: { value } });
const press = async (id: string) => { await act(async () => { fireEvent.click(screen.getByTestId(id)); }); };
const handle = (id: string) => screen.getByTestId(`category-row-${id}`).closest('li')!.querySelector<HTMLButtonElement>('.cg-handle')!;
const places = () => within(screen.getByTestId('category-picker')).getAllByRole('checkbox') as HTMLInputElement[];
type Sent = { action: string; draft: VenueData; revision: string };
function server() {
  const sent: Sent[] = []; let published = emptyVenue();
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body)) as Sent; sent.push(body);
    if (body.action === 'publish') published = body.draft;
    return Response.json(state(body.draft, published, 'd'));
  }));
  return sent;
}
beforeEach(() => { window.history.replaceState(null, '', '/cms?floorId=GF&tab=categories'); });
afterEach(() => { window.localStorage.clear(); cleanup(); vi.unstubAllGlobals(); });

describe('the Categories tab', () => {
  it('opens with what visitors see now and writes nothing until something is changed', () => {
    mount();
    expect(rowIds()).toEqual(['laboratory', 'public', 'office', 'restroom', 'changing', 'service', 'other'].filter(id => rowIds().includes(id)));
    expect(rowIds()[0]).toBe('laboratory'); expect(screen.queryByTestId('venue-unsaved')).toBeNull();
    // Later steps are headings only; the studio bar has no second pair of buttons.
    expect(screen.queryByTestId('category-name-en')).toBeNull(); expect(screen.queryByTestId('category-publish')).toBeNull(); expect(screen.queryByTestId('venue-publish')).toBeNull();
  });
  it('renames in both languages, shows what changed, then saves and publishes', async () => {
    const sent = server(); mount(); choose('laboratory'); type('en', 'Workshops'); type('ar', 'ورش');
    expect(screen.getByTestId('category-changes').textContent).toContain('a new name, Workshops'); expect(screen.getByTestId('venue-unsaved')).toBeTruthy();
    await press('category-save'); expect(screen.queryByTestId('category-save')).toBeNull();
    await press('category-publish'); await waitFor(() => expect(screen.queryByTestId('category-publish')).toBeNull());
    expect(sent.map(item => item.action)).toEqual(['save', 'publish']);
    expect(sent[1].draft.categories![0]).toMatchObject({ id: 'laboratory', name: { en: 'Workshops', ar: 'ورش' } });
    expect(sent[1].draft.categories!.length).toBe(rowIds().length);
  });
  it('adds a category with two groups; a place may stand in two categories', async () => {
    const sent = server(); mount(); choose('laboratory'); fireEvent.click(screen.getByTestId('category-places'));
    const shared = places().find(box => box.checked)!.dataset.testid!;
    fireEvent.click(screen.getByTestId('category-add'));
    expect(document.activeElement).toBe(nameBox('en')); type('en', 'Kites'); type('ar', 'طائرات');
    for (const [en, ar] of [['String', 'خيوط'], ['Paper', 'ورق']]) {
      fireEvent.click(screen.getByTestId('category-add-group')); type('en', en, 1); type('ar', ar, 1);
      expect(screen.getAllByTestId('category-picker')).toHaveLength(1);
      fireEvent.click(screen.getByTestId(shared));
    }
    expect(within(screen.getByTestId('category-preview')).getByText('String')).toBeTruthy();
    await press('category-publish');
    const added = sent[0].draft.categories!.at(-1)!;
    expect(added.name.en).toBe('Kites'); expect(added.groups.map(group => group.name.en)).toEqual(['String', 'Paper']);
    const ref = shared.slice('category-place-'.length);
    expect(added.groups.map(group => group.places)).toEqual([[ref], [ref]]); expect(sent[0].draft.categories![0].places).toContain(ref);
    // A place of a group shows as ticked, and locked, in the category's own list.
    fireEvent.click(screen.getByTestId('category-places')); expect((screen.getByTestId(shared) as HTMLInputElement).disabled).toBe(true);
  });
  it('moves a category with the arrow keys and says so, in the reading direction', () => {
    mount(); const [first, second, third] = rowIds();
    fireEvent.keyDown(handle(first), { key: 'ArrowDown' });
    expect(rowIds().slice(0, 3)).toEqual([second, first, third]); expect(document.activeElement).toBe(handle(first));
    expect(screen.getByTestId('category-moved').textContent).toMatch(/moved to position 2 of \d+\./);
    fireEvent.keyDown(handle(first), { key: 'ArrowUp' }); expect(rowIds().slice(0, 2)).toEqual([first, second]);
    fireEvent.keyDown(handle(first), { key: 'ArrowRight' }); expect(rowIds()[1]).toBe(first);
    fireEvent.click(screen.getByTestId('language-ar')); expect(tab().dir).toBe('rtl');
    fireEvent.keyDown(handle(first), { key: 'ArrowRight' }); expect(rowIds()[0]).toBe(first);
    expect(screen.getByTestId('category-moved').textContent).toContain('الموضع 1');
  });
  it('moves a category by dragging its handle with a pointer', () => {
    mount(); const [first, second] = rowIds();
    rowIds().forEach((id, index) => { screen.getByTestId(`category-row-${id}`).closest('li')!.getBoundingClientRect = () => ({ left: 0, right: 200, top: index * 60, bottom: index * 60 + 56, width: 200, height: 56 }) as DOMRect; });
    const move = (clientY: number) => act(() => { window.dispatchEvent(new MouseEvent('pointermove', { clientX: 20, clientY, bubbles: true })); });
    fireEvent.pointerDown(handle(first), { button: 0, pointerType: 'touch' });
    move(70); expect(rowIds()[0]).toBe(first); // not yet past the middle of the next one
    move(100); expect(rowIds().slice(0, 2)).toEqual([second, first]);
    act(() => { window.dispatchEvent(new MouseEvent('pointerup')); }); move(10); expect(rowIds().slice(0, 2)).toEqual([second, first]);
  });
  it('deletes after one question and keeps the places', async () => {
    const sent = server(); mount(); const before = rowIds().length; choose('laboratory');
    fireEvent.click(screen.getByTestId('category-delete')); expect(rowIds()).toHaveLength(before);
    fireEvent.click(screen.getByTestId('category-delete-confirm')); expect(rowIds()).toHaveLength(before - 1); expect(rowIds()).not.toContain('laboratory');
    expect(screen.getByTestId('category-unplaced').textContent).toMatch(/no category: \d+/);
    await press('category-publish'); expect(sent[0].draft.places).toEqual([]); expect(sent[0].draft.categories!.map(item => item.id)).not.toContain('laboratory');
  });
  it('lists an empty category as hidden', () => {
    mount(); fireEvent.click(screen.getByTestId('category-add'));
    expect(within(tab()).getByRole('heading', { name: 'Hidden, no places yet' })).toBeTruthy();
  });
  it('keeps the edit and says what to fix, also for a stale revision', async () => {
    const fetcher = vi.fn(async () => Response.json({ error: 'name is needed', problems: [{ section: 'categories', id: 'laboratory', field: 'name', message: 'name is needed in English and Arabic' }] }, { status: 422 }));
    vi.stubGlobal('fetch', fetcher); mount(); choose('laboratory'); type('ar', '');
    await press('category-publish');
    await waitFor(() => expect(screen.getByTestId('cms-problem-categories')).toBeTruthy());
    expect(within(tab()).getByText('Every category and group needs a name in English and Arabic.')).toBeTruthy(); expect(nameBox('ar').getAttribute('aria-invalid')).toBe('true');
    fetcher.mockImplementation(async () => Response.json({ error: 'These settings changed since you opened them. Reload before saving.' }, { status: 409 }));
    await press('category-save');
    await waitFor(() => expect(within(tab()).getByRole('alert').textContent).toContain('Reload before saving'));
    expect(screen.getByTestId('venue-unsaved')).toBeTruthy();
  });
  it('takes "Needs a name" away as soon as both names are filled again', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: 'name is needed', problems: [{ section: 'categories', id: 'laboratory', field: 'name', message: 'name is needed in English and Arabic' }] }, { status: 422 })));
    mount(); choose('laboratory'); type('ar', ''); await press('category-publish');
    await waitFor(() => expect(screen.getByTestId('cms-problem-categories')).toBeTruthy());
    type('ar', 'ورش');
    expect(screen.queryByTestId('cms-problem-categories')).toBeNull();
    expect(within(tab()).queryByText('Every category and group needs a name in English and Arabic.')).toBeNull();
    expect(nameBox('ar').getAttribute('aria-invalid')).not.toBe('true');
    type('en', ''); // emptied again: said again
    expect(screen.getByTestId('cms-problem-categories')).toBeTruthy();
  });
  it('says when Publish also sends another tab\'s changes', () => {
    const draft = emptyVenue(); draft.settings.idleSeconds = 45; mount(state(draft)); choose('laboratory'); type('en', 'Workshops');
    expect(screen.getByTestId('category-others').textContent).toContain('Settings');
  });
  it('asks before leaving with a half-typed name', () => {
    mount(); choose('laboratory'); type('en', 'Worksh');
    fireEvent.change(screen.getByLabelText('CMS floor'), { target: { value: '01' } });
    expect(screen.getByRole('alertdialog')).toBeTruthy();
  });
});

describe('the pure edits', () => {
  const node = (id: string, placeIds: string[] = []) => ({ id, name: { en: id, ar: id }, places: placeIds, groups: [] });
  it('moves, prunes what no longer exists and names the changes', () => {
    expect(moveTo([node('a'), node('b'), node('c')], 'c', 'a').map(item => item.id)).toEqual(['c', 'a', 'b']);
    expect(pruned([node('a', ['x', 'y'])], new Set(['y']))[0].places).toEqual(['y']);
    expect(changes([node('a'), node('b')], [node('b'), node('a', ['x'])], 'en')).toEqual(['a new order', 'the places in a']);
  });
});
