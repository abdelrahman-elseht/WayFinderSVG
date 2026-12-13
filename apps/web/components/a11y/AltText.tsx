// Owns: the always-loaded switch between plain text and the alternative formats (Braille cells, sign pictures) for one piece of text.
// With both options off it renders the text and nothing else (no extra work, the lazy chunk is never fetched). With either on it renders AltRender.tsx.
// Does not own: the conversion (braille.ts, sign-tokens.ts), the look (alt-text.css), or which text is shown (callers: RouteCaptions, the step list).
// Tests: tests/integration/a11y-alt-text.test.tsx
import { Suspense, lazy } from 'react';
import type { Language } from '@wayfinding/map-engine';
import { getDirection } from '@wayfinding/i18n';
import { useA11y } from './a11y-store';

const AltRender = lazy(() => import('./AltRender'));

export function AltText({ text, language }: { text: string; language: Language }) {
  const braille = useA11y(settings => settings.braille), signs = useA11y(settings => settings.signs);
  if (!braille && !signs) return <>{text}</>;
  return <Suspense fallback={text}><AltRender text={text} language={language} braille={braille} signs={signs} /></Suspense>;
}

/** The destination name in the chosen alternative formats; renders nothing while both options are off. */
export function DestinationAlt({ name, language }: { name: string; language: Language }) {
  const on = useA11y(settings => settings.braille || settings.signs);
  if (!on) return null;
  return <p className="route-destination-alt" lang={language} dir={getDirection(language)} data-testid="destination-alt"><AltText text={name} language={language} /></p>;
}
