'use client';
// Owns: choosing the piece of the floor drawing that supports an edit (searchable, paged). Tests: tests/unit/navigation-source-picker.test.tsx
import { memo, useMemo, useState } from 'react';

const sourceLabel = (reference: string) => reference.endsWith('/master.svg') ? 'Floor drawing (master.svg)'
  : reference.endsWith('/alignment.json') ? 'Floor source alignment'
  : reference.includes('#/corridorSpines/') ? `Corridor spine ${reference.split('/').at(-1)}`
  : reference.split('/').slice(-2).join('/');

// Keep the native select's keyboard behavior without mounting the entire source pack.
const SOURCE_PAGE_SIZE = 98;
export const SourceEvidencePicker = memo(function SourceEvidencePicker({ references, value, onChange, disabled, language }: {
  references: string[]; value: string; onChange: (value: string) => void; disabled: boolean; language: 'en' | 'ar';
}) {
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const ar = language === 'ar';
  const matches = useMemo(() => {
    const search = query.trim().toLowerCase();
    return search ? references.filter(reference => reference.toLowerCase().includes(search) || sourceLabel(reference).toLowerCase().includes(search)) : references;
  }, [references, query]);
  const lastPage = Math.max(0, Math.ceil(matches.length / SOURCE_PAGE_SIZE) - 1);
  const currentPage = Math.min(page, lastPage);
  const visible = matches.slice(currentPage * SOURCE_PAGE_SIZE, (currentPage + 1) * SOURCE_PAGE_SIZE);
  // An edited/restored reference must remain selected, even outside this search/page.
  const options = value && !visible.includes(value) ? [value, ...visible] : visible;
  return <div dir={ar ? 'rtl' : 'ltr'} aria-label={ar ? 'اختيار دليل المصدر' : 'Source evidence picker'}>
    <label>{ar ? 'البحث في أدلة المصدر' : 'Search source evidence'}<input type="search" dir="ltr" value={query} disabled={disabled} onChange={event => { setQuery(event.target.value); setPage(0); }} onKeyDown={event => {
      if (event.key === 'Enter') {
        event.preventDefault();
        const exact = matches.find(reference => reference === query.trim());
        if (exact || matches.length === 1) onChange(exact || matches[0]);
      }
      if (event.key === 'Escape') { event.preventDefault(); setQuery(''); setPage(0); }
    }} /></label>
    <label>{ar ? 'مرجع مصدر التحرير' : 'Authoring source reference'}<select data-authoring-source dir="ltr" value={value} disabled={disabled} onChange={event => onChange(event.target.value)}>
      <option value="">{ar ? 'اختر دليلاً من مخطط الدور' : 'Choose supplied floor evidence'}</option>
      {options.map(reference => <option title={reference} value={reference} key={reference}>{sourceLabel(reference)} - {reference}</option>)}
    </select></label>
    <p className="muted" aria-live="polite">{ar ? `نتائج البحث: ${matches.length} من ${references.length}. الصفحة ${currentPage + 1} من ${lastPage + 1}.` : `${matches.length} of ${references.length} references. Page ${currentPage + 1} of ${lastPage + 1}.`}</p>
    <div className="button-pair"><button type="button" disabled={disabled || currentPage === 0} onClick={() => setPage(currentPage - 1)}>{ar ? 'الأدلة السابقة' : 'Previous evidence page'}</button><button type="button" disabled={disabled || currentPage === lastPage} onClick={() => setPage(currentPage + 1)}>{ar ? 'الأدلة التالية' : 'Next evidence page'}</button></div>
    {value && <><code dir="ltr" style={{ display: 'block', overflowWrap: 'anywhere' }}>{value}</code><button type="button" disabled={disabled} onClick={() => onChange('')}>{ar ? 'مسح الدليل المحدد' : 'Clear selected evidence'}</button></>}
  </div>;
});
