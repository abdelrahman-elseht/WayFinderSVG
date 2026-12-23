'use client';
// Owns: the CMS form controls for one room's roof name (show/hide, the name itself, what to show, size, text colour, contrast warning, reset).
// Does not own: saving or the preview (rooms/RoomsPage.tsx, ../RoomBlockPreview.tsx), layout/ink code (../map-render) or validation (map-engine validate.ts).
// Contract: docs/DATA_CONTRACTS.md, RoomContent.presentation.roofText; decision D022 in docs/DECISIONS.md.
import type { ReactNode } from 'react';
import type { RoofTextPresentation } from '@wayfinding/map-engine';
import { useSay } from './studio/language';
import { Switch } from './studio/Steps';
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
export function RoofTextControls({ value, roofColor, count, mixed = {}, onChange, names }: { value: RoofTextPresentation | undefined; roofColor: string; count: number; /** Bulk edit: what differs between the selected rooms. */ mixed?: RoofMixed; onChange: (patch: Partial<RoofTextPresentation> | null) => void; /** The name written on the roof, shown with the name. */ names?: ReactNode }) {
  const { say } = useSay();
  const automatic = roofInk(roofColor);
  const report = value?.color ? roofTextContrast(value.color, roofColor) : null;
  const shown = !value?.hidden;
  const different = say('Different in each room', 'يختلف من غرفة لأخرى');
  return <div className="cms-roof-text" role="group" aria-label={say('Name on the map', 'الاسم على الخريطة')}>
    <Switch label={say('Show the name on the map', 'إظهار الاسم على الخريطة')} checked={shown && !mixed.hidden} mixed={mixed.hidden} onChange={checked => onChange({ hidden: !checked })} testid="roof-name-shown" />
    {shown && names}
    {shown && <div className="st-two">
      <label className="st-field">{say('What to show', 'ما يظهر')}<select value={mixed.content ? '__mixed__' : value?.content || ''} onChange={event => onChange({ content: (event.target.value || undefined) as RoofTextPresentation['content'] })}>
        {mixed.content && <option value="__mixed__" disabled>{different}</option>}<option value="">{say('Automatic', 'تلقائي')}</option><option value="name">{say('Name', 'الاسم')}</option><option value="code">{say('Code', 'الرمز')}</option><option value="both">{say('Name and code', 'الاسم والرمز')}</option>
      </select></label>
      <label className="st-field">{say('Text size', 'حجم النص')}<select value={mixed.size ? '__mixed__' : value?.size || 'normal'} onChange={event => onChange({ size: event.target.value as RoofTextPresentation['size'] })}>
        {mixed.size && <option value="__mixed__" disabled>{different}</option>}<option value="smaller">{say('Smaller', 'أصغر')}</option><option value="normal">{say('Normal', 'عادي')}</option><option value="larger">{say('Larger', 'أكبر')}</option>
      </select></label>
    </div>}
    <div className="st-two">
      {shown && <div className="st-field"><label htmlFor="cms-roof-color">{say('Text colour', 'لون النص')}</label><input id="cms-roof-color" type="color" aria-describedby="cms-roof-contrast" value={value?.color || automatic} onChange={event => onChange({ color: event.target.value })} />
        <small className="st-help">{mixed.color ? different : value?.color ? say('The name turns white while the room is selected.', 'يصير الاسم أبيض عند تحديد الغرفة.') : say('Automatic is always easy to read.', 'اللون التلقائي سهل القراءة دائمًا.')}</small></div>}
    </div>
    <div id="cms-roof-contrast" role="status" aria-live="polite">
      {shown && count <= 1 && report?.warn && <p className="st-warn">{say(`Contrast: roof ${ratio(report.normal)}, hover roof ${ratio(report.hover)}. Below ${MIN_TEXT_CONTRAST}:1 on the ${report.failing.map(state => STATE_EN[state]).join(', ')}: the name may be hard to read. Saving is still allowed.`,
        `التباين: السقف ${ratio(report.normal)}، عند التمرير ${ratio(report.hover)}. أقل من ${MIN_TEXT_CONTRAST}:1 على ${report.failing.map(state => STATE_AR[state]).join('، ')}: قد يصعب قراءة الاسم. الحفظ مسموح.`)}</p>}
    </div>
    <div className="st-actions">
      {(value?.color || mixed.color) && <button type="button" className="st-btn" onClick={() => onChange({ color: undefined })}>{say('Automatic text colour', 'لون النص التلقائي')}</button>}
      <button type="button" className="st-btn" onClick={() => onChange(null)}>{say('Back to the original look', 'العودة إلى الشكل الأصلي')}</button>
    </div>
  </div>;
}
