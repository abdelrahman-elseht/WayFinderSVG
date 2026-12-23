'use client';
// Owns: the fixed Low reach button (D036): always visible in the bottom corner on the inline-start side (left in English, right in Arabic), an SVG
// icon and a text label. In the mode it sits in the strip's own corner and reads "Full screen" (D167). It writes the a11y store, so the idle reset turns it off.
// Does not own: the strip (LowReachStrip.tsx), the a11y switch with the same state (../a11y/sections.tsx) or the look (low-reach.css).
import { Accessibility, ArrowUpToLine } from 'lucide-react';
import type { Language } from '@wayfinding/map-engine';
import { t } from '@wayfinding/i18n';
import { a11yStore, useA11y } from '../a11y/a11y-store';
import { SignLabel } from '../a11y/AltText';
import './low-reach.css';

export function LowReachToggle({ language }: { language: Language }) {
  const on = useA11y(settings => settings.lowReach);
  // The wheelchair is Low reach's mark (lucide names it Accessibility).
  // On, the same button leads back: it says where to ("Full screen") and is no longer a switch.
  const Icon = on ? ArrowUpToLine : Accessibility;
  return <button type="button" className="lr-toggle" aria-pressed={on ? undefined : false} data-on={on} data-testid="low-reach-toggle" title={on ? undefined : t(language, 'lrToggleHint')} onClick={() => a11yStore.set({ lowReach: !on })}>
    <Icon className="lr-icon" aria-hidden="true" focusable="false" />
    <span><SignLabel text={t(language, on ? 'lrFullScreen' : 'lrToggle')} language={language} /></span>
  </button>;
}
