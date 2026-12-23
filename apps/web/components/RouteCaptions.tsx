// Owns: the step sentences of a route: the current step in large type, the next step small, one lucide icon per step kind,
// and the polite live region that announces a step only when it changes. The main screen shows them in its route card (route-card/), Low reach over the map.
// Does not own: which step is current (WayfindingApp computes it from the playback refs, so this renders only on a step change),
// the step list (lib/route-steps.ts) or the CMS switch that hides it.
// A step the arrow has passed is replaced by "Continue straight." (`onward`) with the next step still under it.
// Left/right icons are physical directions on the plan: the left variant is the right icon flipped, and Arabic never flips them.
// Tests: tests/integration/route-captions.test.tsx, route-card.test.tsx
import { ArrowRight, ArrowUpRight, Check, Layers, MapPin, Navigation, type LucideIcon } from 'lucide-react';
import type { Language } from '@wayfinding/map-engine';
import { t } from '@wayfinding/i18n';
import type { RouteStep } from '../lib/route-steps';
import { AltText } from './a11y/AltText';

/** Icons the kiosk bundle already holds. Left variants are the right icon mirrored in CSS (.is-left), so no icon is added. */
export function iconFor(step: RouteStep): LucideIcon {
  switch (step.type) {
    case 'left': case 'right': return ArrowRight;
    case 'slight-left': case 'slight-right': case 'destination-left': case 'destination-right': return ArrowUpRight;
    case 'stairs': case 'elevator': case 'escalator': return Layers;
    case 'arrival': return Check;
    case 'start': case 'enter-corridor': return Navigation;
    default: return MapPin;
  }
}
export const mirror = (step: RouteStep) => step.side === 'left' ? 'is-left' : undefined;
/** A sentence too long for the large size: the route card draws it smaller (route-card.css `--rc-long`), so it is never cut and takes less of the map. */
export const longStep = (text: string) => text.length > 44 || undefined;

export function RouteCaptions({ steps, index, language, rtl, onward = false, quiet = false, icons = true, nextLabel }: { steps: readonly RouteStep[]; index: number; language: Language; rtl: boolean; /** Step `index` has been passed and the next is not due yet. */ onward?: boolean; /** The keyboard panel announces steps itself (D029). */ quiet?: boolean; /** The route card shows the current step's arrow in its own square. */ icons?: boolean; /** The word before the next step. */ nextLabel?: string }) {
  const current = steps[Math.min(Math.max(index, 0), steps.length - 1)];
  const next = steps[index + 1];
  if (!current) return null;
  // "Continue straight" uses the right arrow turned to point ahead; like the turn arrows it is a direction on the plan, so Arabic keeps it.
  const Icon = onward ? ArrowRight : iconFor(current), NextIcon = next ? iconFor(next) : null;
  const text = onward ? t(language, 'stepContinue') : current.text[language];
  return <div className="route-captions" dir={rtl ? 'rtl' : 'ltr'} lang={language} role="status" aria-live={quiet ? 'off' : 'polite'} aria-atomic="true"
    aria-label={t(language, 'captionsLabel')} data-testid="route-captions" data-step={index} data-onward={onward ? '' : undefined}>
    <p className="caption-current" data-testid="caption-current" data-long={longStep(text)}>{icons && <Icon size={34} aria-hidden="true" className={onward ? 'is-onward' : mirror(current)} />}<span><AltText text={text} language={language} /></span></p>
    {!onward && current.note && <p className="caption-note" data-testid="caption-note">{current.note[language]}</p>}
    {next && NextIcon && <p className="caption-next" data-testid="caption-next"><small>{nextLabel ?? t(language, 'captionNext')}</small>{icons && <NextIcon size={20} aria-hidden="true" className={mirror(next)} />}<span><AltText text={next.text[language]} language={language} /></span></p>}
  </div>;
}
