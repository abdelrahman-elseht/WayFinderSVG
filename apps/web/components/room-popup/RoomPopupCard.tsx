'use client';
// Owns: the room pop-up card's markup (D035): the picture across the top fading into the navy card (close button; the gallery's bars and play button),
// the identity row (round logo, name, code and floor, offers), the description with a 3-line More toggle (it also holds the route notes), the word-by-word
// speech highlight with tap-to-seek, one main "Go there" button (left out once the visitor has arrived at this place, D164) and a row of small actions under it: Listen (Pause / Continue while speaking), Sign
// language (only with a sign-language video, and there for the whole time the card speaks), Start again (while speaking or paused) and Start from there.
// Does not own: placement, scale and fades (popupModel.ts, ../map-render/RoomPopupDriver.tsx), focus and Escape (RoomPopup.tsx), the look (room-popup.css),
// the spoken text, word split and playback store (cardSpeech.ts), the speech engine (packages/audio), the CMS preview (../admin/studio/VisitorPreview.tsx renders this card),
// or the drawing crop used while a room has no photo (../DestinationDetails.tsx).
// Photo slot: the room's pictures and videos (CardGallery.tsx; `content.media`, else `content.image`) fill the hero; without one it shows the source-drawing
// crop, and without a drawing it is a short navy strip for the close button.
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useId, useSyncExternalStore, type MouseEvent, type ReactNode, type Ref } from 'react';
import { Hand, MapPin, Pause, Play, RotateCcw, Volume2, X } from 'lucide-react';
import { t } from '@wayfinding/i18n';
import { mediaList } from '@wayfinding/map-engine';
import { CardGallery } from './CardGallery';
import { GoButton } from './GoButton';
import { WayChoice, type WayChoiceProps } from './WayChoice';
import { pauseCardMedia } from './media-playback';
import { SourceThumbnail, type DestinationDetailsProps } from '../DestinationDetails';
import { isPlaceholderVideo } from '../RoomContentPresentation';
import { a11yStore, useA11y } from '../a11y/a11y-store';
import { SignLabel } from '../a11y/AltText';
import { roomName } from '../../lib/display-name';
import { isPointPlace } from '../../lib/places';
import { PointCard } from './PointCard';
import { closureWords } from '../closures/closure-text';
import '../closures/closures.css';
import { blockLabel, blockReason } from '../../lib/destination-block';
import { PlaceLogo } from '../PlaceLogo';
import { OfferMark } from '../offers/OfferMark';
import { POPUP } from './popupModel';
import { NO_CARD_SPEECH, buildCardSpeech, splitWords, type CardSpeech, type CardSpeechController, type CardSpeechState, type SpeechPart } from './cardSpeech';

export type RoomPopupCardProps = Omit<DestinationDetailsProps, 'collapsed' | 'preview'> & {
  /** The body (everything under the hero): the render loop fades it in after the plate during the Follow morph. */
  bodyRef?: Ref<HTMLDivElement>;
  /** False when voice is turned off in the CMS: there is then no Listen button. */
  voiceAllowed?: boolean;
  /** The speech store and commands (cardSpeech.ts, created by WayfindingApp). Without it the card shows plain text and no Listen button. */
  speech?: CardSpeechController;
  /** The route to this place is complete: "Go there" would only replay it, so the card leaves it out ("Play again" in the route card does that). */
  arrived?: boolean;
  /** The place is on another floor and the visitor has pressed "Go there": the button is the lift or escalator question (D167). */
  choice?: WayChoiceProps;
  /** D176: the card is the narrow screen's bottom sheet: the description shows only under More, and More stands on the floor line. */
  sheet?: boolean;
  /** At the end of the identity row (Low reach: the language switch). */
  headExtra?: ReactNode;
};
/** Back from the question returns the keyboard to "Go there". */
function useGoFocus(choosing: boolean) {
  const card = useRef<HTMLElement>(null); const was = useRef(choosing);
  useLayoutEffect(() => {
    if (was.current && !choosing && (document.activeElement === document.body || card.current?.contains(document.activeElement))) card.current?.querySelector<HTMLElement>('.rp-go:not(:disabled)')?.focus({ preventScroll: true });
    was.current = choosing;
  }, [choosing]);
  return card;
}

/** Words of one speech part as spans (whole words, trailing whitespace inside). `spoken` is the highlight state, only meaningful while playing or paused. */
const Word = memo(function Word({ start, text, spoken, current }: { start: number; text: string; spoken: boolean | undefined; current: boolean }) {
  return <span className="rp-word" data-testid="tts-word" data-start={start} data-spoken={spoken === undefined ? undefined : String(spoken)} data-current={current ? '' : undefined}>{text}</span>;
});

/** The index (in `words`) of the word being spoken in this part, or -1 before it / -2 when this text is neither playing nor paused. Primitive, so a part re-renders only when its own word changes. */
function useCurrentWord(speech: CardSpeechController, model: CardSpeech, part: SpeechPart, words: ReturnType<typeof splitWords>): number {
  return useSyncExternalStore(speech.subscribe, () => {
    const state = speech.getState();
    if (state.state === 'stopped' || state.text !== model.text) return -2;
    if (state.charIndex < part.start) return -1;
    if (state.charIndex >= part.start + part.text.length) return words.length; // past this part: every word is spoken, none is current
    let found = -1;
    for (let index = 0; index < words.length; index += 1) if (words[index].start <= state.charIndex) found = index; else break;
    return found;
  }, () => -2);
}

/** A part's text as highlightable words. Their text concatenates to exactly the spoken part; a screen reader still reads one normal run of text. */
function Words({ speech, model, part }: { speech: CardSpeechController; model: CardSpeech; part: SpeechPart }) {
  const words = useMemo(() => splitWords(part), [part]);
  const current = useCurrentWord(speech, model, part, words);
  return <>{words.map((word, index) => <Word key={word.start} start={word.start} text={word.text} spoken={current === -2 ? undefined : index <= current} current={index === current} />)}</>;
}

/** Opens More as soon as speech starts when there is hidden text (the card grows upward from above its place: opening it later would throw the highlighted word up the screen), and keeps the spoken word inside the scrolling body. Renders nothing. */
function FollowSpeech({ speech, model, paragraph, open, dismissed, hasNotes, clipped, onOpen }: { speech: CardSpeechController; model: CardSpeech; paragraph: React.RefObject<HTMLParagraphElement | null>; open: boolean; dismissed: React.MutableRefObject<boolean>; hasNotes: boolean; clipped: boolean; onOpen: () => void }) {
  const charIndex = useSyncExternalStore(speech.subscribe, () => { const state = speech.getState(); return state.state !== 'stopped' && state.text === model.text ? state.charIndex : -1; }, () => -1);
  useEffect(() => {
    if (charIndex < 0) { dismissed.current = false; return; }
    const root = paragraph.current?.closest('.rp-desc');
    if (!open) {
      if (dismissed.current) return;
      if (hasNotes || clipped) { onOpen(); return; }
      // Layout is read only now, while a word of the description is being spoken (never when the card opens, D038).
      const box = paragraph.current;
      const word = box?.querySelector<HTMLElement>('[data-current]');
      if (box && word && word.getBoundingClientRect().bottom > box.getBoundingClientRect().bottom + 1) onOpen();
      return;
    }
    const body = root?.closest<HTMLElement>('.rp-scroll');
    const word = root?.querySelector<HTMLElement>('[data-current]');
    if (body && word) {
      const view = body.getBoundingClientRect(); const rect = word.getBoundingClientRect();
      if (rect.height && rect.bottom > view.bottom) body.scrollTop += rect.bottom - view.bottom + 4;
      else if (rect.height && rect.top < view.top) body.scrollTop -= view.top - rect.top + 4;
    }
  }, [charIndex, open, hasNotes, clipped, onOpen, paragraph, dismissed]);
  return null;
}

/** Description clamped to three lines with a toggle; the toggle appears only when the text is really cut off. */
function Description({ model, language, routeNote, speech, seekable, onSeek, open, setOpen, sheet, dismissed }: { model: CardSpeech; language: DestinationDetailsProps['language']; routeNote: boolean; speech: CardSpeechController; seekable: boolean; onSeek: (offset: number) => void; open: boolean; setOpen: (open: boolean) => void; /** The card's own floor line has the toggle, and closed shows no text. */ sheet: boolean; /** Set by a press of Less. */ dismissed: React.MutableRefObject<boolean> }) {
  const paragraph = useRef<HTMLParagraphElement>(null);
  const [clipped, setClipped] = useState(false);
  const text = model.description.text;
  const notes = model.notes;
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
  const openFromSpeech = useMemo(() => () => setOpen(true), [setOpen]);
  // One delegated handler for every word: tap a word and speech restarts from it (cardSpeech: char offset of the word in the spoken text).
  const seek = (event: MouseEvent<HTMLElement>) => {
    if (!seekable) return;
    const word = (event.target as HTMLElement).closest<HTMLElement>('[data-start]');
    if (word) onSeek(Number(word.dataset.start));
  };
  return <div className="rp-desc">
    <p ref={paragraph} id="room-popup-description" className="rp-desc-text" data-open={open ? '' : undefined} data-seekable={seekable ? '' : undefined} onClick={seek}><span className="rp-flow"><Words speech={speech} model={model} part={model.description} /></span></p>
    {notes.length > 0 && (open
      ? <div className="rp-notes" id="room-popup-notes" data-seekable={seekable ? '' : undefined} onClick={seek}>{notes.map(part => <p className="rp-note" key={part.id}>{part.id === 'partialRoute' ? <strong><Words speech={speech} model={model} part={part} /></strong> : <Words speech={speech} model={model} part={part} />}</p>)}</div>
      : routeNote && <p className="rp-note rp-note-hint">{t(language, 'routeNoteAvailable')}</p>)}
    {/* Hidden while open, its words drawn by CSS only when the popup measures the closed height (RoomPopup.tsx). */}
    {open && notes.length > 0 && routeNote && <p className="rp-note rp-hint-kept" hidden data-hint={t(language, 'routeNoteAvailable')} />}
    {!sheet && (clipped || open || notes.length > 0) && <button type="button" className="rp-more" aria-expanded={open} aria-controls={notes.length ? 'room-popup-description room-popup-notes' : 'room-popup-description'} onClick={() => { if (open) dismissed.current = true; setOpen(!open); }}>{t(language, open ? 'showLess' : 'showMore')}</button>}
    <FollowSpeech speech={speech} model={model} paragraph={paragraph} open={open} dismissed={dismissed} hasNotes={notes.length > 0} clipped={sheet || clipped} onOpen={openFromSpeech} />
  </div>;
}

/**
 * The row under the main button: equal actions, icon above label. The first is Listen, and Pause or Continue while the card's text is being spoken or
 * is paused (one element whatever it says, so focus stays on it). Sign language never leaves: a deaf visitor can open it while the card speaks.
 * Start again is one slot more while speaking or paused.
 */
function ActionRow({ model, language, speech, status, listen, sign, onStart }: {
  model: CardSpeech; language: DestinationDetailsProps['language']; speech: CardSpeechController; status: CardSpeechState['state'];
  /** Absent: voice is off in the CMS (or there is no speech wiring). */
  listen?: { disabled: boolean; hint?: string; speak: (offset: number) => void };
  sign?: () => void; onStart?: () => void;
}) {
  const hintId = useId();
  const first = useRef<HTMLButtonElement>(null);
  const againFocused = useRef(false);
  const active = !!listen && status !== 'stopped';
  // Speech that ends takes Start again away: focus on it goes to Listen, not to the page.
  useLayoutEffect(() => { if (!active && againFocused.current) { againFocused.current = false; first.current?.focus({ preventScroll: true }); } }, [active]);
  const playing = active && status === 'playing';
  const label = t(language, playing ? 'ttsPause' : active ? 'ttsContinue' : 'listen');
  const kept = () => status === 'stopped' ? 0 : Math.max(0, speech.getState().charIndex);
  return <div className="rp-row" role="group" aria-label={t(language, 'cardActions')}>
    {listen && <button key="listen" ref={first} type="button" className="rp-act" data-testid="tts-toggle" data-action={playing ? 'pause' : 'play'} data-on={active ? '' : undefined} title={listen.hint} aria-describedby={listen.hint ? hintId : undefined} disabled={listen.disabled} onClick={() => { if (playing) speech.pause(); else listen.speak(kept()); }}>
      {playing ? <Pause aria-hidden="true" /> : active ? <Play aria-hidden="true" /> : <Volume2 aria-hidden="true" />}<span><SignLabel text={label} language={language} /></span>
    </button>}
    {listen?.hint && <span className="rp-sr" id={hintId}>{listen.hint}</span>}
    {sign && <button key="sign" type="button" className="rp-act" data-testid="sign-language-action" aria-haspopup="dialog" aria-label={t(language, 'signLanguageDescription')}
      onClick={event => { event.currentTarget.focus(); pauseCardMedia(); sign(); }}>
      <Hand aria-hidden="true" /><span><SignLabel text={t(language, 'signLanguageShort')} language={language} /></span>
    </button>}
    {active && <button key="again" type="button" className="rp-act" data-testid="tts-restart"
      onFocus={() => { againFocused.current = true; }} onBlur={event => { if (event.relatedTarget) againFocused.current = false; }}
      onClick={() => listen!.speak(0)}>
      <RotateCcw aria-hidden="true" /><span><SignLabel text={t(language, 'startAgain')} language={language} /></span>
    </button>}
    <button key="start" type="button" className="rp-act rp-start" onClick={onStart}><MapPin aria-hidden="true" /><span><SignLabel text={t(language, 'setStart')} language={language} /></span></button>
  </div>;
}

/** The card of the selected place: a room's, or the small card of a point without a block. */
export function RoomPopupCard(props: RoomPopupCardProps) {
  const { room, floor, language, onClose, onStart, onDestination, bodyRef } = props;
  return isPointPlace(room) ? <PointCard place={room} floor={floor} language={language} onClose={onClose} onStart={onStart} onDestination={onDestination} closureNote={props.closureNote} hasSimilar={props.hasSimilar} arrived={props.arrived} choice={props.choice} headExtra={props.headExtra} bodyRef={bodyRef} /> : <RoomCard {...props} />;
}

function RoomCard({ room, content: raw, floor, language, audioSupported = true, voiceMissing = false, voiceAllowed = true, onClose, onDestination, onStart, onSignLanguage, closureNote, hasSimilar, bodyRef, speech: speechProp, arrived, choice, headExtra, sheet = false }: RoomPopupCardProps) {
  const card = useGoFocus(!!choice);
  // More, for the room it was pressed on: another room opens closed. `dismissed`: Less pressed during speech, so it does not re-open until the next playback.
  const [openFor, setOpenFor] = useState<string | null>(null);
  const more = openFor === room.id;
  const setMore = useCallback((next: boolean) => setOpenFor(next ? room.id : null), [room.id]);
  useEffect(() => () => setOpenFor(null), [room.id]);
  const dismissed = useRef(false);
  // The same state as the header mute button and the accessibility panel (a11yStore.voiceMuted); the app mutes the speech service from it.
  const muted = useA11y(setting => setting.voiceMuted);
  const content = raw && isPlaceholderVideo(raw) ? { ...raw, signLanguageVideo: undefined } : raw;
  const rtl = language === 'ar';
  const alternate = rtl ? 'en' : 'ar';
  // Spoken text, description and notes come from one model (cardSpeech.ts): the highlighted words are exactly the spoken words.
  const model = useMemo(() => buildCardSpeech(room, content, language), [room, content?.description, language]); // eslint-disable-line react-hooks/exhaustive-deps
  const speech = speechProp ?? NO_CARD_SPEECH;
  // A pause (like the highlight) belongs to its own text: another room, language or description starts from the beginning.
  const status = useSyncExternalStore(speech.subscribe, (): CardSpeechState['state'] => { const state = speech.getState(); return state.text === model.text ? state.state : 'stopped'; }, (): CardSpeechState['state'] => 'stopped');
  // Tap-to-seek does nothing when voice is muted, unsupported or switched off in the CMS (no errors, no sound). Listen also unmutes.
  const canSpeak = !!speechProp && voiceAllowed && audioSupported && !voiceMissing;
  const seekable = canSpeak && !muted;
  const speakFrom = (offset: number) => { if (seekable) speech.speak(model.text, language, offset); };
  const listen = (offset: number) => { if (!canSpeak) return; if (muted) a11yStore.set({ voiceMuted: false }); speech.speak(model.text, language, offset); };
  const blocked = blockLabel(room, language); const reason = blockReason(room, language);
  // A shop with a logo shows it in a circle at the start of the identity row; without one, or when its file does not load, the row starts with the name.
  const [brokenLogo, setBrokenLogo] = useState<string | null>(null);
  const logo = room.place?.logo ?? null;
  const profile = !!logo && logo !== brokenLogo;
  const media = mediaList(content?.media, content?.image, content?.imageAlt);
  const drawing = floor.mapAsset ? <SourceThumbnail room={room} floor={floor} language={language} hero={POPUP.cardW / POPUP.heroH} /> : null;
  return <aside ref={card} data-choosing={choice ? '' : undefined} data-more={sheet && more && !choice ? '' : undefined} id="room-details" dir={rtl ? 'rtl' : 'ltr'} className="rp-card" aria-label={t(language, 'roomDetails')} data-testid="room-details" data-tts-state={status}>
    <div className="rp-hero" data-empty={!media.length && !drawing ? '' : undefined} style={{ aspectRatio: media.length || drawing ? `${POPUP.cardW} / ${POPUP.heroH}` : undefined }}>
      {media.length
        ? <CardGallery key={room.id} items={media} language={language} alt={content?.imageAlt[language] || roomName(room, language)} speech={speech} muted={muted} fallback={drawing} />
        : drawing}
      <button type="button" className="rp-round rp-close" aria-label={t(language, 'close')} onClick={onClose}><X size={20} strokeWidth={2.5} aria-hidden="true" /></button>
    </div>
    {/* Right before the body: RoomPopupDriver.tsx fades the two together. It stays while the text below scrolls (place-logo.css). */}
    <div className="rp-head">
      {profile && <PlaceLogo room={room} className="rp-logo" eager onFail={() => setBrokenLogo(logo)} />}
      <div className="rp-id">
        {blocked && <p className="rp-mark"><span className="place-mark" data-testid="room-block-mark">{blocked}</span></p>}
        <h2 className="rp-title"><SignLabel text={roomName(room, language)} language={language} /></h2>
        <p className="rp-meta"><bdi>{room.code}</bdi><span aria-hidden="true"> · </span>{floor.name[language]}
          {sheet && !choice && (!!model.description.text || model.notes.length > 0) && <><span aria-hidden="true"> · </span><button type="button" className="rp-more rp-sheet-more" aria-expanded={more} aria-controls={model.notes.length ? 'room-popup-description room-popup-notes' : 'room-popup-description'} onClick={() => { if (more) dismissed.current = true; setMore(!more); }}>{t(language, more ? 'showLess' : 'showMore')}</button></>}
        </p>
      </div>
      <OfferMark roomId={room.id} />
      {headExtra}
    </div>
    <div ref={bodyRef} className="rp-body">
      <div className="rp-scroll">
        <p className="rp-sr" lang={alternate} dir={alternate === 'ar' ? 'rtl' : 'ltr'}>{roomName(room, alternate)}</p>
        <Description key={room.id} model={model} language={language} routeNote={!!(room.navigationPartial || room.navigationNote)} speech={speech} seekable={seekable} onSeek={speakFrom} open={more} setOpen={setMore} sheet={sheet} dismissed={dismissed} />
        {closureNote && !blocked && <p className="rp-closure" role="status" data-testid="room-closure">{closureNote}</p>}
        {reason && <p className="rp-reason" data-testid="room-block-reason">{reason}</p>}
      </div>
      <div className="rp-actions">
        {choice ? <WayChoice language={language} {...choice} /> : !arrived && <GoButton disabled={!!blocked} onClick={onDestination}><SignLabel text={blocked || (closureNote && hasSimilar ? closureWords(language).seeSimilar : t(language, 'setDestination'))} language={language} /></GoButton>}
        <ActionRow model={model} language={language} speech={speech} status={status} onStart={onStart}
          listen={speechProp && voiceAllowed ? { disabled: !canSpeak, hint: voiceMissing ? t(language, 'noInstalledVoice') : undefined, speak: listen } : undefined}
          sign={content?.signLanguageVideo?.url ? () => onSignLanguage?.() : undefined} />
      </div>
    </div>
  </aside>;
}
