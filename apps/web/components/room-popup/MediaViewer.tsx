'use client';
// Owns: the large view of a card's pictures and videos: a dialog over the page with the background dimmed (no blur), the picture growing from its place
// in the card and shrinking back into it, swiping anywhere, closing by a tap outside, keys, focus, and the viewer's own video. Loaded on first use.
// Does not own: which files there are (CardGallery.tsx), focus trap and Escape (../useDialogFocus.ts) or the look and the durations (gallery.css).
// Tests: tests/integration/card-gallery.test.tsx
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type SyntheticEvent } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, Play, X } from 'lucide-react';
import type { Language, MediaItem } from '@wayfinding/map-engine';
import { t } from '@wayfinding/i18n';
import { useDialogFocus } from '../useDialogFocus';
import { useVideoSource } from '../../lib/video-source';
import { onPauseCardMedia, swipedIndex, TAP_SLOP } from './media-playback';

export type MediaSize = { width: number; height: number };
/** A picture is never enlarged above this much of its own pixels. */
export const MAX_UPSCALE = 1.5;
/** The largest size of a picture inside `box` that keeps its own shape. */
export function fitMedia(box: MediaSize, natural: MediaSize | undefined): MediaSize {
  if (!natural || !box.width || !box.height) return box;
  const scale = Math.min(box.width / natural.width, box.height / natural.height, MAX_UPSCALE);
  return { width: Math.round(natural.width * scale), height: Math.round(natural.height * scale) };
}
const reduced = () => document.documentElement.dataset.a11yMotion === 'reduced' || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
/** A duration token of gallery.css, in milliseconds. */
const duration = (element: Element, token: string) => parseFloat(getComputedStyle(element).getPropertyValue(token)) || 0;

type Props = {
  items: readonly MediaItem[]; start: number; /** A video it opens on starts playing. */ playing: boolean; muted: boolean; language: Language; alt: string; sizes: Map<string, MediaSize>;
  /** The card's photo slot, where the picture comes from and goes back to. */
  origin: () => HTMLElement | null;
  onIndex: (index: number) => void; onPlaying: (playing: boolean) => void; onFail: (url: string) => void; onClose: () => void;
};

export default function MediaViewer({ items, start, playing: startPlaying, muted, language, alt, sizes, origin, onIndex, onPlaying, onFail, onClose }: Props) {
  const [chosen, setIndex] = useState(start);
  const index = Math.max(0, Math.min(chosen, items.length - 1));
  const item = items[index];
  const many = items.length > 1;
  const rtl = language === 'ar';
  const root = useRef<HTMLDivElement>(null); const stage = useRef<HTMLDivElement>(null); const track = useRef<HTMLDivElement>(null); const frame = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null); const closeButton = useRef<HTMLButtonElement>(null);
  const [playing, setPlaying] = useState(false); const [closing, setClosing] = useState(false);
  const [box, setBox] = useState<MediaSize>({ width: 0, height: 0 });
  const [, setLoaded] = useState(0);
  const animation = useRef<Animation | null>(null);
  /** The video to start as soon as it has a source: the one the card's play button opened. */
  const resume = useRef(startPlaying);

  useLayoutEffect(() => {
    const measure = () => { const element = stage.current; if (element) setBox({ width: element.clientWidth, height: element.clientHeight }); };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  /** The move between the card's slot and the middle of the screen, or null when the slot cannot be seen. */
  const fromCard = () => {
    const from = origin()?.getBoundingClientRect(); const to = frame.current?.getBoundingClientRect();
    if (!from?.width || !to?.width || from.bottom < 0 || from.top > window.innerHeight || from.right < 0 || from.left > window.innerWidth) return null;
    return `translate(${from.left + from.width / 2 - to.left - to.width / 2}px, ${from.top + from.height / 2 - to.top - to.height / 2}px) scale(${from.width / to.width})`;
  };
  // It grows once, when the frame has its size.
  const grown = useRef(false);
  useLayoutEffect(() => {
    if (grown.current || !box.width || !frame.current?.animate) return;
    grown.current = true;
    const from = reduced() ? null : fromCard();
    if (from) animation.current = frame.current.animate([{ transform: from, opacity: .6 }, { transform: 'none', opacity: 1 }], { duration: duration(root.current!, '--mv-open'), easing: 'ease-out' });
  }, [box]); // eslint-disable-line react-hooks/exhaustive-deps

  const done = useRef(false);
  function close() {
    if (done.current) return;
    done.current = true;
    video.current?.pause();
    const element = frame.current; const overlay = root.current;
    if (!element?.animate || !overlay) { onClose(); return; }
    setClosing(true); // the overlay keeps taking the taps until it is gone
    const ms = duration(overlay, '--mv-close');
    // From where it is now, also in the middle of opening.
    const now = getComputedStyle(element).transform; animation.current?.cancel();
    const to = reduced() ? 'none' : fromCard() ?? 'scale(.92)';
    overlay.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, easing: 'ease-in', fill: 'forwards' });
    element.animate([{ transform: now === 'none' ? 'none' : now }, { transform: to }], { duration: ms, easing: 'ease-in', fill: 'forwards' });
    setTimeout(onClose, ms);
  }
  useDialogFocus(closeButton, close);

  const videoSrc = useVideoSource(item?.kind === 'video' ? item.url : undefined, item?.sources);
  const pause = () => { video.current?.pause(); setPlaying(false); };
  useEffect(() => onPauseCardMedia(pause), []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { onPlaying(playing); }, [playing]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (video.current) video.current.muted = muted; }, [muted, item?.url]);
  // Another video on the page stops this one.
  useEffect(() => {
    const onPlay = (event: Event) => { if (event.target !== video.current) pause(); };
    document.addEventListener('play', onPlay, true);
    return () => document.removeEventListener('play', onPlay, true);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const show = (next: number) => {
    if (next === index || next < 0 || next >= items.length) return;
    pause(); resume.current = false; animation.current?.cancel();
    setIndex(next); onIndex(next);
  };
  const play = (element: HTMLVideoElement) => { element.muted = muted; void Promise.resolve(element.play()).catch(() => setPlaying(false)); };
  const toggle = () => { const element = video.current; if (element) { if (element.paused) play(element); else pause(); } };
  const ready = (event: SyntheticEvent<HTMLVideoElement>) => {
    const element = event.currentTarget;
    sizes.set(element.dataset.url!, { width: element.videoWidth, height: element.videoHeight }); setLoaded(n => n + 1);
  };
  // Once there is a file to play (at once, unless the device is still being asked which of two).
  const loadable = videoSrc !== undefined;
  useEffect(() => { if (loadable && resume.current && video.current) { resume.current = false; play(video.current); } }, [loadable]); // eslint-disable-line react-hooks/exhaustive-deps

  // Swiping anywhere, also on the dimmed area: the pictures follow the finger. A tap outside the picture and the buttons closes.
  const drag = useRef<{ id: number; x: number; y: number; on: boolean; onPicture: boolean } | null>(null);
  const move = (dx: number) => { const element = track.current; if (element) { element.style.transform = dx ? `translateX(${dx}px)` : ''; element.toggleAttribute('data-dragging', !!dx); } };
  const down = (event: ReactPointerEvent) => {
    event.stopPropagation(); // React passes events of a portal to the card around it
    const target = event.target as Element;
    if (event.button > 0 || target.closest('.mv-control')) { drag.current = null; return; }
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, on: false, onPicture: !!target.closest('.mv-frame') };
  };
  const slide = (event: ReactPointerEvent) => {
    event.stopPropagation();
    const at = drag.current;
    if (!at || at.id !== event.pointerId) return;
    const dx = event.clientX - at.x;
    if (!at.on) {
      if (Math.hypot(dx, event.clientY - at.y) < TAP_SLOP) return;
      at.on = true; root.current?.setPointerCapture?.(at.id);
    }
    if (many) move(dx);
  };
  const up = (event: ReactPointerEvent) => {
    event.stopPropagation();
    const at = drag.current;
    if (!at || at.id !== event.pointerId) return;
    drag.current = null; move(0);
    if (event.type !== 'pointerup') return;
    if (at.on) { show(swipedIndex(index, event.clientX - at.x, items.length, rtl)); return; }
    if (!at.onPicture) close(); else if (item.kind === 'video') toggle();
  };
  const key = (event: KeyboardEvent) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault(); event.stopPropagation();
    show(index + ((event.key === 'ArrowRight') !== rtl ? 1 : -1));
  };

  if (!item) return null;
  const text = (entry: MediaItem) => entry.alt?.[language] || alt;
  const Previous = rtl ? ChevronRight : ChevronLeft; const Next = rtl ? ChevronLeft : ChevronRight;
  return createPortal(<div ref={root} className="mv" role="dialog" aria-modal="true" aria-label={t(language, 'mediaGallery')} dir={rtl ? 'rtl' : 'ltr'} data-testid="media-viewer" data-closing={closing ? '' : undefined}
    onPointerDown={down} onPointerMove={slide} onPointerUp={up} onPointerCancel={up} onKeyDown={key} onClick={event => event.stopPropagation()}>
    <div ref={stage} className="mv-stage">
      <div ref={track} className="mv-track">
        {items.map((entry, at) => {
          const current = at === index;
          if (Math.abs(at - index) > 1) return null;
          const size = fitMedia(box, sizes.get(entry.url));
          return <div key={entry.url} className="mv-slide" style={{ transform: `translateX(${(at - index) * (rtl ? -100 : 100)}vw)` }} aria-hidden={current ? undefined : true}>
            <div ref={current ? frame : undefined} className="mv-frame" data-testid={current ? 'viewer-frame' : undefined} style={size.width ? size : undefined}>
              {entry.kind === 'image'
                ? <img src={entry.url} alt={current ? text(entry) : ''} draggable={false} onLoad={event => { const image = event.currentTarget; if (image.naturalWidth) { sizes.set(entry.url, { width: image.naturalWidth, height: image.naturalHeight }); setLoaded(n => n + 1); } }} onError={() => onFail(entry.url)} />
                : current
                  ? <>
                    <video ref={video} data-url={entry.url} src={videoSrc} poster={entry.poster} playsInline preload={entry.poster ? 'none' : 'metadata'} aria-label={text(entry)}
                      onLoadedMetadata={ready} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={event => { setPlaying(false); event.currentTarget.load(); }} onError={() => onFail(entry.url)} />
                    <button type="button" className="mv-play" data-testid="viewer-video-toggle" data-playing={playing ? '' : undefined} aria-label={t(language, playing ? 'mediaPauseVideo' : 'mediaPlayVideo')}
                      // A pointer tap on the frame already toggles (above); this is the keyboard's way.
                      onClick={event => { if (event.detail === 0) toggle(); }}>{!playing && <span aria-hidden="true"><Play fill="currentColor" /></span>}</button>
                  </>
                  : entry.poster ? <img src={entry.poster} alt="" draggable={false} /> : null}
            </div>
          </div>;
        })}
      </div>
    </div>
    <div className="mv-bar">
      {many && <button type="button" className="mv-control mv-previous" aria-label={t(language, 'mediaPrevious')} aria-disabled={index === 0} onClick={() => show(index - 1)}><Previous aria-hidden="true" /></button>}
      {many && <span className="mv-dots" aria-hidden="true">{items.map((entry, at) => <i key={entry.url} data-on={at === index ? '' : undefined} />)}</span>}
      {many && <span className="sr-only" role="status">{index + 1} / {items.length}</span>}
      {many && <button type="button" className="mv-control mv-next" aria-label={t(language, 'mediaNext')} aria-disabled={index === items.length - 1} onClick={() => show(index + 1)}><Next aria-hidden="true" /></button>}
      <button ref={closeButton} type="button" className="mv-control mv-close" aria-label={t(language, 'close')} onClick={close}><X aria-hidden="true" /></button>
    </div>
  </div>, document.body);
}
