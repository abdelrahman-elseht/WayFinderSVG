'use client';
// Owns: the one editor of a list of pictures and videos in the CMS (Rooms media section and Shops tab): adding several files, one status line per file,
// thumbnails, order, removing and, for rooms, the alt text. The list rule is @wayfinding/map-engine media.ts.
// Does not own: where the list is stored (the caller applies each change to its own draft), compression or storage (../venue/upload-media.ts).
// Tests: tests/integration/cms-media-list.test.tsx
import { useState } from 'react';
import { CancelUpload, useCancel } from '../venue/CancelUpload';
import { MAX_MEDIA_ITEMS, type MediaItem } from '@wayfinding/map-engine';
import { Bi, BiNote, LocalizedFields } from '../CmsFields';
import { uploadMedia } from '../venue/upload-media';
import { posterFrame } from './poster-frame';
import './media-list.css';

const ACCEPT = 'image/jpeg,image/png,image/webp,image/avif,video/mp4,video/webm';
export type MediaChange = (items: readonly MediaItem[]) => MediaItem[];
type Line = { key: number; name: string; text: string; failed?: boolean };
const reason = (error: unknown) => error instanceof Error ? error.message : String(error);
let nextLine = 0;

export function MediaListEditor({ items, onChange, altText = false, disabled = false, onBusy }: { items: readonly MediaItem[]; onChange: (change: MediaChange) => void; /** Rooms write the alt text; a shop's is made from its name. */ altText?: boolean; disabled?: boolean; onBusy?: (busy: boolean) => void }) {
  const [lines, setLines] = useState<Line[]>([]); const [busy, setBusy] = useState(false);
  const full = items.length >= MAX_MEDIA_ITEMS;
  const cancel = useCancel();
  async function add(files: File[]) {
    if (!files.length) return;
    setBusy(true); onBusy?.(true); setLines([]);
    let count = items.length;
    const signal = cancel.start();
    for (const file of files) {
      const key = ++nextLine;
      const say = (text: string, failed = false) => setLines(current => [...current.filter(line => line.key !== key), { key, name: file.name, text, failed }].sort((a, b) => a.key - b.key));
      if (count >= MAX_MEDIA_ITEMS) { say(`Not added: at most ${MAX_MEDIA_ITEMS} / لم يُضف: الحد الأقصى ${MAX_MEDIA_ITEMS}`, true); continue; }
      const kind = file.type.startsWith('video/') ? 'video' as const : 'image' as const;
      if (signal.aborted) { say('Not added: cancelled / لم يُضف: أُلغي', true); continue; }
      let last = '';
      try {
        const stored = await uploadMedia(file, kind, text => { last = text; say(text); }, { signal });
        let poster: string | undefined;
        if (kind === 'video') {
          // A video without a poster still works, so a failing poster never loses the video.
          try { const frame = await posterFrame(stored.file); if (frame) poster = (await uploadMedia(frame, 'image', () => {})).url; } catch { /* no poster */ }
        }
        const item: MediaItem = { kind, url: stored.url, ...(poster ? { poster } : {}), ...(stored.sources ? { sources: stored.sources } : {}) };
        onChange(list => list.length < MAX_MEDIA_ITEMS ? [...list, item] : [...list]); count++;
        say(`${last} ${stored.url}`);
      } catch (error) { say(signal.aborted ? 'Cancelled / أُلغي' : `Upload failed / فشل الرفع: ${reason(error)}`, true); }
    }
    cancel.end();
    setBusy(false); onBusy?.(false);
  }
  const move = (from: number, to: number) => onChange(list => { const next = [...list]; next.splice(to, 0, ...next.splice(from, 1)); return next; });
  const seen = new Map<string, number>();
  const keys = items.map(item => { const n = seen.get(item.url) ?? 0; seen.set(item.url, n + 1); return `${item.url}#${n}`; });
  return <div className="media-list">
    <label className="cms-upload" onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); if (!disabled && !busy && !full) void add([...event.dataTransfer.files]); }}>
      <Bi en="Add pictures or videos" ar="إضافة صور أو فيديوهات" /><span>Drop files here or choose several. The first one is the cover / اسحب الملفات هنا أو اختر أكثر من ملف. الأول هو الغلاف</span>
      <input type="file" multiple accept={ACCEPT} disabled={disabled || busy || full} data-testid="media-add" onChange={event => { const files = [...event.target.files ?? []]; event.currentTarget.value = ''; void add(files); }} />
    </label>
    <CancelUpload cancel={cancel} />
    <ul className="media-status" role="status" aria-live="polite">{lines.map(line => <li key={line.key} data-failed={line.failed || undefined}><bdi>{line.name}</bdi>: {line.text}</li>)}</ul>
    {full && <BiNote en={`This list is full (${MAX_MEDIA_ITEMS}).`} ar={`القائمة ممتلئة (${MAX_MEDIA_ITEMS}).`} />}
    <ol className="media-items">{items.map((item, index) => {
      const video = item.kind === 'video'; const n = index + 1;
      return <li key={keys[index]} data-testid="media-item" data-kind={item.kind}>
        <div className="media-thumb">{!video ? <img src={item.url} alt="" /> : item.poster ? <img src={item.poster} alt="" /> : <video src={item.url} preload="metadata" muted />}
          <span className="media-kind">{video ? <Bi en="Video" ar="فيديو" /> : <Bi en="Picture" ar="صورة" />}{index === 0 && <> · <Bi en="Cover" ar="الغلاف" /></>}</span></div>
        <div className="media-actions">
          <button type="button" disabled={index === 0} aria-label={`Move item ${n} earlier / تقديم العنصر ${n}`} onClick={() => move(index, index - 1)}><Bi en="Earlier" ar="تقديم" /></button>
          <button type="button" disabled={index === items.length - 1} aria-label={`Move item ${n} later / تأخير العنصر ${n}`} onClick={() => move(index, index + 1)}><Bi en="Later" ar="تأخير" /></button>
          <button type="button" aria-label={`Remove item ${n} / إزالة العنصر ${n}`} onClick={() => onChange(list => list.filter((_, at) => at !== index))}><Bi en="Remove" ar="إزالة" /></button>
        </div>
        {altText && <LocalizedFields label={video ? <Bi en="Video description (optional)" ar="وصف الفيديو (اختياري)" /> : <Bi en="Image alt text" ar="النص البديل للصورة" />} value={item.alt ?? { en: '', ar: '' }}
          onChange={(language, value) => onChange(list => list.map((entry, at) => {
            if (at !== index) return entry;
            const alt = { en: '', ar: '', ...entry.alt, [language]: value }; const { alt: _old, ...rest } = entry;
            return alt.en || alt.ar ? { ...rest, alt } : rest;
          }))} />}
      </li>;
    })}</ol>
  </div>;
}
