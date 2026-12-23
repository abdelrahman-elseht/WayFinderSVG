'use client';
// Owns: small controls shared by the panels: a number that applies on Enter or on leaving it, a closed group, and the evidence for a change.
import { useEffect, useState, type ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { SourceEvidencePicker } from './SourceEvidencePicker';
import type { PathsModel } from './usePathsModel';
import type { Say } from './words';

export function NumberField({ label, name, value, onCommit, disabled }: { label: string; name: string; value: number; onCommit: (value: number) => void; disabled?: boolean }) {
  const [text, setText] = useState(String(value));
  useEffect(() => { setText(String(value)); }, [value]);
  const apply = () => {
    const next = Number(text);
    if (text.trim() === '' || !Number.isFinite(next)) { setText(String(value)); return; }
    if (next !== value) onCommit(next);
  };
  return <label>{label}<input aria-label={name} type="number" step="any" dir="ltr" value={text} disabled={disabled} onChange={event => setText(event.target.value)} onBlur={apply} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); apply(); } }} /></label>;
}

export function Fold({ title, children, open, label }: { title: string; children: ReactNode; open?: boolean; label?: string }) {
  return <details className="paths-fold" open={open} aria-label={label}><summary><ChevronRight aria-hidden="true" />{title}</summary><div className="paths-fold-body">{children}</div></details>;
}

export function Evidence({ m, t, language }: { m: PathsModel; t: Say; language: 'en' | 'ar' }) {
  return <>
    <details ref={m.sourceOverridePanel} className="paths-fold">
      <summary><ChevronRight aria-hidden="true" />{t('Use different source evidence', 'استخدام مصدر آخر')}</summary>
      <div className="paths-fold-body"><SourceEvidencePicker key={m.floorId} references={m.sourceReferences} value={m.authorSource} disabled={m.busy} language={language} onChange={m.setAuthorSource} /></div>
    </details>
    <details ref={m.reviewDetails} className="paths-fold">
      <summary><ChevronRight aria-hidden="true" />{t('Review note', 'ملاحظة المراجعة')}</summary>
      <div className="paths-fold-body"><label>{t('Why this change is right', 'لماذا هذا التغيير صحيح')}<textarea aria-label={t('Review note text', 'نص ملاحظة المراجعة')} value={m.authorNote} disabled={m.busy} maxLength={2000} onChange={event => m.setAuthorNote(event.target.value)} /></label></div>
    </details>
  </>;
}
