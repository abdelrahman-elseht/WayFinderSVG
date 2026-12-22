'use client';
// Owns: the pictures and videos in the room card's photo slot: the current item, swiping, the bars that show and choose it, the play button on a video
// (which opens the viewer and plays it there; nothing plays inside the card), and what opening the viewer stops (the card's voice, the idle reset).
// Does not own: the list's rule (@wayfinding/map-engine media.ts), the large view (MediaViewer.tsx, loaded on first use), the close button and
// identity row (RoomPopupCard.tsx) or the look (gallery.css).
// Only the current item is loaded; its neighbours once the card has settled; a video's file only in the viewer (with a poster).
// Tests: tests/integration/card-gallery.test.tsx
import { Suspense, lazy, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { Play } from 'lucide-react';
import type { Language, MediaItem } from '@wayfinding/map-engine';
import { t } from '@wayfinding/i18n';
import { useIdleHold } from '../idle/idleStore';
import { useVideoSource } from '../../lib/video-source';
import type { CardSpeechController } from './cardSpeech';
import { pauseCardMedia, swipedIndex, TAP_SLOP } from './media-playback';
import type { MediaSize } from './MediaViewer';
import './gallery.css';

const MediaViewer = lazy(() => import('./MediaViewer'));
/** Neighbours load after this: the card has opened and its own picture has had the network first. */
const SETTLE_MS = 600;

type Props = { items: readonly MediaItem[]; language: Language; /** For a picture without its own text. */ alt: string; speech: CardSpeechController; muted: boolean; /** Shown when no file loads: the drawing crop. */ fallback: ReactNode };

export function CardGallery({ items: all, language, alt, speech, muted, fallback }: Props) {
  const [failed, setFailed] = useState<ReadonlySet<string>>(new Set());
  const items = all.filter(item => !failed.has(item.url));
  const [wanted, setIndex] = useState(0);
  const index = Math.max(0, Math.min(wanted, items.length - 1));
  const item = items[index];
  const many = items.length > 1;
  const rtl = language === 'ar';
  const root = useRef<HTMLDivElement>(null); const track = useRef<HTMLDivElement>(null); const bars = useRef<HTMLDivElement>(null);
  const sizes = useRef(new Map<string, MediaSize>());
  const [viewerPlaying, setViewerPlaying] = useState(false);
  const [viewing, setViewing] = useState<{ playing: boolean } | null>(null);
  const [settled, setSettled] = useState<number | null>(null);
  useIdleHold(viewerPlaying);
  // A video without a poster stands on its own first frame.
  const videoSrc = useVideoSource(item?.kind === 'video' && !item.poster ? item.url : undefined, item?.sources);
  useEffect(() => { if (!many) return; const timer = setTimeout(() => setSettled(index), SETTLE_MS); return () => clearTimeout(timer); }, [index, many]);

  const fail = (url: string) => setFailed(current => new Set(current).add(url));
  const measured = (url: string, width: number, height: number) => { if (width && height) sizes.current.set(url, { width, height }); };
  // Speech that begins (a word tapped, Listen) takes the sound from the video in the viewer.
  useEffect(() => speech.subscribe(() => { if (speech.getState().state === 'playing') pauseCardMedia(); }), [speech]);

  const show = (next: number) => { if (next !== index) setIndex(next); };
  const open = () => { speech.pause(); setViewing({ playing: item.kind === 'video' }); };
  const close = () => { setViewing(null); setViewerPlaying(false); };
  // Arrow keys on the bars follow the reading direction and take the focus along.
  const barKey = (event: KeyboardEvent) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault(); event.stopPropagation();
    const next = Math.max(0, Math.min(items.length - 1, index + ((event.key === 'ArrowRight') !== rtl ? 1 : -1)));
    show(next); bars.current?.querySelectorAll<HTMLButtonElement>('button')[next]?.focus();
  };

  // The swipe: sideways only (the card keeps its vertical scroll), the pictures following the finger, and never reaching the map.
  const drag = useRef<{ id: number; x: number; y: number; on: boolean } | null>(null);
  const swiped = useRef(false);
  const move = (dx: number) => { const element = track.current; if (element) { element.style.transform = dx ? `translateX(${dx}px)` : ''; element.toggleAttribute('data-dragging', !!dx); } };
  const down = (event: ReactPointerEvent) => { event.stopPropagation(); swiped.current = false; if (many && event.button <= 0) drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, on: false }; };
  const slide = (event: ReactPointerEvent) => {
    const at = drag.current;
    if (!at || at.id !== event.pointerId) return;
    event.stopPropagation();
    const dx = event.clientX - at.x;
    if (!at.on) {
      if (Math.abs(dx) < TAP_SLOP || Math.abs(dx) <= Math.abs(event.clientY - at.y)) return;
      at.on = true; swiped.current = true; root.current?.setPointerCapture?.(at.id);
    }
    move(dx);
  };
  const up = (event: ReactPointerEvent) => {
    const at = drag.current;
    if (!at || at.id !== event.pointerId) return;
    drag.current = null; event.stopPropagation(); move(0);
    if (at.on && event.type === 'pointerup') show(swipedIndex(index, event.clientX - at.x, items.length, rtl));
  };

  if (!item) return <>{fallback}</>;
  const text = (entry: MediaItem) => entry.alt?.[language] || alt;
  const barName = (entry: MediaItem, at: number) => t(language, entry.kind === 'video' ? 'mediaBarVideo' : 'mediaBarPicture').replace('{n}', String(at + 1)).replace('{count}', String(items.length));
  const still = (entry: MediaItem, current: boolean) => {
    const poster = entry.kind === 'image' ? entry.url : entry.poster;
    if (poster) return <img className="rp-photo" src={poster} alt={current && entry.kind === 'image' ? text(entry) : ''} decoding="async" draggable={false}
      onLoad={entry.kind === 'image' ? event => measured(entry.url, event.currentTarget.naturalWidth, event.currentTarget.naturalHeight) : undefined} onError={entry.kind === 'image' ? () => fail(entry.url) : undefined} />;
    return current ? <video className="rp-photo" src={videoSrc && `${videoSrc}#t=0.1`} preload="metadata" muted playsInline aria-hidden="true" tabIndex={-1}
      onLoadedMetadata={event => measured(entry.url, event.currentTarget.videoWidth, event.currentTarget.videoHeight)} onError={() => fail(entry.url)} /> : null;
  };
  return <>
    <div ref={root} className="rp-media" role="group" aria-label={t(language, 'mediaGallery')} data-testid="card-gallery" data-index={index}
      onPointerDown={down} onPointerMove={slide} onPointerUp={up} onPointerCancel={up} onClickCapture={event => { if (swiped.current) { swiped.current = false; event.preventDefault(); event.stopPropagation(); } }}>
      <div ref={track} className="rp-media-track">
        {items.map((entry, at) => {
          const current = at === index;
          if (!current && !(Math.abs(at - index) === 1 && settled === index)) return null;
          // The next item is to the right in English and to the left in Arabic.
          const style = { '--rp-slide': (at - index) * (rtl ? -1 : 1) } as CSSProperties;
          return <div key={entry.url} className="rp-slide" style={style} aria-hidden={current ? undefined : true}>
            {current
              ? <button type="button" className="rp-media-tap" data-testid={entry.kind === 'video' ? 'card-video-play' : 'card-picture'} aria-haspopup="dialog" aria-label={`${t(language, entry.kind === 'video' ? 'mediaPlayVideo' : 'mediaEnlarge')}: ${text(entry)}`} onClick={open}>
                {still(entry, true)}{entry.kind === 'video' && <span className="rp-media-play" aria-hidden="true"><Play fill="currentColor" /></span>}
              </button>
              : still(entry, false)}
          </div>;
        })}
      </div>
    </div>
    {many && <>
      <div ref={bars} className="rp-bars" role="group" aria-label={t(language, 'mediaBars')} onKeyDown={barKey}>
        {items.map((entry, at) => <button key={entry.url} type="button" aria-label={barName(entry, at)} aria-current={at === index || undefined} onClick={() => show(at)} />)}
      </div>
      <span className="rp-sr" role="status">{index + 1} / {items.length}</span>
    </>}
    {viewing && <Suspense fallback={null}>
      <MediaViewer items={items} start={index} playing={viewing.playing} muted={muted} language={language} alt={alt} sizes={sizes.current}
        origin={() => root.current} onIndex={show} onPlaying={on => { if (on) speech.pause(); setViewerPlaying(on); }} onFail={fail} onClose={close} />
    </Suspense>}
  </>;
}
