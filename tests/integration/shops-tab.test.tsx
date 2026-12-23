// @vitest-environment jsdom
// Ownership: the CMS "Shops" tab (components/admin/venue/tabs/ShopsTab.tsx) on the shared venue draft: add, rename, status, clear with its list, problems.
// The upload itself is mocked (its encoders need a browser). Names are samples.
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { shopsTab } from '../../apps/web/components/admin/venue/tabs/ShopsTab';
import { useVenueCms, VenueCmsProvider } from '../../apps/web/components/admin/venue/venue-cms';
import { CURATION_ROOMS } from '../../apps/web/lib/low-reach-room-ids';
import { checkVenue, emptyVenue, type VenueData } from '../../apps/web/lib/venue';
import type { VenueAdminState } from '../../apps/web/lib/venue-admin';

const LOGO = `/api/media/${'b'.repeat(64)}.webp`;
const uploadMedia = vi.hoisted(() => vi.fn());
vi.mock('../../apps/web/components/admin/venue/upload-media', () => ({ uploadMedia }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); uploadMedia.mockReset(); });

const LAB = 'B03-GF-G-43'; const S = 'B03-02-S-11';
let draft: VenueData;
function Probe() { draft = useVenueCms().draft; return null; }
function mount(start: Partial<VenueData> = {}) {
  const data = { ...emptyVenue(), ...start };
  const initial: VenueAdminState = { draft: data, published: emptyVenue(), closures: [], revision: 'a'.repeat(64), closuresRevision: 'c', screens: [], now: 0, listeningSince: 0 } as unknown as VenueAdminState;
  render(<VenueCmsProvider initial={initial} rooms={CURATION_ROOMS}><shopsTab.Panel /><Probe /></VenueCmsProvider>);
}
/** A block without a shop is behind "Add a new shop". */
const open = (id: string) => { if (!screen.queryByTestId(`shop-block-${id}`)) fireEvent.click(screen.getByTestId('shop-new')); fireEvent.click(screen.getByTestId(`shop-block-${id}`)); };
const openRow = (testid: string) => { const line = screen.getByTestId(testid); if (line.getAttribute('aria-expanded') !== 'true') fireEvent.click(line); };
const press = (testid: string) => fireEvent.click(screen.getByTestId(testid));
const type = (id: string, value: string) => fireEvent.change(screen.getByTestId(id), { target: { value } });
const shop = { roomId: LAB, floorId: 'GF' as const, name: { en: 'Sample Shop', ar: '' }, category: 'public' as const, logo: LOGO, description: { en: 'Text', ar: '' }, photo: null, status: 'open' as const };

describe('Shops tab', () => {
  it('adds a shop to a block, and what it writes is valid to publish', () => {
    mount(); open(LAB); fireEvent.click(screen.getByTestId('shop-add'));
    type('shop-name-en', 'ZARA'); openRow('shop-row-type'); type('shop-category', 'public'); openRow('shop-row-status'); press('shop-status-coming-soon');
    expect(draft.places).toEqual([{ roomId: LAB, floorId: 'GF', name: { en: 'ZARA', ar: '' }, category: 'public', logo: null, description: { en: '', ar: '' }, photo: null, status: 'coming-soon' }]);
    expect(checkVenue(draft, { mode: 'published' }).problems).toEqual([]);
    const button = screen.getByTestId(`shop-block-${LAB}`); const row = button.textContent!;
    expect(row).toContain('ZARA'); expect(button.closest('.st-group')!.querySelector('h4')!.textContent).toBe('Coming soon'); // the state is the heading it stands under expect(row).toContain(CURATION_ROOMS.GF.find(room => room.id === LAB)!.name.en); // the drawing name always stays visible to staff
  });
  it('covers the second floor and leaves out corridors', () => {
    mount(); press('shop-new'); expect(screen.queryByTestId('shop-block-B03-GF-G-02')).toBeNull();
    press('shops-floor-02'); open(S); fireEvent.click(screen.getByTestId('shop-add'));
    expect(draft.places[0]).toMatchObject({ roomId: S, floorId: '02' });
  });
  it('finds a block by the shop name as well as by its drawing name and code', () => {
    mount({ places: [shop] });
    const search = screen.getByRole('searchbox'); const ids = () => screen.queryAllByTestId(/^shop-block-/).map(node => node.dataset.testid);
    for (const query of ['sample', 'g-43']) { fireEvent.change(search, { target: { value: query } }); expect(ids(), query).toEqual([`shop-block-${LAB}`]); }
    fireEvent.change(search, { target: { value: '' } }); expect(ids()).toEqual([`shop-block-${LAB}`]); // without a search, only the shops until a new one is asked for
    press('shop-new'); expect(ids().length).toBeGreaterThan(10);
  });
  it('uploads a logo through the logo slot, and reports a failed upload without changing the shop', async () => {
    mount({ places: [{ ...shop, logo: null }] }); open(LAB); openRow('shop-row-logo');
    const input = screen.getByTestId('shop-logo').querySelector('input[type=file]')!; const file = new File(['x'], 'sample.png', { type: 'image/png' });
    uploadMedia.mockResolvedValueOnce({ url: LOGO }); fireEvent.change(input, { target: { files: [file] } });
    await waitFor(() => expect(draft.places[0].logo).toBe(LOGO)); expect(uploadMedia.mock.calls[0].slice(0, 2)).toEqual([file, 'logo']);
    uploadMedia.mockRejectedValueOnce(new Error('File too large')); fireEvent.change(input, { target: { files: [file] } });
    expect((await screen.findByRole('alert')).textContent).toBe('File too large'); expect(draft.places[0].logo).toBe(LOGO);
  });
  it('lists what clearing removes, clears only after that, ends its offers and keeps what the block is used for', () => {
    const offer = { id: 'offer-one', roomId: LAB, title: { en: 'Sale', ar: '' }, details: { en: '', ar: '' }, image: null, firstDay: '2026-12-22', lastDay: '2026-12-30' };
    mount({ places: [shop], offers: [offer, { ...offer, id: 'offer-two', roomId: S }], roomTags: { [LAB]: { facility: 'info', offers: true }, [S]: { offers: true } } });
    open(LAB); press('shop-clear'); expect(draft.places).toHaveLength(1);
    const items = within(screen.getByTestId('shop-clear-list')).getAllByRole('listitem').map(node => node.textContent);
    expect(items).toHaveLength(5); expect(items.join()).toContain('Sample Shop'); expect(items.join()).toContain('Offers: 1');
    fireEvent.click(screen.getByTestId('shop-clear-confirm'));
    expect(draft.places).toEqual([]); expect(draft.offers.map(item => item.id)).toEqual(['offer-two']); expect(draft.roomTags).toEqual({ [LAB]: { facility: 'info' }, [S]: { offers: true } });
    expect(screen.getByTestId('shop-add')).toBeTruthy();
  });
  it('gives a block without a shop its own logo, and switches any logo off the roof without removing it', async () => {
    mount(); open(LAB); openRow('shop-row-logo'); const field = screen.getByTestId('roof-logo');
    uploadMedia.mockResolvedValueOnce({ url: LOGO }); fireEvent.change(field.querySelector('input[type=file]')!, { target: { files: [new File(['x'], 'sample.png', { type: 'image/png' })] } });
    await waitFor(() => expect(draft.roomTags[LAB]).toEqual({ logo: LOGO })); expect(uploadMedia.mock.calls[0][1]).toBe('logo');
    const shown = screen.getByTestId('roof-logo-shown') as HTMLInputElement; expect(shown.checked).toBe(true); fireEvent.click(shown); expect(draft.roomTags[LAB]).toEqual({ logo: LOGO, roofLogo: false });
    expect(checkVenue(draft, { mode: 'published' }).problems).toEqual([]);
    fireEvent.click(shown); fireEvent.click(screen.getByTestId('roof-logo-remove')); expect(draft.roomTags[LAB]).toBeUndefined();
  });
  it('shows only the switch on a block with a shop, and clearing the shop switches the roof logo on again for the next one', () => {
    mount({ places: [shop], roomTags: { [LAB]: { roofLogo: false } } }); open(LAB); openRow('shop-row-logo');
    expect(screen.getByTestId('roof-logo').querySelector('input[type=file]')).toBeNull(); expect((screen.getByTestId('roof-logo-shown') as HTMLInputElement).checked).toBe(false);
    fireEvent.click(screen.getByTestId('shop-clear')); fireEvent.click(screen.getByTestId('shop-clear-confirm')); expect(draft.roomTags[LAB]).toBeUndefined();
  });
  it('gives a shop its own sign-language video, keeps what is said in it, and removes both together', async () => {
    const VIDEO = `/api/media/${'c'.repeat(64)}.mp4`;
    mount({ places: [shop] }); open(LAB); openRow('shop-row-sign');
    expect(screen.getByTestId('shop-row-sign').getAttribute('aria-expanded')).toBe('true');
    const field = screen.getByTestId('shop-sign');
    expect(within(field).queryByLabelText(/^What is said/)).toBeNull(); expect(within(field).queryByRole('button', { name: /web link/ })).toBeNull(); // uploads only
    uploadMedia.mockResolvedValueOnce({ url: VIDEO });
    fireEvent.change(screen.getByTestId('shop-sign-file').querySelector('input[type=file]')!, { target: { files: [new File(['x'], 'sign.mp4', { type: 'video/mp4' })] } });
    await waitFor(() => expect(draft.places[0].signLanguageVideo).toEqual({ url: VIDEO }));
    fireEvent.change(within(field).getByLabelText('What is said in the video (English)'), { target: { value: 'Welcome' } });
    expect(draft.places[0].signLanguageVideo!.transcript).toEqual({ en: 'Welcome', ar: '' });
    expect(checkVenue(draft, { mode: 'published' }).problems).toEqual([]);
    fireEvent.click(within(field).getByRole('button', { name: 'Remove' }));
    expect(draft.places[0]).not.toHaveProperty('signLanguageVideo');
  });
  it('shows Publish only once something changed, names it, and says which other pages go with it', () => {
    mount({ places: [shop], settings: { ...emptyVenue().settings, idleSeconds: 45 } }); open(LAB);
    expect(screen.getByTestId('venue-changes').textContent).toBe('You changed: Sample Shop: a new shop.');
    expect(screen.getByTestId('shops-others').textContent).toContain('Settings');
    openRow('shop-row-status'); expect(screen.queryByTestId('venue-save')).toBeNull(); // saved, not published
    press('shop-status-vacant'); expect(screen.getByTestId('venue-save')).toBeTruthy(); expect(screen.getByTestId('venue-publish')).toBeTruthy();
  });
  it('shows a publish problem on the block and beside the field', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: 'Fix 1 problem', problems: [{ section: 'places', id: LAB, field: 'name', message: 'name is needed' }] }, { status: 422 })));
    mount({ places: [{ ...shop, name: { en: '', ar: '' } }] }); open(LAB); fireEvent.click(screen.getByTestId('venue-publish'));
    await waitFor(() => expect(screen.getAllByRole('alert').map(node => node.textContent)).toEqual(['name is needed', 'Nothing was saved or published. Fix this first:G-43: name is needed']));
    expect(screen.getByTestId(`shop-block-${LAB}`).dataset.problem).toBe('true');
  });
});
