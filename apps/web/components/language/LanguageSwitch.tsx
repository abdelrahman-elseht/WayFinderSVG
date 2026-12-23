'use client';
// Owns: the two-part language switch "English | العربية" (in the accessibility panel's header): both names always in their own language, the shown
// one pressed and filled.
// Does not own: the language state or what changes with it (WayfindingApp.tsx), where the switch stands.
// Tests: tests/integration/a11y-quick-actions.test.tsx
import type { Language } from '@wayfinding/map-engine';
import { t } from '@wayfinding/i18n';
import './language.css';

const CHOICES: { id: Language; name: string }[] = [{ id: 'en', name: 'English' }, { id: 'ar', name: 'العربية' }];

export function LanguageSwitch({ language, onChange }: { language: Language; onChange: (language: Language) => void }) {
  return <div className="lang-switch" role="group" aria-label={t(language, 'language')} data-testid="language-switch">
    {CHOICES.map(choice => <button key={choice.id} type="button" className="lang-choice" lang={choice.id} dir={choice.id === 'ar' ? 'rtl' : 'ltr'} aria-pressed={language === choice.id} data-testid={`language-${choice.id}`} onClick={() => { if (language !== choice.id) onChange(choice.id); }}>{choice.name}</button>)}
  </div>;
}
