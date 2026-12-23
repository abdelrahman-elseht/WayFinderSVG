'use client';
// Owns: the pair of content fields of a step page: English and Arabic side by side, each labelled in its own language, with level labels.
// Does not own: the value, or what "Different in each room" means (bulk-fields.tsx).
import { useId, type ReactNode } from 'react';
import type { Localized } from '@wayfinding/map-engine';

export function Pair({ en, ar, value, onChange, rows, placeholder, maxLength, invalid, error, testid }: {
  en: string; ar: string; value: Localized; onChange: (language: 'en' | 'ar', value: string) => void; /** A text area of this many rows; none is a one-line box. */ rows?: number;
  placeholder?: { en?: string; ar?: string }; maxLength?: number; invalid?: boolean; error?: ReactNode; /** `<testid>-en` and `<testid>-ar`. */ testid?: string;
}) {
  const id = useId();
  return <div className="st-pair" dir="ltr">
    {(['en', 'ar'] as const).map(language => {
      const props = { id: `${id}-${language}`, lang: language, value: value[language], maxLength, placeholder: placeholder?.[language], 'aria-invalid': invalid && !value[language].trim() || undefined, 'data-testid': testid && `${testid}-${language}` };
      return <div key={language} dir={language === 'ar' ? 'rtl' : 'ltr'}>
        <label htmlFor={props.id} lang={language}>{language === 'en' ? `${en} (English)` : `${ar} (بالعربية)`}</label>
        {rows ? <textarea {...props} rows={rows} onChange={event => onChange(language, event.target.value)} /> : <input {...props} onChange={event => onChange(language, event.target.value)} />}
      </div>;
    })}
    {error && <p className="st-error" role="alert">{error}</p>}
  </div>;
}
