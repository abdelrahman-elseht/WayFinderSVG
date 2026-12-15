'use client';
// Owns: the room pop-up card's markup (D035, mockup popup-option-a-v5): photo hero with name, code and floor over a scrim, close button, description
// with a 3-line More toggle (it also holds the route notes) beside the sign-language tile, the voice mute toggle on the hero, and the Start here / Go here row.
// Does not own: placement, scale and fades (popupModel.ts, ../map-render/RoomPopupDriver.tsx), focus and Escape (RoomPopup.tsx), the look (room-popup.css),
// the CMS preview card (../DestinationDetails.tsx, which also supplies the drawing crop used while a room has no photo).
// Photo slot: `content.image` (the CMS photo field) fills the hero; without one the hero shows the source-drawing crop. Nothing else changes when a real photo arrives.
import { useLayoutEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { Volume2, VolumeX, X } from 'lucide-react';
import { t } from '@wayfinding/i18n';
import { SourceThumbnail, type DestinationDetailsProps } from '../DestinationDetails';
import { isPlaceholderVideo } from '../RoomContentPresentation';
import { a11yStore, useA11y } from '../a11y/a11y-store';
import { SignLabel } from '../a11y/AltText';
import { POPUP } from './popupModel';

export type RoomPopupCardProps = Omit<DestinationDetailsProps, 'collapsed' | 'preview'> & {
  /** The body (everything under the hero): the render loop fades it in after the plate during the Follow morph. */
  bodyRef?: Ref<HTMLDivElement>;
  /** False when voice is turned off in the CMS: the mute toggle is then not shown. */
  voiceAllowed?: boolean;
};

/** Description clamped to three lines with a toggle; the toggle appears only when the text is really cut off. */
function Description({ text, language, notes, routeNote }: { text: string; language: DestinationDetailsProps['language']; notes: ReactNode; routeNote: boolean }) {
  const paragraph = useRef<HTMLParagraphElement>(null);
  const [open, setOpen] = useState(false);
  const [clipped, setClipped] = useState(false);
  useLayoutEffect(() => {
    const element = paragraph.current;
    if (!element || open) return;
    const measure = () => setClipped(element.scrollHeight > element.clientHeight + 1);
    // Reading scrollHeight here forces a full layout inside the tap that opens the card (about 20 ms at 3x CPU, D038). A ResizeObserver reports the
    // size right after the frame's own layout, so it is the first measurement; only without one (tests) is it read at once.
    if (typeof ResizeObserver === 'undefined') { measure(); return; }
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [text, open]);
  return <div className="rp-desc">
    <p ref={paragraph} id="room-popup-description" className="rp-desc-text" data-open={open ? '' : undefined}>{text}</p>
    {notes && (open ? <div className="rp-notes" id="room-popup-notes">{notes}</div> : routeNote && <p className="rp-note rp-note-hint">{t(language, 'routeNoteAvailable')}</p>)}
    {(clipped || open || notes) && <button type="button" className="rp-more" aria-expanded={open} aria-controls={notes ? 'room-popup-description room-popup-notes' : 'room-popup-description'} onClick={() => setOpen(value => !value)}>{t(language, open ? 'showLess' : 'showMore')}</button>}
  </div>;
}

export function RoomPopupCard({ room, content: raw, floor, language, audioSupported = true, voiceAllowed = true, onClose, onDestination, onStart, onSignLanguage, bodyRef }: RoomPopupCardProps) {
  // The same state as the header mute button and the accessibility panel (a11yStore.voiceMuted); the app mutes the speech service from it.
  const muted = useA11y(setting => setting.voiceMuted);
  const content = raw && isPlaceholderVideo(raw) ? { ...raw, signLanguageVideo: undefined } : raw;
  const rtl = language === 'ar';
  const alternate = rtl ? 'en' : 'ar';
  const text = content?.description[language] || t(language, 'descriptionUnavailable');
  // Only a room outline that is not source-confirmed carries a status line; a confirmed one needs no extra text.
  const status = room.geometryStatus === 'confirmed' ? null : t(language, room.polygon ? 'geometryCandidate' : 'geometryUnknown');
  const notes = room.navigationPartial || room.navigationNote || status ? <>
    {status && <p className="rp-note">{status}</p>}
    {room.navigationPartial && <p className="rp-note"><strong>{t(language, 'partialRoute')}</strong></p>}
    {room.navigationNote && <p className="rp-note">{room.navigationNote[language]}</p>}
    {room.navigationPartial && <p className="rp-note">{t(language, 'partialRouteNote')}</p>}
  </> : null;
  return <aside id="room-details" dir={rtl ? 'rtl' : 'ltr'} className="rp-card" aria-label={t(language, 'roomDetails')} data-testid="room-details">
    <div className="rp-hero" style={{ aspectRatio: `${POPUP.cardW} / ${POPUP.heroH}` }}>
      {content?.image ? <img className="rp-photo" src={content.image} alt={content.imageAlt[language]} /> : <SourceThumbnail room={room} floor={floor} language={language} hero={POPUP.cardW / POPUP.heroH} />}
      <button type="button" className="rp-round rp-close" aria-label={t(language, 'close')} onClick={onClose}><X size={20} strokeWidth={2.5} aria-hidden="true" /></button>
      {voiceAllowed && <button type="button" className="rp-round rp-mute" aria-label={t(language, muted ? 'unmuteVoice' : 'muteVoice')} aria-pressed={muted} disabled={!audioSupported} onClick={() => a11yStore.set({ voiceMuted: !muted })}>{muted ? <VolumeX size={20} strokeWidth={2.5} aria-hidden="true" /> : <Volume2 size={20} strokeWidth={2.5} aria-hidden="true" />}</button>}
      <div className="rp-over">
        <h2 className="rp-title"><SignLabel text={room.name[language]} language={language} /></h2>
        <p className="rp-meta"><bdi>{room.code}</bdi><span aria-hidden="true"> · </span>{floor.name[language]}</p>
      </div>
    </div>
    <div ref={bodyRef} className="rp-body">
      <p className="rp-sr" lang={alternate} dir={alternate === 'ar' ? 'rtl' : 'ltr'}>{room.name[alternate]}</p>
      <div className="rp-info" data-sign={content?.signLanguageVideo?.url ? '' : undefined}>
        <Description key={room.id} text={text} language={language} notes={notes} routeNote={!!(room.navigationPartial || room.navigationNote)} />
        {content?.signLanguageVideo?.url && <button type="button" className="rp-sign" aria-haspopup="dialog" aria-label={t(language, 'signLanguageDescription')} data-testid="sign-language-action" onClick={event => { event.currentTarget.focus(); onSignLanguage?.(); }}>
          <span className="rp-play" aria-hidden="true" /><span className="rp-sign-caption">{t(language, 'signLanguageShort')}</span>
        </button>}
      </div>
      <div className="rp-actions">
        <button type="button" className="rp-btn rp-start" onClick={onStart}><SignLabel text={t(language, 'setStart')} language={language} /></button>
        <button type="button" className="rp-btn rp-go" onClick={onDestination}><SignLabel text={t(language, 'setDestination')} language={language} /></button>
      </div>
    </div>
  </aside>;
}
