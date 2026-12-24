'use client';
// Owns: the phone's wheelchair button (D175): one tap and every route between floors takes the lift, without asking; another tap ends it. It is the
// wheelchair card of the Accessibility panel, always on the screen, so both always show the same state. A short sentence says what the tap did.
// Does not own: the rule (cards-model.ts, ../WayfindingApp.tsx) or its place on the narrow kiosk page (../quick/quick-narrow.css).
import { useEffect, useState } from 'react';
import { Accessibility } from 'lucide-react';
import type { Language } from '@wayfinding/map-engine';
import { a11yStore, useLiftOnly } from './a11y-store';
import { a11yStrings } from './strings';
import './wheelchair-button.css';

const SHOWN_MS = 3500;

export function WheelchairButton({ language }: { language: Language }) {
  const on = useLiftOnly(); const x = a11yStrings[language];
  const [said, setSaid] = useState<{ on: boolean } | null>(null);
  useEffect(() => { if (!said) return; const timer = window.setTimeout(() => setSaid(null), SHOWN_MS); return () => window.clearTimeout(timer); }, [said]);
  return <div className="wc-button">
    <button type="button" aria-pressed={on} aria-label={x.cardWheelchair} data-testid="wheelchair-button" onClick={() => { a11yStore.toggleCard('wheelchair', true); setSaid({ on: !on }); }}><Accessibility aria-hidden="true" focusable="false" /></button>
    <span role="status">{said && <span className="wc-said">{said.on ? x.cardWheelchairPhone : x.wheelchairOff}</span>}</span>
  </div>;
}
