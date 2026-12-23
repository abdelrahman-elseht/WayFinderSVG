'use client';
// Owns: the one editor of the pictures and videos of a room or shop: tiles in the visitor card's order (the first is the cover), dragging a tile or moving it
// with the arrow keys, adding several files with one status line each, and under the chosen tile its description (rooms) and Remove.
// The list rule is @wayfinding/map-engine media.ts. Does not own: where the list is stored (the caller applies each change to its own draft),
// compression or storage (../venue/upload-media.ts) or the reordering gesture (../useReorder.ts).
// Tests: tests/integration/cms-media-list.test.tsx
import { useLayoutEffect, useRef, useState } from 'react';
import { Play } from 'lucide-react';
import { MAX_MEDIA_ITEMS, type MediaItem } from '@wayfinding/map-engine';
import { CancelUpload, useCancel } from '../venue/CancelUpload';
import { uploadMedia } from '../venue/upload-media';
import { useSay } from '../studio/language';
import { FilePick } from '../studio/Steps';
import { Pair } from '../studio/Fields';
import { useReorder } from '../useReorder';
import { posterFrame } from './poster-frame';
import './media-list.css';

const ACCEPT = 'image/jpeg,image/png,image/webp,image/avif,video/mp4,video/webm';
const SLIDE_MS = 160;
export type MediaChange = (items: readonly MediaItem[]) => MediaItem[];
type Line = { key: number; name: string; text: string; failed?: boolean };
const reason = (error: unknown) => error instanceof Error ? error.message : String(error);
let nextLine = 0;
const needsAlt = (item: MediaItem) => item.kind === 'image' && !(item.alt?.en.trim() && item.alt.ar.trim());

export function MediaListEditor({ items, onChange, altText = false, disabled = false, onBusy }: { items: readonly MediaItem[]; onChange: (change: MediaChange) => void; /** Rooms write the alt text; a shop's is made from its name. */ altText?: boolean; disabled?: boolean; onBusy?: (busy: boolean) => void }) {
  const { language, say } = useSay();
  const [lines, setLines] = useState<Line[]>([]); const [busy, setBusy] = useState(false); const [chosen, setChosen] = useState<string | null>(null);
  const full = items.length >= MAX_MEDIA_ITEMS;
  const cancel = useCancel();
  const seen = new Map<string, number>();
  const keys = items.map(item => { const n = seen.get(item.url) ?? 0; seen.set(item.url, n + 1); return `${item.url}#${n}`; });
  // A picture that still needs its description opens by itself, and stays open while it is typed.
  if (chosen === null && altText) { const at = items.findIndex(needsAlt); if (at >= 0) setChosen(keys[at]); }
  const at = keys.indexOf(chosen ?? '');

  async function add(files: File[]) {
    setBusy(true); onBusy?.(true); setLines([]);
    let count = items.length;
    const signal = cancel.start();
    for (const file of files) {
      const key = ++nextLine;
      const tell = (text: string, failed = false) => setLines(current => [...current.filter(line => line.key !== key), { key, name: file.name, text, failed }].sort((a, b) => a.key - b.key));
      if (count >= MAX_MEDIA_ITEMS) { tell(say(`Not added: at most ${MAX_MEDIA_ITEMS}`, `لم يُضف: الحد الأقصى ${MAX_MEDIA_ITEMS}`), true); continue; }
      const kind = file.type.startsWith('video/') ? 'video' as const : 'image' as const;
      if (signal.aborted) { tell(say('Not added: cancelled', 'لم يُضف: أُلغي'), true); continue; }
      let last = '';
      try {
        const stored = await uploadMedia(file, kind, text => { last = text; tell(text); }, { signal });
        let poster: string | undefined;
        if (kind === 'video') {
          // A video without a poster still works, so a failing poster never loses the video.
          try { const frame = await posterFrame(stored.file); if (frame) poster = (await uploadMedia(frame, 'image', () => {})).url; } catch { /* no poster */ }
        }
        const item: MediaItem = { kind, url: stored.url, ...(poster ? { poster } : {}), ...(stored.sources ? { sources: stored.sources } : {}) };
        onChange(list => list.length < MAX_MEDIA_ITEMS ? [...list, item] : [...list]); count++;
        tell(`${last} ${stored.url}`);
      } catch (error) { tell(signal.aborted ? say('Cancelled', 'أُلغي') : `${say('Upload failed', 'فشل الرفع')}: ${reason(error)}`, true); }
    }
    cancel.end();
    setBusy(false); onBusy?.(false);
  }

  const move = (id: string, overId: string) => { const from = keys.indexOf(id); const to = keys.indexOf(overId); onChange(list => { const next = [...list]; next.splice(to, 0, ...next.splice(from, 1)); return next; }); };
  const order = useReorder(keys, move, { rtl: language === 'ar', say: (_id, position, total) => say(`Moved to position ${position} of ${total}.${position === 1 ? ' It is now the cover.' : ''}`, `انتقل إلى الموضع ${position} من ${total}.${position === 1 ? ' أصبح الغلاف.' : ''}`) });

  // The other tiles slide from where they were to where they are now. Reduced motion: they just stand in their new places.
  const tiles = useRef(new Map<string, HTMLElement>()); const places = useRef(new Map<string, number[]>());
  useLayoutEffect(() => {
    const still = typeof window.matchMedia !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    for (const [key, node] of tiles.current) {
      const now = [node.offsetLeft, node.offsetTop]; const before = places.current.get(key);
      if (!still && before && (before[0] !== now[0] || before[1] !== now[1])) node.animate?.([{ translate: `${before[0] - now[0]}px ${before[1] - now[1]}px` }, { translate: '0 0' }], { duration: SLIDE_MS, easing: 'ease-out' });
      places.current.set(key, now);
    }
    for (const key of places.current.keys()) if (!tiles.current.has(key)) places.current.delete(key);
  });

  const kindName = (item: MediaItem) => item.kind === 'video' ? say('Video', 'فيديو') : say('Picture', 'صورة');
  return <div className="media-list" onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); if (!disabled && !busy && !full && event.dataTransfer.files.length) void add([...event.dataTransfer.files]); }}>
    <ol className="media-items" dir={language === 'ar' ? 'rtl' : 'ltr'}>
      {items.map((item, index) => {
        const key = keys[index]; const sort = order.item(key);
        return <li key={key} data-testid="media-item" data-kind={item.kind} data-dragging={sort['data-dragging']} ref={node => { sort.ref(node); if (node) tiles.current.set(key, node); else tiles.current.delete(key); }}>
          <button type="button" className="media-thumb" aria-expanded={chosen === key} onClick={() => setChosen(chosen === key ? '' : key)} {...order.handle(key)}
            aria-label={say(`${kindName(item)} ${index + 1} of ${items.length}${index ? '' : ', cover'}. Drag or use the arrow keys to move it.`, `${kindName(item)} ${index + 1} من ${items.length}${index ? '' : '، الغلاف'}. اسحبها أو استخدم الأسهم لتحريكها.`)}>
            {item.kind === 'image' ? <img src={item.url} alt="" draggable={false} /> : item.poster ? <img src={item.poster} alt="" draggable={false} /> : <video src={item.url} preload="metadata" muted />}
            {item.kind === 'video' && <i aria-hidden="true"><Play /></i>}
          </button>
          <small>{index === 0 ? say('Cover', 'الغلاف') : kindName(item)}{altText && needsAlt(item) && <span className="st-warn"> {say('Needs a description', 'تحتاج إلى وصف')}</span>}</small>
        </li>;
      })}
      {!full && <li className="media-new"><FilePick label={<>{say('Add', 'إضافة')}<span className="sr-only"> {say('pictures or videos', 'صور أو فيديوهات')}</span></>} accept={ACCEPT} multiple disabled={disabled || busy} testid="media-add" onFiles={files => void add(files)} /></li>}
    </ol>
    <p className="sr-only" role="status" aria-live="polite" data-testid="media-moved">{order.announcement}</p>
    {items.length > 1 && <p className="st-help">{say('Drag to change the order. The first one is the cover.', 'اسحب لتغيير الترتيب. الأول هو الغلاف.')}</p>}
    <CancelUpload cancel={cancel} />
    <ul className="media-status" role="status" aria-live="polite">{lines.map(line => <li key={line.key} data-failed={line.failed || undefined}><bdi>{line.name}</bdi>: {line.text}</li>)}</ul>
    {full && <p className="st-help">{say(`This list is full (${MAX_MEDIA_ITEMS}).`, `القائمة ممتلئة (${MAX_MEDIA_ITEMS}).`)}</p>}
    {at >= 0 && <div className="media-detail" role="group" aria-label={`${kindName(items[at])} ${at + 1}`} data-testid="media-detail">
      {altText && <Pair en={items[at].kind === 'video' ? 'Video description, optional' : 'Describe the picture'} ar={items[at].kind === 'video' ? 'وصف الفيديو، اختياري' : 'وصف الصورة'} value={items[at].alt ?? { en: '', ar: '' }}
        onChange={(which, value) => onChange(list => list.map((entry, index) => {
          if (index !== at) return entry;
          const alt = { en: '', ar: '', ...entry.alt, [which]: value }; const { alt: _old, ...rest } = entry;
          return alt.en || alt.ar ? { ...rest, alt } : rest;
        }))} />}
      <button type="button" className="st-btn" data-danger="" onClick={() => { onChange(list => list.filter((_, index) => index !== at)); setChosen(null); }}>{say(`Remove ${items[at].kind === 'video' ? 'this video' : 'this picture'}`, items[at].kind === 'video' ? 'إزالة هذا الفيديو' : 'إزالة هذه الصورة')}</button>
    </div>}
  </div>;
}
