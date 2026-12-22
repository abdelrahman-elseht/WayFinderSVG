// @vitest-environment jsdom
// The shared list editor of pictures and videos (components/admin/media-list): adding several files, one failing among them, the video's poster,
// order, removing, alt text and the limit. Uploading and the poster frame are stubbed.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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
  it('moves and removes with buttons', () => {
    render(<Harness start={[{ kind: 'image', url: '/a.png' }, { kind: 'image', url: '/b.png' }, { kind: 'video', url: '/c.mp4' }]} />);
    const urls = () => latest.map(item => item.url);
    fireEvent.click(screen.getByRole('button', { name: /^Move item 3 earlier/ }));
    expect(urls()).toEqual(['/a.png', '/c.mp4', '/b.png']);
    fireEvent.click(screen.getByRole('button', { name: /^Move item 1 later/ }));
    expect(urls()).toEqual(['/c.mp4', '/a.png', '/b.png']);
    fireEvent.click(screen.getByRole('button', { name: /^Remove item 2/ }));
    expect(urls()).toEqual(['/c.mp4', '/b.png']);
    expect((screen.getByRole('button', { name: /^Move item 1 earlier/ }) as HTMLButtonElement).disabled).toBe(true);
  });
  it('writes alt text per item, and none when emptied; a shop has no alt fields', () => {
    const view = render(<Harness start={[{ kind: 'image', url: '/a.png' }]} altText />);
    const english = within(items()[0]).getByLabelText('English');
    fireEvent.change(english, { target: { value: 'Front' } });
    expect(latest[0].alt).toEqual({ en: 'Front', ar: '' });
    fireEvent.change(english, { target: { value: '' } });
    expect(latest[0]).not.toHaveProperty('alt');
    view.unmount(); render(<Harness start={[{ kind: 'image', url: '/a.png' }]} />);
    expect(screen.queryByLabelText('English')).toBeNull();
  });
  it('stops at eight and says so', async () => {
    render(<Harness start={Array.from({ length: 7 }, (_, index) => ({ kind: 'image' as const, url: `/${index}.png` }))} />);
    add(file('x.jpg'), file('y.jpg'));
    await waitFor(() => expect(screen.getByText(/Not added: at most 8/)).toBeTruthy());
    expect(items()).toHaveLength(8);
    expect((screen.getByTestId('media-add') as HTMLInputElement).disabled).toBe(true);
  });
});
