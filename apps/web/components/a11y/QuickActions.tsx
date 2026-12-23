// Owns: the always-loaded part of the accessibility quick actions: the round button (with the active-options indicator), applying the
// settings to the document root. The panel, the reading mask, and the colour module are lazy chunks
// that load on first use. With every option off and the panel closed this renders once and does no per-frame or per-event render work.
// Does not own: what the panel shows (QuickActionsPanel.tsx, sections.tsx, cards-model.ts), state (a11y-store.ts), the panel shell (QuickActionsPanel.tsx), the idle reset (../idle/ScreenIdle.tsx; WayfindingApp remounts this component with it, which closes the panel).
// Tests: tests/integration/a11y-quick-actions.test.tsx. Button and indicator CSS: a11y-modes.css (global, small).
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import type { Language } from '@wayfinding/map-engine';
import { t } from '@wayfinding/i18n';
import { a11yStore, applyRootAttributes, useA11ySettings, useCards, useDomFilter } from './a11y-store';
import { activeCount, ROOT_ATTRIBUTE_NAMES } from './settings-model';
import type { PanelContext } from './sections';
import { UniversalAccessIcon } from './UniversalAccessIcon';

const Panel = lazy(() => import('./QuickActionsPanel'));
const ReadingMask = lazy(() => import('./ReadingMask'));

export interface QuickActionsProps {
  language: Language;
  zoom: number;
  onMapZoom: (zoom: number) => void;
  captionsAllowed: boolean;
  voiceAllowed: boolean;
  /** CMS switches (D055): when false the visitor option is hidden and kept off. Default true. */
  brailleAllowed?: boolean;
  signsAllowed?: boolean;
  audioSupported: boolean;
  voiceMissing?: boolean;
  /** On a visitor's phone (feature 3) the options that move a big screen's controls down or give more time before its reset mean nothing. */
  phone?: boolean;
  /** Puts the language switch in the panel's header. */
  onLanguage?: (language: Language) => void;
}

export function QuickActions({ language, zoom, onMapZoom, captionsAllowed, voiceAllowed, brailleAllowed = true, signsAllowed = true, audioSupported, voiceMissing = false, phone = false, onLanguage }: QuickActionsProps) {
  const settings = useA11ySettings();
  const cards = useCards();
  const filter = useDomFilter();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const count = activeCount(settings) + (cards.on.includes('wheelchair') && !settings.lowReach ? 1 : 0);

  useEffect(() => { a11yStore.hydrate(); }, []);
  // An option the CMS has switched off stays off, even if this visit had turned it on before (D055).
  useEffect(() => {
    const patch: { braille?: boolean; signs?: boolean } = {};
    if (!brailleAllowed && settings.braille) patch.braille = false;
    if (!signsAllowed && settings.signs) patch.signs = false;
    if (Object.keys(patch).length) a11yStore.set(patch);
  }, [brailleAllowed, signsAllowed, settings.braille, settings.signs]);
  useEffect(() => { applyRootAttributes(document.documentElement, settings); }, [settings]);
  useEffect(() => () => { for (const name of ROOT_ATTRIBUTE_NAMES) document.documentElement.removeAttribute(name); }, []);

  const close = useCallback((returnFocus: boolean) => { setOpen(false); if (returnFocus) button.current?.focus(); }, []);
  const ctx: PanelContext = { language, settings, cards, set: a11yStore.set, zoom, onMapZoom, captionsAllowed, voiceAllowed, brailleAllowed, signsAllowed, audioSupported, voiceMissing, phone };
  const label = t(language, 'quickActions');
  return <>
    {filter && <svg className="qa-filter-defs" width="0" height="0" aria-hidden="true" focusable="false" dangerouslySetInnerHTML={{ __html: filter }} />}
    <button ref={button} id="qa-open" type="button" className="qa-button" aria-expanded={open} aria-controls="a11y-panel" aria-haspopup="dialog" aria-label={count ? `${label}, ${count}` : label} data-active={count > 0} data-testid="a11y-button" onClick={() => setOpen(value => !value)}>
      <span className="qa-mark" aria-hidden="true"><UniversalAccessIcon size={36} />{count > 0 && <span className="qa-badge" data-testid="a11y-badge">{count}</span>}</span>
      <span className="qa-label" aria-hidden="true">{t(language, 'lrAccess')}</span>
    </button>
    {open && <Suspense fallback={null}><Panel ctx={ctx} onLanguage={onLanguage} onClose={close} onResetAll={() => { a11yStore.reset(); onMapZoom(1); }} buttonRef={button} /></Suspense>}
    {(settings.focusMask || settings.guideLine) && <Suspense fallback={null}><ReadingMask mask={settings.focusMask} guide={settings.guideLine} heightIndex={settings.maskHeight} language={language} /></Suspense>}
  </>;
}
