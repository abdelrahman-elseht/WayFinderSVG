'use client';
// Owns: the four quick buttons: one touch starts the way to the nearest men's or women's toilet or prayer room. A kind with no listed room is not shown.
// Does not own: which rooms they are (lib/quick-places.ts), picking the nearest and drawing the route (lib/nearest-place.ts, WayfindingApp.tsx).
// Tests: tests/integration/quick-places.test.tsx
import type { Language } from '@wayfinding/map-engine';
import { getDirection, t } from '@wayfinding/i18n';
import { QUICK_ICON_PATHS } from '../../lib/quick-icons';
import { QUICK_KINDS, type QuickKind } from '../../lib/quick-places';
import './quick.css';

const LABEL = { 'toilet-men': 'quickMen', 'toilet-women': 'quickWomen', 'prayer-men': 'quickPrayerMen', 'prayer-women': 'quickPrayerWomen' } as const;

export function QuickPlaces({ language, available, onChoose }: { language: Language; available: ReadonlySet<QuickKind>; onChoose: (kind: QuickKind) => void }) {
  const kinds = QUICK_KINDS.filter(kind => available.has(kind));
  if (!kinds.length) return null;
  return <div className="quick-places" role="group" aria-label={t(language, 'quickPlaces')} dir={getDirection(language)} data-testid="quick-places">
    {kinds.map(kind => <button key={kind} type="button" className="quick-button" data-quick={kind} data-testid={`quick-${kind}`} onClick={() => onChoose(kind)}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d={QUICK_ICON_PATHS[kind]} /></svg>
      <span>{t(language, LABEL[kind])}</span></button>)}
  </div>;
}
