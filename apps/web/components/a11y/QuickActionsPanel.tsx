// Owns: the lazy accessibility panel ("What would help you?"): dialog semantics, focus trap, Escape, outside-tap close, the header with "reset all", the language
// switch and Done, the quick row (text size, voice, directions as text), the choice cards and "More options" (the section registry, sections.tsx,
// with the count of options on). Fetched on first open only.
// Does not own: the button (QuickActions.tsx), what a card sets (cards-model.ts), state (a11y-store.ts), the pictures (card-art.tsx).
// Tests: tests/integration/a11y-quick-actions.test.tsx
import { useEffect, useRef, useState } from 'react';
import { ALargeSmall, Accessibility, Captions, Check, Contrast, Ear, EyeOff, Palette, RotateCcw, SlidersHorizontal, Sparkles, Sun, Volume2, type LucideIcon } from 'lucide-react';
import { getDirection, t } from '@wayfinding/i18n';
import type { Language } from '@wayfinding/map-engine';
import './a11y-panel.css';
import { LanguageSwitch } from '../language/LanguageSwitch';
import { TEXT_SCALES, activeCount } from './settings-model';
import { CARD_IDS, COLOUR_PICKS, type CardId } from './cards-model';
import { a11yStore } from './a11y-store';
import { a11yStrings, type A11yStringKey } from './strings';
import { SECTIONS, type PanelContext } from './sections';
import { StateWords, Stepper, Switch, announce } from './controls';
import { CardArt } from './card-art';
import { SignLabel } from './AltText';

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

const CARDS: Record<CardId, { icon: LucideIcon; name: A11yStringKey; text: A11yStringKey }> = {
  wheelchair: { icon: Accessibility, name: 'cardWheelchair', text: 'cardWheelchairText' },
  pale: { icon: Contrast, name: 'cardPale', text: 'cardPaleText' },
  colours: { icon: Palette, name: 'cardColours', text: 'cardColoursText' },
  light: { icon: Sun, name: 'cardLight', text: 'cardLightText' },
  sight: { icon: EyeOff, name: 'cardSight', text: 'cardSightText' },
  hearing: { icon: Ear, name: 'cardHearing', text: 'cardHearingText' },
  simple: { icon: Sparkles, name: 'cardSimple', text: 'cardSimpleText' },
};
const PICK_NAMES = ['red', 'green', 'blue', 'all'] as const;

function Card({ id, ctx }: { id: CardId; ctx: PanelContext }) {
  const { language, cards, phone } = ctx; const x = a11yStrings[language];
  const on = cards.on.includes(id); const { icon: Icon } = CARDS[id];
  const name = x[CARDS[id].name]; const text = x[id === 'wheelchair' && phone ? 'cardWheelchairPhone' : CARDS[id].text];
  const root = useRef<HTMLDivElement>(null);
  const toggle = () => {
    a11yStore.toggleCard(id, phone); announce(`${name}: ${on ? x.off : x.on}`);
    // The wheelchair card shrinks the panel into the Low reach strip: the card just pressed stays in view.
    window.requestAnimationFrame(() => root.current?.scrollIntoView?.({ block: 'nearest' }));
  };
  return <div ref={root} className="qa-card" data-card={id} data-on={on}>
    <button type="button" className="qa-card-hit" aria-pressed={on} aria-labelledby={`qa-n-${id}`} aria-describedby={`qa-d-${id}`} onClick={toggle} />
    <CardArt id={id} language={language} phone={phone} />
    <span className="qa-card-name"><Icon className="qa-card-icon" aria-hidden="true" /><strong id={`qa-n-${id}`}><SignLabel text={name} /></strong><span className="qa-tick" aria-hidden="true">{on && <Check />}</span></span>
    <div className="qa-card-text">
      {id === 'colours' && on
        ? <><p id={`qa-d-${id}`}>{x.ask}</p><div className="qa-picks" role="radiogroup" aria-label={x.ask}>
          {COLOUR_PICKS.map((pick, i) => <button key={pick} type="button" role="radio" aria-checked={cards.pick === pick} aria-label={x[PICK_NAMES[i]]} onClick={() => { a11yStore.pickColour(pick); announce(`${name}: ${x[PICK_NAMES[i]]}`); }}><SignLabel text={x[PICK_NAMES[i]]} /></button>)}
        </div></>
        : <p id={`qa-d-${id}`}>{text}</p>}
    </div>
  </div>;
}

export default function QuickActionsPanel({ ctx, onLanguage, onClose, onResetAll, buttonRef }: { ctx: PanelContext; onLanguage?: (language: Language) => void; onClose: (returnFocus: boolean) => void; onResetAll: () => void; buttonRef: React.RefObject<HTMLElement | null> }) {
  const { language, settings, cards, set, captionsAllowed, voiceAllowed, audioSupported, voiceMissing } = ctx;
  const x = a11yStrings[language];
  const panel = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);
  // A lift rule without a setting of its own (a phone, or Low reach switched off by hand) is still an option that is on.
  const count = activeCount(settings) + (cards.on.includes('wheelchair') && !settings.lowReach ? 1 : 0);
  useEffect(() => {
    panel.current?.querySelector<HTMLElement>('.qa-done')?.focus({ preventScroll: true });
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
  const textSize = (level: number) => `${Math.round(TEXT_SCALES[level] * 100)}%`;
  return <StateWords.Provider value={{ on: x.on, off: x.off }}>
    <div className="qa-backdrop" aria-hidden="true" />
    <div ref={panel} id="a11y-panel" className="qa-panel" role="dialog" aria-modal="true" aria-labelledby="a11y-panel-title" dir={getDirection(language)} lang={language} data-testid="a11y-panel">
      <div id="a11y-live" className="sr-only" role="status" aria-live="polite" aria-atomic="true" data-testid="a11y-live" />
      <header className="qa-header">
        <h2 id="a11y-panel-title"><SignLabel text={x.title} /></h2>
        <button type="button" className="qa-reset" data-testid="a11y-reset" onClick={onResetAll} disabled={!count && !cards.on.length && ctx.zoom === 1}><RotateCcw aria-hidden="true" /><span className="qa-reset-label"><SignLabel text={x.resetAll} /></span></button>
        {onLanguage && <LanguageSwitch language={language} onChange={onLanguage} />}
        <button type="button" className="qa-done" onClick={() => onClose(true)}><SignLabel text={x.done} /></button>
      </header>
      <div className="qa-body">
        <p className="qa-lead">{x.lead}</p>
        <div className="qa-quick">
          <Stepper icon={ALargeSmall} label={x.textSize} value={settings.textSize} max={TEXT_SCALES.length - 1} format={textSize} lessLabel={`${x.textSize}: ${x.smaller}`} moreLabel={`${x.textSize}: ${x.larger}`} onChange={textSizeLevel => set({ textSize: textSizeLevel })} />
          {voiceAllowed && <Switch icon={Volume2} label={x.voice} hint={!audioSupported ? x.noVoice : voiceMissing ? t(language, 'noInstalledVoice') : undefined} checked={!settings.voiceMuted && audioSupported} disabled={!audioSupported} onChange={on => set({ voiceMuted: !on })} />}
          {captionsAllowed && <Switch icon={Captions} label={x.directions} checked={settings.captions} onChange={captions => set({ captions })} />}
        </div>
        <div className="qa-cards">
          {CARD_IDS.filter(id => id !== 'hearing' || captionsAllowed).map(id => <Card key={id} id={id} ctx={ctx} />)}
          <div className="qa-card" data-card="more" data-on={more}>
            <button type="button" className="qa-card-hit" aria-expanded={more} aria-controls="a11y-more" aria-labelledby="qa-n-more" aria-describedby="qa-d-more" onClick={() => setMore(value => !value)} />
            <CardArt id="more" language={language} />
            <span className="qa-card-name"><SlidersHorizontal className="qa-card-icon" aria-hidden="true" /><strong id="qa-n-more"><SignLabel text={x.more} /></strong></span>
            <div className="qa-card-text"><p id="qa-d-more">{x.moreText}</p></div>
          </div>
        </div>
        {more && <div id="a11y-more" className="qa-more">
          {sections.map(section => <section key={section.id} className="qa-section" aria-labelledby={`qa-h-${section.id}`} data-section={section.id}>
            <h3 id={`qa-h-${section.id}`}><section.icon aria-hidden="true" /><SignLabel text={x[section.title]} /></h3>
            {section.render(ctx, x)}
          </section>)}
          <div className="qa-footer">
            <p className="qa-note" data-testid="a11y-count">{count ? `${count} ${x.activeNote}` : x.noneActive}</p>
          </div>
        </div>}
      </div>
    </div>
  </StateWords.Provider>;
}
