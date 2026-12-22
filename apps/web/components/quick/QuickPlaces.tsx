'use client';
// Owns: the quick buttons (T503, T504): one touch to the nearest toilet, prayer room, ATM, security or information desk, or exit. A button with two
// types asks which with two large choices; a button with nothing published is not shown. On a big screen the offers button (D112) stands first in the same row while an offer is live. Native buttons, so keyboard and screen readers work as is.
// Does not own: which places exist (lib/quick-places.ts), picking the nearest one and drawing the route (WayfindingApp.tsx).
import { useEffect, useRef, useState } from 'react';
import { Tag, X } from 'lucide-react';
import type { Language } from '@wayfinding/map-engine';
import { getDirection } from '@wayfinding/i18n';
import { POINT_ICON_PATHS, type PointIcon } from '../../lib/facility-icons';
import { QUICK_KINDS, type QuickKind } from '../../lib/quick-places';
import { track } from '../../lib/track';
import type { FacilityType } from '../../lib/venue';
import './quick.css';

const text = {
  en: {
    group: 'Quick places', back: 'Back',
    kinds: { toilets: 'Toilets', prayer: 'Prayer room', atm: 'ATM', security: 'Security / Info', exit: 'Exit' },
    ask: { toilets: 'Which toilets?', security: 'Security or information?' },
    types: { 'toilet-men': 'Men', 'toilet-women': 'Women', prayer: 'Prayer room', atm: 'ATM', security: 'Security', info: 'Information', exit: 'Exit' },
  },
  ar: {
    group: 'أماكن سريعة', back: 'رجوع',
    kinds: { toilets: 'الحمام', prayer: 'المصلى', atm: 'ماكينة ATM', security: 'الأمن / الاستعلامات', exit: 'الخروج' },
    ask: { toilets: 'أي حمام؟', security: 'الأمن أم الاستعلامات؟' },
    types: { 'toilet-men': 'رجال', 'toilet-women': 'سيدات', prayer: 'المصلى', atm: 'ماكينة ATM', security: 'الأمن', info: 'الاستعلامات', exit: 'الخروج' },
  },
} as const;
const ICONS: Record<QuickKind, PointIcon> = { toilets: 'toilet-men', prayer: 'prayer', atm: 'atm', security: 'security', exit: 'exit' };

const Icon = ({ name }: { name: PointIcon }) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d={POINT_ICON_PATHS[name]} /></svg>;

export function QuickPlaces({ language, available, offers, onChoose, onSpeak }: { /** Opens the offers list. Left out where the row already has its own way there (Low reach, phone) and while none is live. */ offers?: { label: string; onOpen: () => void }; language: Language; available: ReadonlySet<FacilityType>; onChoose: (type: FacilityType) => void; onSpeak: (words: string) => void }) {
  const x = text[language];
  const [asking, setAsking] = useState<QuickKind | null>(null);
  const root = useRef<HTMLDivElement>(null); const returnTo = useRef<QuickKind | null>(null);
  const kinds = QUICK_KINDS.map(item => ({ ...item, types: item.types.filter(type => available.has(type)) })).filter(item => item.types.length);
  const question = kinds.find(item => item.kind === asking && item.types.length > 1);
  // Focus follows the question in, and goes back to its button when the visitor steps out.
  useEffect(() => {
    if (asking) root.current?.querySelector<HTMLElement>('[data-quick-type]')?.focus();
    else if (returnTo.current) { root.current?.querySelector<HTMLElement>(`[data-quick="${returnTo.current}"]`)?.focus(); returnTo.current = null; }
  }, [asking]);
  if (!kinds.length && !offers) return null;
  const back = () => { returnTo.current = asking; setAsking(null); };
  /** One usage count per chosen type (D122); the press that only opens the question is not one. */
  const choose = (type: FacilityType) => { track('facility', type); setAsking(null); onChoose(type); };
  return <div ref={root} className="quick-places" role="group" aria-label={x.group} dir={getDirection(language)} data-asking={question ? '' : undefined} data-testid="quick-places" onKeyDown={event => { if (question && event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); back(); } }}>
    {question ? <>
      <p className="quick-ask" role="status">{x.ask[question.kind as keyof typeof x.ask]}</p>
      {question.types.map(type => <button key={type} type="button" className="quick-button quick-choice" data-quick-type={type} data-testid={`quick-type-${type}`} onClick={() => choose(type)}><Icon name={type} /><span>{x.types[type]}</span></button>)}
      <button type="button" className="quick-button quick-back" aria-label={x.back} data-testid="quick-back" onClick={back}><X aria-hidden="true" /></button>
    </> : <>{offers && <button type="button" className="quick-button quick-offers" data-testid="quick-offers" aria-controls="directory" onClick={offers.onOpen}><Tag aria-hidden="true" /><span>{offers.label}</span></button>}{kinds.map(item => <button key={item.kind} type="button" className="quick-button" data-quick={item.kind} data-testid={`quick-${item.kind}`} aria-haspopup={item.types.length > 1 || undefined} onClick={() => {
      if (item.types.length === 1) { choose(item.types[0]); return; }
      setAsking(item.kind);
      onSpeak(`${x.ask[item.kind as keyof typeof x.ask]} ${item.types.map(type => x.types[type]).join('، ')}`);
    }}><Icon name={ICONS[item.kind]} /><span>{x.kinds[item.kind]}</span></button>)}</>}
  </div>;
}
