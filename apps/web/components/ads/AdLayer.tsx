'use client';
// Owns: the full-screen ads of a resting screen (T104 to T106, D081): drawing the loop, preparing the next ad out of sight, and taking the whole touch or key press that ends them.
// Waking: the ads go at pointer-down (or key-down), but an invisible sheet stays until that gesture has delivered its click, so it never reaches what is under the finger (same class of bug as D063).
// Does not own: when to show (ScreenIdle), the order and timing (lib/ad-loop.ts), the files (lib/ad-cache.ts), the reset (it has already happened).
// Tests: tests/integration/ad-layer.test.tsx
import { useEffect, useMemo, useRef, useState } from 'react';
import { t } from '@wayfinding/i18n';
import { adFile } from '../../lib/ad-cache';
import { pickVideo } from '../../lib/video-source';
import { createAdLoop, NO_ADS, type AdFrame, type AdItem, type LoopAd } from '../../lib/ad-loop';
import './ads.css';

/** After the finger lifts, how long to wait for its click. Only bounds a touch that sends none. */
export const WAKE_CLICK_GRACE_MS = 400;
/** If the end of the gesture never arrives (a lost pointer-up or key-up), the sheet goes anyway: it must never leave a dead screen. */
export const WAKE_MAX_MS = 10_000;
export type WokenBy = 'pointer' | 'key' | null;
type Files = { load: (ad: LoopAd) => Promise<string>; release: (src: string) => void };
const FILES: Files = { load: async ad => URL.createObjectURL(await adFile(await pickVideo(ad.url, ad.sources))), release: src => URL.revokeObjectURL(src) };

export default function AdLayer({ ads, open, wokenBy = null, reducedMotion, onCovered, files = FILES }: { ads: readonly LoopAd[]; open: boolean; /** What closed it, given in the same render as `open` turning false. */ wokenBy?: WokenBy; reducedMotion: boolean; /** True while an ad covers the whole page. */ onCovered: (covered: boolean) => void; files?: Files }) {
  const [frame, setFrame] = useState<AdFrame>(NO_ADS);
  const [held, setHeld] = useState<WokenBy>(null);
  const layer = useRef<HTMLDivElement>(null); const reduced = useRef(reducedMotion); reduced.current = reducedMotion;
  const [loop] = useState(() => createAdLoop({ ...files, onFrame: setFrame, fade: () => !reduced.current }));
  const list = useRef(ads); list.current = ads;
  useEffect(() => { if (!open) return; loop.start(list.current); return () => loop.stop(); }, [open, loop]);
  useEffect(() => { if (open) loop.setAds(ads); }, [ads]); // eslint-disable-line react-hooks/exhaustive-deps

  const covering = open && frame.shown !== null;
  useEffect(() => { onCovered(covering); }, [covering, onCovered]);
  useEffect(() => () => onCovered(false), [onCovered]);

  // A touch or key press that ends the ads belongs to them until it is over: the empty sheet stays for it (decided while rendering, so there is no moment without either).
  const [was, setWas] = useState({ open, covering });
  if (was.open !== open || was.covering !== covering) { setWas({ open, covering }); if (was.covering && !open) setHeld(wokenBy); else if (open && held) setHeld(null); }
  const grace = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const release = () => { clearTimeout(grace.current); grace.current = undefined; setHeld(null); };
  const releaseSoon = () => { if (held && grace.current === undefined) grace.current = setTimeout(release, WAKE_CLICK_GRACE_MS); };
  useEffect(() => () => clearTimeout(grace.current), []);
  useEffect(() => { if (!held) return; const timer = setTimeout(() => setHeld(null), WAKE_MAX_MS); return () => clearTimeout(timer); }, [held]);
  // The first ad takes the focus, so a screen reader says what the screen is doing and how to go on.
  useEffect(() => { if (covering) layer.current?.focus({ preventScroll: true }); }, [covering]);
  useEffect(() => {
    if (held !== 'key') return;
    const app = layer.current?.closest('.wayfinding-app');
    const down = (event: KeyboardEvent) => { event.preventDefault(); event.stopPropagation(); };
    const up = (event: KeyboardEvent) => {
      event.preventDefault(); event.stopPropagation(); setHeld(null);
      // The key that woke the page has done its work; the next one starts from the first control.
      app?.querySelector<HTMLElement>('a[href],button:not([disabled]),input')?.focus();
    };
    window.addEventListener('keydown', down, true); window.addEventListener('keyup', up, true);
    return () => { window.removeEventListener('keydown', down, true); window.removeEventListener('keyup', up, true); };
  }, [held]);

  const items = useMemo(() => [frame.leaving, frame.shown, frame.next].filter((item): item is AdItem => item !== null), [frame]);
  if (!open && !held) return null;
  return <div ref={layer} className="ad-layer" data-covering={covering || undefined} data-held={held ?? undefined} data-reduced={reducedMotion || undefined} data-testid="ad-layer" tabIndex={-1}
    role="dialog" aria-modal={covering || undefined} aria-hidden={!covering || undefined} aria-labelledby="ad-layer-en ad-layer-ar"
    onPointerDown={event => event.preventDefault()}
    onPointerUp={releaseSoon} onPointerCancel={release} onContextMenu={event => event.preventDefault()}
    onClick={event => { event.preventDefault(); event.stopPropagation(); release(); }}>
    <span id="ad-layer-en" className="sr-only" lang="en">{t('en', 'adsWake')}</span><span id="ad-layer-ar" className="sr-only" lang="ar" dir="rtl">{t('ar', 'adsWake')}</span>
    {open && items.map(item => <AdPicture key={item.key} item={item} shown={item === frame.shown} leaving={item === frame.leaving} onReady={loop.ready} onFailed={loop.failed} />)}
    {covering && <p className="ad-hint" data-testid="ad-hint" aria-hidden="true"><span lang="en" dir="ltr">{t('en', 'adsTouch')}</span><span lang="ar" dir="rtl">{t('ar', 'adsTouch')}</span></p>}
  </div>;
}

function AdPicture({ item, shown, leaving, onReady, onFailed }: { item: AdItem; shown: boolean; leaving: boolean; onReady: (key: number) => void; onFailed: (key: number) => void }) {
  const video = useRef<HTMLVideoElement>(null); const { key, ad, src } = item;
  const className = `ad-item${shown ? ' is-shown' : ''}${leaving ? ' is-leaving' : ''}`;
  useEffect(() => {
    const element = video.current;
    if (!element || !shown) return;
    // Muted video may always start by itself. If a browser still refuses, the ad is skipped.
    element.play().catch((reason: unknown) => { if ((reason as { name?: string })?.name !== 'AbortError') onFailed(key); });
  }, [shown, key, onFailed]);
  // An unmounted video keeps its decoder until it is collected. Over a day of ads that adds up, so it is given back at once.
  useEffect(() => {
    const element = video.current;
    if (!element) return;
    if (!element.hasAttribute('src')) element.src = src; // development runs effects twice
    return () => { element.pause(); element.removeAttribute('src'); element.load(); };
  }, [src]);
  if (ad.kind === 'video') return <video ref={video} className={className} src={src} muted loop playsInline preload="auto" disablePictureInPicture tabIndex={-1} aria-label={ad.name} onCanPlay={() => onReady(key)} onError={() => onFailed(key)} />;
  return <img className={className} src={src} alt={ad.name} draggable={false} onError={() => onFailed(key)}
    onLoad={event => { const image = event.currentTarget; (image.decode ? image.decode() : Promise.resolve()).then(() => onReady(key), () => onFailed(key)); }} />;
}
