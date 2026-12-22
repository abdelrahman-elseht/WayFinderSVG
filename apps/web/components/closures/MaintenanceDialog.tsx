'use client';
// Owns: the message when closures cut a place off, with up to three similar places to go to instead (T804, S12), and the message to a visitor whose
// running route has just been closed (rule 10), with the new route when there is one. One dialog, also in Low reach (its strip) and by keyboard.
// Does not own: whether a closure applies (lib/closure-status.ts), which places are similar (lib/similar-places.ts) or speech (WayfindingApp.tsx).
import { useRef } from 'react';
import { ArrowUpRight, Construction, X } from 'lucide-react';
import { getDirection } from '@wayfinding/i18n';
import type { Language } from '@wayfinding/map-engine';
import { useDialogFocus } from '../useDialogFocus';
import { closureWords } from './closure-text';
import './closures.css';

export interface OfferedPlace { id: string; name: string; where: string }
export function MaintenanceDialog({ language, title, message, places, onChoose, onNewRoute, onClose }: {
  language: Language; /** The place the visitor asked for. */ title: string; message: string;
  /** null while they are being looked for; none means the message alone. */ places: readonly OfferedPlace[] | null; onChoose: (id: string) => void;
  /** Given when the interrupted route has another way: then that is offered, not other places. */ onNewRoute?: () => void; onClose: () => void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const x = closureWords(language);
  useDialogFocus(closeRef, onClose);
  return <div className="transition-choice-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="transition-choice-dialog closure-dialog" role="dialog" aria-modal="true" aria-labelledby="closure-title" aria-describedby="closure-message" dir={getDirection(language)} data-testid="closure-dialog" onMouseDown={event => event.stopPropagation()}>
      <header className="transition-choice-header">
        <div>
          <h2 id="closure-title">{title}</h2>
          <p id="closure-message" className="closure-message"><Construction aria-hidden="true" /><span>{message}</span></p>
        </div>
        <button ref={closeRef} type="button" className="icon-button" onClick={onClose} aria-label={x.close}><X size={20} /></button>
      </header>
      {onNewRoute ? <button type="button" className="closure-new-route" data-testid="closure-new-route" onClick={onNewRoute}>{x.newRoute}</button> : <>
        {(places === null || !!places.length) && <p className="closure-offer" role="status">{places === null ? x.looking : x.instead}</p>}
        {!!places?.length && <ul className="closure-places">{places.map(place => <li key={place.id}><button type="button" className="transition-choice-option closure-place" data-testid="closure-place" onClick={() => onChoose(place.id)}>
          <span className="transition-choice-copy"><strong>{place.name}</strong><small>{place.where}</small></span><ArrowUpRight aria-hidden="true" />
        </button></li>)}</ul>}
      </>}
      <button type="button" className="text-button transition-choice-cancel" onClick={onClose}>{x.cancel}</button>
    </section>
  </div>;
}
