'use client';
// Owns: the small card of a point without a block (T206): its sign, name, floor, close, Go there and Start from there. RoomPopupCard.tsx shows it in place of
// the room card, so the floating pop-up and the Low reach strip both get it with their own placement, focus and Escape.
// Does not own: the marker on the map (../map-render/PointMarkers.tsx) or what the buttons do (../WayfindingApp.tsx).
import type { ReactNode, Ref } from 'react';
import { MapPin, X } from 'lucide-react';
import type { Floor, Language } from '@wayfinding/map-engine';
import { GoButton } from './GoButton';
import { WayChoice, type WayChoiceProps } from './WayChoice';
import { t } from '@wayfinding/i18n';
import { POINT_ICON_PATHS } from '../../lib/facility-icons';
import { pointIcon, type PointPlace } from '../../lib/places';
import { SignLabel } from '../a11y/AltText';
import { closureWords } from '../closures/closure-text';
import '../closures/closures.css';
import './point-card.css';

export function PointCard({ place, floor, language, onClose, onStart, onDestination, closureNote, hasSimilar, arrived, choice, headExtra, bodyRef }: {
  place: PointPlace; floor: Floor; language: Language; onClose?: () => void; onStart?: () => void; onDestination?: () => void; closureNote?: string; hasSimilar?: boolean; /** As on a room's card: no "Go there" at the end of the route here. */ arrived?: boolean; choice?: WayChoiceProps; headExtra?: ReactNode; bodyRef?: Ref<HTMLDivElement>;
}) {
  return <aside id="room-details" dir={language === 'ar' ? 'rtl' : 'ltr'} className="rp-card pc-card" aria-label={t(language, 'pointDetails')} data-testid="point-details">
    <div className="pc-head">
      <span className="pc-sign" aria-hidden="true"><svg viewBox="0 0 24 24"><path d={POINT_ICON_PATHS[pointIcon(place.venuePoint)]} /></svg></span>
      <div className="pc-text"><h2 className="rp-title"><SignLabel text={place.name[language]} language={language} /></h2><p className="rp-meta">{floor.name[language]}</p></div>
      {headExtra}
      <button type="button" className="rp-round rp-close" aria-label={t(language, 'close')} onClick={onClose}><X size={20} strokeWidth={2.5} aria-hidden="true" /></button>
    </div>
    <div ref={bodyRef} className="rp-body">
      {closureNote && <p className="rp-closure" role="status" data-testid="room-closure">{closureNote}</p>}
      <div className="rp-actions">
        {choice ? <WayChoice language={language} {...choice} /> : !arrived && <GoButton onClick={onDestination}><SignLabel text={closureNote && hasSimilar ? closureWords(language).seeSimilar : t(language, 'setDestination')} language={language} /></GoButton>}
        <div className="rp-row">
          <button type="button" className="rp-act rp-start" onClick={onStart}><MapPin aria-hidden="true" /><span><SignLabel text={t(language, 'setStart')} language={language} /></span></button>
        </div>
      </div>
    </div>
  </aside>;
}
