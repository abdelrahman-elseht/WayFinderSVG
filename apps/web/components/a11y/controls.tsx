// Owns: the three shared panel controls: a switch row, a segmented choice and a text-size stepper. Every option in the panel is one of these,
// so sizes, radii, colours, accessible names and state announcements come from one place. Does not own: option meaning (sections.tsx) or state (a11y-store.ts).
// Braille/screen-reader contract: each control has a short aria-label (fits a 20-cell display), state in aria-checked, the hint as aria-describedby, and each
// change is announced once through the panel's single polite live region (#a11y-live) with `announce`.
import { createContext, useContext, useId, type ReactNode } from 'react';
import { Minus, Plus } from 'lucide-react';
import { SignLabel } from './AltText';

export const StateWords = createContext({ on: 'on', off: 'off' });
/** Writes one message to the panel's polite live region. Cleared first so the same text is announced again if repeated. */
export function announce(text: string) {
  const region = typeof document === 'undefined' ? null : document.getElementById('a11y-live');
  if (!region) return;
  region.textContent = '';
  setTimeout(() => { region.textContent = text; }, 30);
}

export function Switch({ label, hint, checked, onChange, disabled }: { label: string; hint?: string; checked: boolean; onChange: (value: boolean) => void; disabled?: boolean }) {
  const words = useContext(StateWords); const hintId = useId();
  return <button type="button" role="switch" aria-checked={checked} aria-label={label} aria-describedby={hint ? hintId : undefined} disabled={disabled} className="qa-row qa-switch" data-on={checked} onClick={() => { onChange(!checked); announce(`${label}: ${checked ? words.off : words.on}`); }}>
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

export function Stepper({ label, value, max, valueLabel, lessLabel, moreLabel, onChange }: { label: string; value: number; max: number; valueLabel: string; lessLabel: string; moreLabel: string; onChange: (value: number) => void }) {
  const go = (next: number) => { onChange(next); announce(`${label}: ${valueLabelFor(next)}`); };
  // The level text is "percent"; the announcement for the next level is built by the caller through valueLabel of the new value when it re-renders, so use the step count here.
  const valueLabelFor = (n: number) => `${n + 1} / ${max + 1}`;
  return <div className="qa-field" role="group" aria-label={label}>
    <span className="qa-field-label" aria-hidden="true"><SignLabel text={label} /></span>
    <div className="qa-stepper">
      <button type="button" className="qa-step" aria-label={lessLabel} disabled={value <= 0} onClick={() => go(value - 1)}><Minus size={24} aria-hidden="true" /></button>
      <span className="qa-stepper-value" aria-label={`${label}: ${value + 1} / ${max + 1}`} role="img">{valueLabel}<span className="qa-pips" aria-hidden="true">{Array.from({ length: max + 1 }, (_, i) => <i key={i} data-on={i <= value} />)}</span></span>
      <button type="button" className="qa-step" aria-label={moreLabel} disabled={value >= max} onClick={() => go(value + 1)}><Plus size={24} aria-hidden="true" /></button>
    </div>
  </div>;
}
export type { ReactNode };
