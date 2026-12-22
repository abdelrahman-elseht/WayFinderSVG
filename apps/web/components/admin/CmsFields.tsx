'use client';
// Owns: small presentational pieces shared by the CMS editor: the "English / عربي" label pair, the two-language textarea pair and the upload drop zone.
// Does not own: state, saving or uploading (CmsEditor.tsx) or how files are compressed (../../lib/media-compress).
import type { ReactNode } from 'react';
import type { Localized } from '@wayfinding/map-engine';

/** English first and unchanged, then " / " and the Arabic in its own `lang="ar"` run, so selectors that match the English prefix keep working. */
export function Bi({ en, ar }: { en: string; ar: string }) {
  return <>{en}<span className="cms-sep" aria-hidden="true"> / </span><span className="cms-ar" lang="ar" dir="rtl">{ar}</span></>;
}

/** A note with the English paragraph first and the Arabic paragraph right after it. */
export function BiNote({ en, ar, className = 'cms-note-inline', id }: { en: string; ar: string; className?: string; id?: string }) {
  return <div className={className} id={id}><p>{en}</p><p lang="ar" dir="rtl">{ar}</p></div>;
}

type PerLanguage<T> = { en?: T; ar?: T };
export function LocalizedFields({ label, value, onChange, placeholder, after }: { label: ReactNode; value: Localized; onChange: (language: 'en' | 'ar', value: string) => void; placeholder?: PerLanguage<string>; /** Under each language's box. */ after?: PerLanguage<ReactNode> }) {
  return <div className="cms-localized"><span>{label}</span><div><label>English<textarea value={value.en} placeholder={placeholder?.en} onChange={event => onChange('en', event.target.value)} /></label>{after?.en}</div><div dir="rtl"><label>العربية<textarea value={value.ar} placeholder={placeholder?.ar} onChange={event => onChange('ar', event.target.value)} /></label>{after?.ar}</div></div>;
}

export function UploadField({ label, accept, disabled, status, onFile }: { label: ReactNode; accept: string; disabled: boolean; status?: string; onFile: (file: File) => void }) {
  return <label className="cms-upload" onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); const file = event.dataTransfer.files[0]; if (file && !disabled) onFile(file); }}>
    {label}<span>Drop a file here or choose one / اسحب ملفًا هنا أو اختره</span>
    <span className="cms-upload-status" role="status" aria-live="polite">{status}</span>
    <input type="file" accept={accept} disabled={disabled} onChange={event => { const file = event.target.files?.[0]; if (file) onFile(file); event.currentTarget.value = ''; }} />
  </label>;
}
