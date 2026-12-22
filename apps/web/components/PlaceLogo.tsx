'use client';
// Owns: a shop's logo where a room icon would stand (lists, card), and the icon again when there is no logo or its file does not load.
// The box is sized by CSS before the file arrives, so nothing moves on a slow network; a list row out of view loads nothing.
// Its pixels are read once it has loaded, once per file: only a logo that would vanish on white is marked (data-faint: a contour, or in the card's
// circle a dark fill, data-dark), and the card's circle gets the scale and place that fill it with the logo's real shape (data-fit, place-logo.css).
// Does not own: the rule itself (logoTone.ts), the logo file (lib/media-compress/logo.ts) or which shop a room is (lib/apply-places.ts).
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { Room } from '@wayfinding/map-engine';
import { OUTLINE_DARK, fitCircle, outlineFor, readLogo, type CircleFit } from './logoTone';
import './place-logo.css';

interface Look { faint: boolean; /** Faint on white and clear on the dark fill. */ dark: boolean; fit: CircleFit | null }
/** A picture that cannot be read: shown plain. */
const PLAIN: Look = { faint: false, dark: false, fit: null };
/** By url, so a list and a card read each file once. */
const looks = new Map<string, Look>();
/** Undefined before the picture has loaded. */
function readLook(url: string, image: HTMLImageElement): Look | undefined {
  const known = looks.get(url);
  if (known || !image.complete || !image.naturalWidth) return known;
  let look = PLAIN;
  try {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 64;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (context) {
      const fit = 64 / Math.max(image.naturalWidth, image.naturalHeight); const width = image.naturalWidth * fit, height = image.naturalHeight * fit;
      context.drawImage(image, (64 - width) / 2, (64 - height) / 2, width, height);
      const { data } = context.getImageData(0, 0, 64, 64); const read = readLogo(data, 64, 64);
      const faint = !!read && outlineFor(read.solid, '#FFFFFF') !== null;
      look = { faint, dark: faint && outlineFor(read!.solid, OUTLINE_DARK) === null, fit: fitCircle(data, 64) };
    }
  } catch { /* a canvas that cannot be read */ }
  looks.set(url, look); return look;
}

export function PlaceLogo({ room, className = '', eager = false, fallback = null, onFail }: { room: Pick<Room, 'place'>; className?: string; eager?: boolean; fallback?: ReactNode; /** The caller lays itself out differently without a logo. */ onFail?: () => void }) {
  const logo = room.place?.logo ?? null;
  const [failed, setFailed] = useState<string | null>(null);
  const picture = useRef<HTMLImageElement>(null);
  const [, redraw] = useState<string | null>(null);
  const check = () => { if (logo && picture.current && readLook(logo, picture.current)) redraw(logo); };
  // A picture already in the browser's cache may have loaded before React listened.
  useEffect(check, [logo]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!logo || failed === logo) return <>{fallback}</>;
  const look = looks.get(logo); const fit = look?.fit;
  const style = fit ? { '--pl-x': `${fit.x.toFixed(2)}%`, '--pl-y': `${fit.y.toFixed(2)}%`, '--pl-s': fit.scale.toFixed(3) } as CSSProperties : undefined;
  // Decorative: the shop's name always stands beside it.
  return <span className={`place-logo ${className}`} data-testid="place-logo" data-read={look ? '' : undefined} data-faint={look?.faint ? '' : undefined} data-dark={look?.dark ? '' : undefined} data-fit={fit ? '' : undefined} style={style}>
    <img ref={picture} onLoad={check} src={logo} alt="" width={96} height={96} loading={eager ? 'eager' : 'lazy'} decoding={eager ? 'sync' : 'async'} onError={() => { setFailed(logo); onFail?.(); }} />
  </span>;
}
