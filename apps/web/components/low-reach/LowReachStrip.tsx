'use client';
// Owns: the Low reach strip shell (D036): a region fixed along the bottom edge, its height from the CMS setting (--lr-strip-h on the app root), a
// rail with the utility buttons (language, start over) beside the toggle's corner, the section buttons (Rooms, Offers while there are any, Map, Route, Room) and the one open
// section. Panes are passed in; hidden panes are not rendered, so they are out of the Tab order.
// Does not own: pane content (the other files in this folder), what the app does on a button (WayfindingApp.tsx) or the quick actions button
// and panel (../a11y/QuickActions.tsx; CSS places them in the rail's slot, they stay in the map workspace).
import type { ReactNode } from 'react';
import { Layers, Map as MapIcon, MapPin, Navigation, RotateCcw, Languages, Tag } from 'lucide-react';
import type { Language } from '@wayfinding/map-engine';
import { getDirection, t } from '@wayfinding/i18n';
import type { LowReachTab } from './useLowReach';

const TAB_ICONS = { rooms: Layers, offers: Tag, map: MapIcon, route: Navigation, room: MapPin } as const;
const TAB_KEYS = { rooms: 'lrTabRooms', map: 'lrTabMap', route: 'lrTabRoute', room: 'lrTabRoom' } as const;

export function LowReachStrip({ language, tab: asked, onTab, hasRoom, offersLabel, onLanguage, onStartOver, quick, panes }: {
  language: Language; tab: LowReachTab; onTab: (tab: LowReachTab) => void; hasRoom: boolean; /** The mall's name for the offers section, or null while no offer is live: then the section is gone (feature 8). */ offersLabel: string | null;
  onLanguage: () => void; onStartOver: (press: { detail: number }) => void; /** The quick buttons (D093), beside the section buttons so every section has them. */ quick?: ReactNode; panes: Record<LowReachTab, ReactNode>;
}) {
  const tabs = (['rooms', 'offers', 'map', 'route', 'room'] as const).filter(id => id === 'room' ? hasRoom : id !== 'offers' || !!offersLabel);
  const tab = asked === 'offers' && !offersLabel ? 'rooms' : asked;
  const otherLanguage = language === 'en' ? 'ar' : 'en';
  return <section id="low-reach-strip" className="lr-strip" role="region" aria-label={t(language, 'lrStrip')} dir={getDirection(language)} data-testid="low-reach-strip">
    <div className="lr-rail">
      <button type="button" className="lr-btn" onClick={onLanguage} lang={otherLanguage} aria-label={t(language, language === 'en' ? 'switchToArabic' : 'switchToEnglish')} data-testid="lr-language"><Languages className="lr-icon" aria-hidden="true" /><span>{language === 'en' ? 'العربية' : 'English'}</span></button>
      <button type="button" className="lr-btn" onClick={onStartOver} data-testid="lr-start-over"><RotateCcw className="lr-icon" aria-hidden="true" /><span>{t(language, 'lrStartOver')}</span></button>
      <span className="lr-qa-slot" aria-hidden="true" />
      <span className="lr-toggle-slot" aria-hidden="true" />
    </div>
    <div className="lr-main">
      <div className="lr-tabs" role="group" aria-label={t(language, 'lrSections')}>
        {tabs.map(id => { const Icon = TAB_ICONS[id]; return <button key={id} type="button" className="lr-btn lr-tab" aria-pressed={tab === id} data-on={tab === id} data-testid={`lr-tab-${id}`} onClick={() => onTab(id)}><Icon className="lr-icon" aria-hidden="true" /><span>{id === 'offers' ? offersLabel : t(language, TAB_KEYS[id])}</span></button>; })}
        {quick}
      </div>
      <div className="lr-pane" id={`lr-pane-${tab}`} data-pane={tab} data-testid={`lr-pane-${tab}`}>{panes[tab]}</div>
    </div>
  </section>;
}
