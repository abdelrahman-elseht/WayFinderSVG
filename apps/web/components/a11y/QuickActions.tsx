// Owns: the always-loaded part of the accessibility quick actions: the round button (with the active-options indicator), applying the
// settings to the document root, and the idle timer. The panel, the reading mask, the idle dialog and the colour module are lazy chunks
// that load on first use. With every option off and the panel closed this renders once and does no per-frame or per-event render work.
// Does not own: option definitions (sections.tsx), state (a11y-store.ts), the panel shell (QuickActionsPanel.tsx), the kiosk reset (WayfindingApp passes onIdleReset).
// Tests: tests/integration/a11y-quick-actions.test.tsx. Button and indicator CSS: a11y-modes.css (global, small).
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Accessibility } from 'lucide-react';
import type { Language } from '@wayfinding/map-engine';
import { t } from '@wayfinding/i18n';
import { a11yStore, applyRootAttributes, useA11ySettings, useDomFilter } from './a11y-store';
import { activeCount, createIdleTimer, idleTimings, ROOT_ATTRIBUTE_NAMES } from './settings-model';
import type { PanelContext } from './sections';

const Panel = lazy(() => import('./QuickActionsPanel'));
const ReadingMask = lazy(() => import('./ReadingMask'));
const IdleDialog = lazy(() => import('./IdleDialog'));

export interface QuickActionsProps {
  language: Language;
  zoom: number;
  onMapZoom: (zoom: number) => void;
  captionsAllowed: boolean;
  voiceAllowed: boolean;
  audioSupported: boolean;
  /** True while there is something to reset (a destination, a selection or an open route). The idle timer runs only then or while an option is on. */
  dirty: boolean;
  /** Called when the idle countdown ends or the visitor chooses "Start over now". The a11y settings are reset by this component first. */
  onIdleReset: () => void;
}

export function QuickActions({ language, zoom, onMapZoom, captionsAllowed, voiceAllowed, audioSupported, dirty, onIdleReset }: QuickActionsProps) {
  const settings = useA11ySettings();
  const filter = useDomFilter();
  const [open, setOpen] = useState(false);
  const [warning, setWarning] = useState<number | null>(null);
  const [epoch, setEpoch] = useState(0);
  const button = useRef<HTMLButtonElement>(null);
  const count = activeCount(settings);
  const idleOn = dirty || count > 0;
  const extended = settings.extendedTimeouts;

  useEffect(() => { a11yStore.hydrate(); }, []);
  useEffect(() => { applyRootAttributes(document.documentElement, settings); }, [settings]);
  useEffect(() => () => { for (const name of ROOT_ATTRIBUTE_NAMES) document.documentElement.removeAttribute(name); }, []);

  // The app passes a fresh function every render; a ref keeps the timer effect from restarting each time.
  const onIdleResetRef = useRef(onIdleReset); onIdleResetRef.current = onIdleReset;
  const resetEverything = useCallback(() => { a11yStore.reset(); setOpen(false); setWarning(null); setEpoch(value => value + 1); onIdleResetRef.current(); }, []);
  const timer = useRef<ReturnType<typeof createIdleTimer> | null>(null);
  useEffect(() => {
    if (!idleOn) return;
    const { idleMs, warnMs } = idleTimings(extended);
    const instance = createIdleTimer({ idleMs, warnMs, onWarn: deadline => { setOpen(false); setWarning(deadline); }, onExpire: resetEverything });
    timer.current = instance;
    const activity = () => instance.activity();
    const events = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'] as const;
    for (const name of events) window.addEventListener(name, activity, { passive: true, capture: true });
    return () => { for (const name of events) window.removeEventListener(name, activity, { capture: true }); instance.stop(); timer.current = null; };
  }, [idleOn, extended, epoch, resetEverything]);

  const close = useCallback((returnFocus: boolean) => { setOpen(false); if (returnFocus) button.current?.focus(); }, []);
  const ctx: PanelContext = { language, settings, set: a11yStore.set, zoom, onMapZoom, captionsAllowed, voiceAllowed, audioSupported };
  const label = t(language, 'quickActions');
  return <>
    {filter && <svg className="qa-filter-defs" width="0" height="0" aria-hidden="true" focusable="false" dangerouslySetInnerHTML={{ __html: filter }} />}
    <button ref={button} id="qa-open" type="button" className="qa-button" aria-expanded={open} aria-controls="a11y-panel" aria-haspopup="dialog" aria-label={count ? `${label}, ${count}` : label} data-active={count > 0} data-testid="a11y-button" onClick={() => setOpen(value => !value)}>
      <Accessibility size={36} aria-hidden="true" />
      <span className="qa-label" aria-hidden="true">{t(language, 'lrAccess')}</span>
      {count > 0 && <span className="qa-badge" data-testid="a11y-badge" aria-hidden="true">{count}</span>}
    </button>
    {open && <Suspense fallback={null}><Panel ctx={ctx} onClose={close} onResetAll={() => { a11yStore.reset(); onMapZoom(1); }} buttonRef={button} /></Suspense>}
    {(settings.focusMask || settings.guideLine) && <Suspense fallback={null}><ReadingMask mask={settings.focusMask} guide={settings.guideLine} heightIndex={settings.maskHeight} language={language} /></Suspense>}
    {warning !== null && <Suspense fallback={null}><IdleDialog language={language} deadline={warning} onStay={() => { timer.current?.stayHere(); setWarning(null); }} onExpire={resetEverything} /></Suspense>}
  </>;
}
