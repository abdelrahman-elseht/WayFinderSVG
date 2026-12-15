// Owns: the lazy panel shell of the quick-actions button: dialog semantics, focus trap, Escape, outside-tap close, the active-options
// summary, "reset all", and the render loop over the section registry (sections.tsx). Fetched on first open only.
// Does not own: the button and idle timer (QuickActions.tsx), option definitions (sections.tsx), state (a11y-store.ts).
// Tests: tests/integration/a11y-quick-actions.test.tsx
import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { getDirection } from '@wayfinding/i18n';
import './a11y-panel.css';
import { activeCount } from './settings-model';
import { a11yStrings } from './strings';
import { SECTIONS, type PanelContext } from './sections';
import { StateWords } from './controls';
import { SignLabel } from './AltText';

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

export default function QuickActionsPanel({ ctx, onClose, onResetAll, buttonRef }: { ctx: PanelContext; onClose: (returnFocus: boolean) => void; onResetAll: () => void; buttonRef: React.RefObject<HTMLElement | null> }) {
  const x = a11yStrings[ctx.language];
  const panel = useRef<HTMLDivElement>(null);
  const count = activeCount(ctx.settings);
  useEffect(() => {
    panel.current?.querySelector<HTMLElement>('.qa-close')?.focus();
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.stopPropagation(); onClose(true); return; }
      if (event.key !== 'Tab' || !panel.current) return;
      const items = Array.from(panel.current.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (!items.length) return;
      const first = items[0], last = items[items.length - 1];
      if (!panel.current.contains(document.activeElement)) { event.preventDefault(); first.focus(); }
      else if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    // Outside tap closes. The button handles its own toggle, so it is not "outside".
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!panel.current?.contains(target) && !buttonRef.current?.contains(target)) onClose(false);
    };
    document.addEventListener('keydown', keydown, true);
    document.addEventListener('pointerdown', outside, true);
    return () => { document.removeEventListener('keydown', keydown, true); document.removeEventListener('pointerdown', outside, true); };
  }, [onClose, buttonRef]);
  const sections = SECTIONS.filter(section => !section.visible || section.visible(ctx));
  return <StateWords.Provider value={{ on: x.on, off: x.off }}><div ref={panel} id="a11y-panel" className="qa-panel" role="dialog" aria-modal="true" aria-labelledby="a11y-panel-title" dir={getDirection(ctx.language)} lang={ctx.language} data-testid="a11y-panel">
    <div id="a11y-live" className="sr-only" role="status" aria-live="polite" aria-atomic="true" data-testid="a11y-live" />
    <header className="qa-header">
      <div><h2 id="a11y-panel-title"><SignLabel text={x.title} /></h2><p className="qa-count" data-testid="a11y-count">{count ? `${count} ${x.activeNote}` : x.noneActive}</p></div>
      <button type="button" className="qa-close" aria-label={x.close} onClick={() => onClose(true)}><X size={28} aria-hidden="true" /></button>
    </header>
    <div className="qa-body">
      {sections.map(section => <section key={section.id} className="qa-section" aria-labelledby={`qa-h-${section.id}`} data-section={section.id}>
        <h3 id={`qa-h-${section.id}`}><section.icon size={26} aria-hidden="true" /><SignLabel text={x[section.title]} /></h3>
        {section.render(ctx, x)}
      </section>)}
    </div>
    <footer className="qa-footer"><button type="button" className="qa-reset" data-testid="a11y-reset" onClick={onResetAll} disabled={!count && ctx.zoom === 1}><SignLabel text={x.resetAll} /></button></footer>
  </div></StateWords.Provider>;
}
