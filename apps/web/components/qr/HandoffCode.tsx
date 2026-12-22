'use client';
// Owns: the "take it with you" panel on a big screen (T307): the code that opens the shown route on a phone. Loaded only when a route is ready and a public address is set.
// Does not own: the address (lib/route-link.ts) or when it shows (WayfindingApp).
import type { Language } from '@wayfinding/map-engine';
import { p } from '../phone/strings';
import { QrCode } from './QrCode';
import './handoff.css';

export default function HandoffCode({ url, name, language, docked = false }: { url: string; name: string; language: Language; /** Inside the Low reach strip. */ docked?: boolean }) {
  return <aside className="handoff" data-docked={docked || undefined} aria-label={p(language, 'scanTitle')} data-testid="handoff"><QrCode text={url} label={p(language, 'scanLabel', { name })} /><p><strong>{p(language, 'scanTitle')}</strong><span>{p(language, 'scanHint')}</span></p></aside>;
}
