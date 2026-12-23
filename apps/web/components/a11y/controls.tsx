// Owns: the three shared panel controls: a switch row, a segmented choice and a text-size stepper. Every option in the panel is one of these or a choice card,
// so sizes, radii, colours, accessible names and state announcements come from one place. Does not own: option meaning (sections.tsx) or state (a11y-store.ts).
// Braille/screen-reader contract: each control has a short aria-label (fits a 20-cell display), state in aria-checked, the hint as aria-describedby, and each
// change is announced once through the panel's single polite live region (#a11y-live) with `announce`.
import { createContext, useContext, useId, type ReactNode } from 'react';
import { Minus, Plus, type LucideIcon } from 'lucide-react';
import { SignLabel } from './AltText';

export const StateWords = createContext({ on: 'on', off: 'off' });
/** Writes one message to the panel's polite live region. Cleared first so the same text is announced again if repeated. */
export function announce(text: string) {
  const region = typeof document === 'undefined' ? null : document.getElementById('a11y-live');
  if (!region) return;
  region.textContent = '';
  setTimeout(() => { region.textContent = text; }, 30);
}

export function Switch({ label, hint, checked, onChange, disabled, icon: Icon }: { label: string; hint?: string; checked: boolean; onChange: (value: boolean) => void; disabled?: boolean; icon?: LucideIcon }) {
  const words = useContext(StateWords); const hintId = useId();
  return <button type="button" role="switch" aria-checked={checked} aria-label={label} aria-describedby={hint ? hintId : undefined} disabled={disabled} className="qa-row qa-switch" data-on={checked} onClick={() => { onChange(!checked); announce(`${label}: ${checked ? words.off : words.on}`); }}>
    {Icon && <Icon className="qa-row-icon" aria-hidden="true" />}
    <span className="qa-row-text"><strong aria-hidden="true"><SignLabel text={label} /></strong>{hint && <small id={hintId}>{hint}</small>}</span>
    <span className="qa-switch-track" aria-hidden="true"><span className="qa-switch-thumb" /></span>
  </button>;
}

export function Segmented<T extends string | number>({ label, short, options, value, onChange, columns }: { label: string; /** Short group name used in each option's accessible name, e.g. "Contrast". */ short?: string; options: readonly { value: T; label: string }[]; value: T; onChange: (value: T) => void; columns?: number }) {
  const prefix = short ?? label;
  return <div className="qa-field" role="radiogroup" aria-label={label}>
    <span className="qa-field-label" aria-hidden="true"><SignLabel text={label} /></span>
    <div className="qa-segmented" style={columns ? { gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` } : undefined}>
      {options.map(option => <button key={String(option.value)} type="button" role="radio" aria-checked={option.value === value} aria-label={`${prefix}: ${option.label}`} data-on={option.value === value} onClick={() => { onChange(option.value); announce(`${prefix}: ${option.label}`); }}><SignLabel text={option.label} /></button>)}
    </div>
  </div>;
}

export function Stepper({ label, value, max, format, lessLabel, moreLabel, onChange, icon: Icon }: { label: string; value: number; max: number; /** The level as shown and spoken, e.g. "130%". */ format: (value: number) => string; lessLabel: string; moreLabel: string; onChange: (value: number) => void; icon?: LucideIcon }) {
  const go = (next: number) => { onChange(next); announce(`${label}: ${format(next)}`); };
  return <div className="qa-row qa-stepper" role="group" aria-label={label}>
    {Icon && <Icon className="qa-row-icon" aria-hidden="true" />}
    <span className="qa-row-text" aria-hidden="true"><strong><SignLabel text={label} /></strong></span>
    <span className="qa-steps" dir="ltr">
      <button type="button" className="qa-step" aria-label={lessLabel} disabled={value <= 0} onClick={() => go(value - 1)}><Minus aria-hidden="true" /></button>
      <span className="qa-stepper-value" aria-label={`${label}: ${format(value)}`} role="img">{format(value)}</span>
      <button type="button" className="qa-step" aria-label={moreLabel} disabled={value >= max} onClick={() => go(value + 1)}><Plus aria-hidden="true" /></button>
    </span>
  </div>;
}
