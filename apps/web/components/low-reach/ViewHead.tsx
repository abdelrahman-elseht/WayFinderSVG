'use client';
// Owns: the first row of a Low reach view that is left by a button: Back, the view's heading with its hint, and the language switch opposite.
// Does not own: what Back does or the view under it.
import { ArrowLeft, ArrowRight } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Language } from '@wayfinding/map-engine';
import { getDirection, t } from '@wayfinding/i18n';
import { SignLabel } from '../a11y/AltText';

export function ViewHead({ language, title, hint, onBack, lang, testId }: { language: Language; title: string; hint?: string; onBack: () => void; /** The language switch. */ lang: ReactNode; testId?: string }) {
  const Arrow = getDirection(language) === 'rtl' ? ArrowRight : ArrowLeft;
  return <div className="lr-head">
    <button type="button" className="lr-btn" data-testid="lr-back" onClick={onBack}><Arrow className="lr-icon" aria-hidden="true" /><span><SignLabel text={t(language, 'back')} language={language} /></span></button>
    <div className="lr-head-text"><h2 data-testid={testId}><SignLabel text={title} language={language} /></h2>{hint && <p><SignLabel text={hint} language={language} /></p>}</div>
    {lang}
  </div>;
}
