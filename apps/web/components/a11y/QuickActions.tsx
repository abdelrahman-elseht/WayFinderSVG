// Owns: the always-loaded part of the accessibility quick actions: the round button (with the active-options indicator), applying the
// settings to the document root, and the idle timer. The panel, the reading mask, and the colour module are lazy chunks
// that load on first use. With every option off and the panel closed this renders once and does no per-frame or per-event render work.
// Does not own: what the panel shows (QuickActionsPanel.tsx, sections.tsx, cards-model.ts), state (a11y-store.ts), the panel shell (QuickActionsPanel.tsx), the kiosk reset (WayfindingApp passes onIdleReset).
// Tests: tests/integration/a11y-quick-actions.test.tsx. Button and indicator CSS: a11y-modes.css (global, small).
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import type { Language } from '@wayfinding/map-engine';
import { t } from '@wayfinding/i18n';
import { a11yStore, applyRootAttributes, useA11ySettings, useCards, useDomFilter } from './a11y-store';
import { activeCount, createIdleTimer, idleTimings, ROOT_ATTRIBUTE_NAMES } from './settings-model';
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
  /** True while there is something to reset (a destination, a selection or an open route). The idle timer runs only then or while an option is on. */
  dirty: boolean;
  /** True while a route plays or the floor-change notice shows: the idle time restarts instead of resetting (D049). */
  busy?: boolean;
  /** Called silently when the idle time ends (no dialog, D049). The a11y settings are reset by this component first. */
  onIdleReset: () => void;
  /** A screen in the hand (D-academy-6): the options that move a big screen's controls down are not offered. */
  phone?: boolean;
  /** Puts the language switch in the panel's header. */
  onLanguage?: (language: Language) => void;
}

export function QuickActions({ language, zoom, onMapZoom, captionsAllowed, voiceAllowed, brailleAllowed = true, signsAllowed = true, audioSupported, dirty, busy = false, onIdleReset, onLanguage, phone = false }: QuickActionsProps) {
  const settings = useA11ySettings();
  const cards = useCards();
  const filter = useDomFilter();
  const [open, setOpen] = useState(false);
  const [epoch, setEpoch] = useState(0);
  const button = useRef<HTMLButtonElement>(null);
  // A lift rule without a setting of its own (a screen in the hand) is still an option that is on.
  const count = activeCount(settings) + (cards.on.includes('wheelchair') && !settings.lowReach ? 1 : 0);
  const idleOn = dirty || count > 0;
  const extended = settings.extendedTimeouts;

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

  // The app passes a fresh function every render; a ref keeps the timer effect from restarting each time.
  const onIdleResetRef = useRef(onIdleReset); onIdleResetRef.current = onIdleReset;
  const resetEverything = useCallback(() => { a11yStore.reset(); setOpen(false); setEpoch(value => value + 1); onIdleResetRef.current(); }, []);
  const busyRef = useRef(busy); busyRef.current = busy;
  useEffect(() => {
    if (!idleOn) return;
    const { idleMs } = idleTimings(extended);
    const instance: ReturnType<typeof createIdleTimer> = createIdleTimer({ idleMs, onExpire: () => { if (busyRef.current) { instance.restart(); return; } resetEverything(); } });
    const activity = () => instance.activity();
    const events = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'] as const;
    for (const name of events) window.addEventListener(name, activity, { passive: true, capture: true });
    return () => { for (const name of events) window.removeEventListener(name, activity, { capture: true }); instance.stop(); };
  }, [idleOn, extended, epoch, resetEverything]);

  const close = useCallback((returnFocus: boolean) => { setOpen(false); if (returnFocus) button.current?.focus(); }, []);
  const ctx: PanelContext = { language, settings, cards, set: a11yStore.set, zoom, onMapZoom, captionsAllowed, voiceAllowed, brailleAllowed, signsAllowed, audioSupported, phone };
  const label = t(language, 'quickActions');
  return <>
    {filter && <svg className="qa-filter-defs" width="0" height="0" aria-hidden="true" focusable="false" dangerouslySetInnerHTML={{ __html: filter }} />}
    <button ref={button} id="qa-open" type="button" className="qa-button" aria-expanded={open} aria-controls="a11y-panel" aria-haspopup="dialog" aria-label={count ? `${label}, ${count}` : label} data-active={count > 0} data-testid="a11y-button" onClick={() => setOpen(value => !value)}>
      <UniversalAccessIcon size={36} />
      <span className="qa-label" aria-hidden="true">{t(language, 'lrAccess')}</span>
      {count > 0 && <span className="qa-badge" data-testid="a11y-badge" aria-hidden="true">{count}</span>}
    </button>
    {open && <Suspense fallback={null}><Panel ctx={ctx} onLanguage={onLanguage} onClose={close} onResetAll={() => { a11yStore.reset(); onMapZoom(1); }} buttonRef={button} /></Suspense>}
    {(settings.focusMask || settings.guideLine) && <Suspense fallback={null}><ReadingMask mask={settings.focusMask} guide={settings.guideLine} heightIndex={settings.maskHeight} language={language} /></Suspense>}
  </>;
}
