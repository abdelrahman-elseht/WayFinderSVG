'use client';
// Owns: the CMS form controls for one room's roof name (show/hide, what to show, size, text colour, contrast warning, reset).
// Does not own: saving or the preview (CmsEditor.tsx, ../RoomBlockPreview.tsx), layout/ink code (../map-render) or validation (map-engine validate.ts).
// Contract: docs/DATA_CONTRACTS.md, RoomContent.presentation.roofText; decision D022 in docs/DECISIONS.md.
import type { RoofTextPresentation } from '@wayfinding/map-engine';
import { DIFFERENT } from './bulk-fields';
import { roofInk, roofTextContrast, MIN_TEXT_CONTRAST } from '../map-render/roofInk';

/** Applies a patch and drops keys that equal the automatic default, so a reset room serialises exactly as before. */
export function patchRoofText(current: RoofTextPresentation | undefined, patch: Partial<RoofTextPresentation>): RoofTextPresentation | undefined {
  const next: RoofTextPresentation = { ...current, ...patch };
  if (!next.color) delete next.color;
  if (!next.hidden) delete next.hidden;
  if (!next.content) delete next.content;
  if (!next.size || next.size === 'normal') delete next.size;
  return Object.keys(next).length ? next : undefined;
}

const STATE_EN = { roof: 'roof', hover: 'hover roof' } as const;
const STATE_AR = { roof: 'السقف', hover: 'سقف التمرير' } as const;
const ratio = (value: number) => `${value.toFixed(2)}:1`;

export type RoofMixed = Partial<Record<'hidden' | 'content' | 'size' | 'color', boolean>>;
export function RoofTextControls({ value, roofColor, count, mixed = {}, onChange }: { value: RoofTextPresentation | undefined; roofColor: string; count: number; /** Bulk edit: what differs between the selected rooms. */ mixed?: RoofMixed; onChange: (patch: Partial<RoofTextPresentation> | null) => void }) {
  const automatic = roofInk(roofColor);
  const report = value?.color ? roofTextContrast(value.color, roofColor) : null;
  return <fieldset className="cms-roof-text"><legend>Roof name on the map / اسم الغرفة على السقف</legend>
    <p className="cms-note-inline">The text itself is the map sticker label above (English / عربي). These options control how it is drawn on the roof.</p>
    <label className="cms-check"><input type="checkbox" checked={!value?.hidden && !mixed.hidden} ref={box => { if (box) box.indeterminate = !!mixed.hidden; }} onChange={event => onChange({ hidden: !event.target.checked })} /> Show name on the roof / إظهار الاسم على السقف</label>
    <div className="cms-roof-grid">
      <label>What to show / ما يظهر<select value={mixed.content ? '__mixed__' : value?.content || ''} disabled={value?.hidden} onChange={event => onChange({ content: (event.target.value || undefined) as RoofTextPresentation['content'] })}>
        {mixed.content && <option value="__mixed__" disabled>{DIFFERENT}</option>}<option value="">Automatic fit / ملاءمة تلقائية</option><option value="name">Name / الاسم</option><option value="code">Code / الرمز</option><option value="both">Name and code / الاسم والرمز</option>
      </select></label>
      <label>Text size / حجم النص<select value={mixed.size ? '__mixed__' : value?.size || 'normal'} disabled={value?.hidden} onChange={event => onChange({ size: event.target.value as RoofTextPresentation['size'] })}>
        {mixed.size && <option value="__mixed__" disabled>{DIFFERENT}</option>}<option value="smaller">Smaller / أصغر</option><option value="normal">Normal / عادي</option><option value="larger">Larger / أكبر</option>
      </select></label>
      <label>Text color / لون النص<input type="color" aria-describedby="cms-roof-contrast" disabled={value?.hidden} value={value?.color || automatic} onChange={event => onChange({ color: event.target.value })} />{mixed.color && <small>{DIFFERENT}</small>}</label>
      <button type="button" disabled={!value?.color && !mixed.color} onClick={() => onChange({ color: undefined })}>Automatic color / لون تلقائي</button>
    </div>
    <p className="cms-note-inline" id="cms-roof-selected-note">The name turns white while the room is selected, whatever color is set here.</p>
    <p className="cms-note-inline" dir="rtl" lang="ar">يتحول الاسم إلى الأبيض عند تحديد الغرفة، أيًا كان اللون المختار هنا.</p>
    <div id="cms-roof-contrast" role="status" aria-live="polite" className={report?.warn ? 'cms-field-error' : 'cms-note-inline'}>
      {count > 1 ? <>
        <p>Contrast is checked per room when a single room is edited.</p><p dir="rtl" lang="ar">يُفحص التباين لكل غرفة عند تحرير غرفة واحدة.</p></>
        : !report ? <>
          <p>Automatic color: contrast is always at least {MIN_TEXT_CONTRAST}:1.</p><p dir="rtl" lang="ar">اللون التلقائي يحقق تباينًا لا يقل عن {MIN_TEXT_CONTRAST}:1.</p></>
        : <>
          <p>Contrast: roof {ratio(report.normal)}, hover roof {ratio(report.hover)}.
            {report.warn && <strong> Warning: below {MIN_TEXT_CONTRAST}:1 on the {report.failing.map(state => STATE_EN[state]).join(', ')}; the name may be hard to read. Saving is still allowed.</strong>}</p>
          <p dir="rtl" lang="ar">التباين: السقف {ratio(report.normal)}، عند التمرير {ratio(report.hover)}.
            {report.warn && <strong> تحذير: أقل من {MIN_TEXT_CONTRAST}:1 على {report.failing.map(state => STATE_AR[state]).join('، ')}؛ وقد يصعب قراءة الاسم. الحفظ مسموح.</strong>}</p></>}
    </div>
    <button type="button" onClick={() => onChange(null)}>Reset roof name to defaults / إعادة اسم السقف للافتراضي</button>
  </fieldset>;
}
