// @vitest-environment jsdom
// The shared list editor of pictures and videos (components/admin/media-list): adding several files, one failing among them, the video's poster,
// order, removing, alt text and the limit. Uploading and the poster frame are stubbed.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MediaItem } from '@wayfinding/map-engine';

const hash = (letter: string) => `/api/media/${letter.repeat(64)}`;
vi.mock('../../apps/web/components/admin/venue/upload-media', () => ({
  uploadMedia: async (file: File, _kind: string, onStatus: (text: string) => void) => {
    if (file.name.startsWith('bad')) throw new Error('Too large');
    onStatus(`Uploaded: ${file.name}`);
    return { url: `${hash(file.name[0])}.${file.type === 'video/mp4' ? 'mp4' : 'avif'}`, type: file.type, file };
  },
}));
vi.mock('../../apps/web/components/admin/media-list/poster-frame', () => ({ posterFrame: async () => new File([''], 'p.png', { type: 'image/png' }) }));
import { MediaListEditor } from '../../apps/web/components/admin/media-list/MediaListEditor';
import { OneLanguage } from '../../apps/web/components/admin/studio/language';

let latest: MediaItem[] = [];
function Harness({ start = [], altText = false }: { start?: MediaItem[]; altText?: boolean }) {
  const [items, setItems] = useState(start); latest = items;
  return <MediaListEditor items={items} altText={altText} onChange={change => setItems(change)} />;
}
const file = (name: string, type = 'image/jpeg') => new File(['x'], name, { type });
const add = (...files: File[]) => fireEvent.change(screen.getByTestId('media-add'), { target: { files } });
const items = () => screen.queryAllByTestId('media-item');
afterEach(cleanup);

describe('the list editor', () => {
  it('adds several files in order, keeps the others when one fails, and gives a video its poster', async () => {
    render(<Harness />);
    expect((screen.getByTestId('media-add') as HTMLInputElement).multiple).toBe(true);
    add(file('a.jpg'), file('bad.jpg'), file('c.mp4', 'video/mp4'));
    await waitFor(() => expect(items()).toHaveLength(2));
    expect(latest).toEqual([{ kind: 'image', url: `${hash('a')}.avif` }, { kind: 'video', url: `${hash('c')}.mp4`, poster: `${hash('p')}.avif` }]);
    expect(screen.getByText(/Upload failed/).textContent).toContain('Too large');
    expect(screen.getByText('bad.jpg').closest('li')!.dataset.failed).toBe('true');
    expect(items().map(item => item.dataset.kind)).toEqual(['image', 'video']);
  });
  const three: MediaItem[] = [{ kind: 'image', url: '/a.png' }, { kind: 'image', url: '/b.png' }, { kind: 'video', url: '/c.mp4' }];
  const urls = () => latest.map(item => item.url);
  const thumb = (index: number) => items()[index].querySelector('button')!;
  const said = () => screen.getByTestId('media-moved').textContent;
  it('moves a tile with the arrow keys, keeps focus on it, says where it went and marks the new cover', () => {
    render(<Harness start={three} />);
    expect(items()[0].textContent).toContain('Cover'); expect(thumb(0).getAttribute('aria-label')).toMatch(/^Picture 1 of 3, cover\./);
    thumb(2).focus(); fireEvent.keyDown(thumb(2), { key: 'ArrowLeft' });
    expect(urls()).toEqual(['/a.png', '/c.mp4', '/b.png']); expect(said()).toBe('Moved to position 2 of 3.'); expect(document.activeElement).toBe(thumb(1));
    fireEvent.keyDown(thumb(1), { key: 'ArrowUp' });
    expect(urls()).toEqual(['/c.mp4', '/a.png', '/b.png']); expect(said()).toBe('Moved to position 1 of 3. It is now the cover.'); expect(items()[0].textContent).toContain('Cover');
    fireEvent.keyDown(thumb(0), { key: 'ArrowRight' }); expect(urls()).toEqual(['/a.png', '/c.mp4', '/b.png']);
    fireEvent.keyDown(thumb(2), { key: 'ArrowRight' }); expect(urls()).toEqual(['/a.png', '/c.mp4', '/b.png']); // already last
  });
  it('has the first tile on the right in Arabic, so the arrow keys follow', () => {
    render(<OneLanguage value="ar"><Harness start={three} /></OneLanguage>);
    expect(items()[0].parentElement!.getAttribute('dir')).toBe('rtl'); expect(items()[0].textContent).toContain('الغلاف');
    fireEvent.keyDown(thumb(0), { key: 'ArrowLeft' });
    expect(urls()).toEqual(['/b.png', '/a.png', '/c.mp4']); expect(said()).toBe('انتقل إلى الموضع 2 من 3.');
  });
  it('moves a tile by dragging it with a pointer or a finger', () => {
    render(<Harness start={three} />);
    items().forEach((item, index) => { item.getBoundingClientRect = () => ({ left: index * 120, right: index * 120 + 112, top: 0, bottom: 90, width: 112, height: 90 }) as DOMRect; });
    const move = (clientX: number) => act(() => { window.dispatchEvent(new MouseEvent('pointermove', { clientX, clientY: 40, bubbles: true })); });
    fireEvent.pointerDown(thumb(0), { button: 0, pointerType: 'touch' });
    move(180); act(() => { window.dispatchEvent(new MouseEvent('pointerup', { bubbles: true })); });
    expect(urls()).toEqual(['/b.png', '/a.png', '/c.mp4']);
  });
  it('removes the chosen picture from under its tile', () => {
    render(<Harness start={three} />);
    expect(screen.queryByTestId('media-detail')).toBeNull();
    fireEvent.click(thumb(1)); fireEvent.click(within(screen.getByTestId('media-detail')).getByRole('button', { name: 'Remove this picture' }));
    expect(urls()).toEqual(['/a.png', '/c.mp4']); expect(screen.queryByTestId('media-detail')).toBeNull();
  });
  it('opens a picture that lacks its description, writes alt text per item, and none when emptied; a shop has no alt fields', () => {
    const view = render(<Harness start={[{ kind: 'image', url: '/a.png' }]} altText />);
    const english = screen.getByLabelText('Describe the picture (English)');
    fireEvent.change(english, { target: { value: 'Front' } });
    expect(latest[0].alt).toEqual({ en: 'Front', ar: '' });
    fireEvent.change(english, { target: { value: '' } });
    expect(latest[0]).not.toHaveProperty('alt');
    view.unmount(); render(<Harness start={[{ kind: 'image', url: '/a.png' }]} />);
    fireEvent.click(thumb(0));
    expect(screen.queryByLabelText('Describe the picture (English)')).toBeNull();
  });
  it('stops at eight and says so', async () => {
    render(<Harness start={Array.from({ length: 7 }, (_, index) => ({ kind: 'image' as const, url: `/${index}.png` }))} />);
    add(file('x.jpg'), file('y.jpg'));
    await waitFor(() => expect(screen.getByText(/Not added: at most 8/)).toBeTruthy());
    expect(items()).toHaveLength(8);
    expect(screen.queryByTestId('media-add')).toBeNull();
  });
});
