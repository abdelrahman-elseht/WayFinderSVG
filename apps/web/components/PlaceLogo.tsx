'use client';
// Owns: a shop's logo where a room icon would stand (lists, card), and the icon again when there is no logo or its file does not load.
// The box is sized by CSS before the file arrives, so nothing moves on a slow network; a list row out of view loads nothing.
// Does not own: the logo file (lib/media-compress/logo.ts) or which shop a room is (lib/apply-places.ts).
import { useState, type ReactNode } from 'react';
import type { Room } from '@wayfinding/map-engine';
import './place-logo.css';

export function PlaceLogo({ room, className = '', eager = false, fallback = null }: { room: Pick<Room, 'place'>; className?: string; eager?: boolean; fallback?: ReactNode }) {
  const logo = room.place?.logo ?? null;
  const [failed, setFailed] = useState<string | null>(null);
  if (!logo || failed === logo) return <>{fallback}</>;
  // Decorative: the shop's name always stands beside it.
  return <span className={`place-logo ${className}`} data-testid="place-logo"><img src={logo} alt="" width={96} height={96} loading={eager ? 'eager' : 'lazy'} decoding="async" onError={() => setFailed(logo)} /></span>;
}
