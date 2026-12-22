'use client';
// Owns: the room pop-up card's markup (D035, mockup popup-option-a-v5): photo hero with name, code and floor over a scrim (a shop with a logo: a profile header below
// the photo instead, the round logo on its edge and the name beside it), close button, description
// with a 3-line More toggle (it also holds the route notes) beside the sign-language tile, the voice mute toggle on the hero, the Rewind / Pause-Play
// buttons, the word-by-word speech highlight with tap-to-seek (F2, F4), and the Start here (20%) / Go here (80%) row (F3).
// Does not own: placement, scale and fades (popupModel.ts, ../map-render/RoomPopupDriver.tsx), focus and Escape (RoomPopup.tsx), the look (room-popup.css),
// the spoken text, word split and playback store (cardSpeech.ts), the speech engine (packages/audio), the CMS preview card (../DestinationDetails.tsx,
// which also supplies the drawing crop used while a room has no photo).
// Photo slot: `content.image` (the CMS photo field) fills the hero; without one the hero shows the source-drawing crop. Nothing else changes when a real photo arrives.
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, useId, useSyncExternalStore, type MouseEvent, type Ref } from 'react';
import { Pause, Play, RotateCcw, Volume2, VolumeX, X } from 'lucide-react';
import { t } from '@wayfinding/i18n';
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
import { NO_CARD_SPEECH, buildCardSpeech, rewindTarget, splitWords, type CardSpeech, type CardSpeechController, type CardSpeechState, type SpeechPart } from './cardSpeech';

export type RoomPopupCardProps = Omit<DestinationDetailsProps, 'collapsed' | 'preview'> & {
  /** The body (everything under the hero): the render loop fades it in after the plate during the Follow morph. */
  bodyRef?: Ref<HTMLDivElement>;
  /** False when voice is turned off in the CMS: the mute toggle is then not shown. */
  voiceAllowed?: boolean;
  /** The speech store and commands (cardSpeech.ts, created by WayfindingApp). Without it the card shows plain text and no Rewind / Pause buttons. */
  speech?: CardSpeechController;
};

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

/** Opens More when speech reaches text that is still hidden (a word cut by the 3-line clamp, or a note), and keeps the spoken word inside the scrolling body. Renders nothing. */
function FollowSpeech({ speech, model, paragraph, open, dismissed, hasNotes, onOpen }: { speech: CardSpeechController; model: CardSpeech; paragraph: React.RefObject<HTMLParagraphElement | null>; open: boolean; dismissed: React.MutableRefObject<boolean>; hasNotes: boolean; onOpen: () => void }) {
  const charIndex = useSyncExternalStore(speech.subscribe, () => { const state = speech.getState(); return state.state !== 'stopped' && state.text === model.text ? state.charIndex : -1; }, () => -1);
  const noteStart = model.notes[0]?.start ?? Infinity;
  useEffect(() => {
    if (charIndex < 0) { dismissed.current = false; return; }
    const root = paragraph.current?.closest('.rp-desc');
    if (!open) {
      if (dismissed.current) return;
      if (hasNotes && charIndex >= noteStart) { onOpen(); return; }
      // Layout is read only now, while a word of the description is being spoken (never when the card opens, D038).
      const box = paragraph.current;
      const word = box?.querySelector<HTMLElement>('[data-current]');
      if (box && word && word.getBoundingClientRect().bottom > box.getBoundingClientRect().bottom + 1) onOpen();
      return;
    }
    const body = root?.closest<HTMLElement>('.rp-body');
    const word = root?.querySelector<HTMLElement>('[data-current]');
    if (body && word) {
      const view = body.getBoundingClientRect(); const rect = word.getBoundingClientRect();
      if (rect.height && rect.bottom > view.bottom) body.scrollTop += rect.bottom - view.bottom + 4;
      else if (rect.height && rect.top < view.top) body.scrollTop -= view.top - rect.top + 4;
    }
  }, [charIndex, open, hasNotes, noteStart, onOpen, paragraph, dismissed]);
  return null;
}

/** Description clamped to three lines with a toggle; the toggle appears only when the text is really cut off. */
function Description({ model, language, routeNote, speech, seekable, onSeek }: { model: CardSpeech; language: DestinationDetailsProps['language']; routeNote: boolean; speech: CardSpeechController; seekable: boolean; onSeek: (offset: number) => void }) {
  const paragraph = useRef<HTMLParagraphElement>(null);
  const [open, setOpen] = useState(false);
  const [clipped, setClipped] = useState(false);
  const dismissed = useRef(false); // the visitor pressed Less during speech: do not re-open until the next playback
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
  const openFromSpeech = useMemo(() => () => setOpen(true), []);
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
    {(clipped || open || notes.length > 0) && <button type="button" className="rp-more" aria-expanded={open} aria-controls={notes.length ? 'room-popup-description room-popup-notes' : 'room-popup-description'} onClick={() => { if (open) dismissed.current = true; setOpen(value => !value); }}>{t(language, open ? 'showLess' : 'showMore')}</button>}
    <FollowSpeech speech={speech} model={model} paragraph={paragraph} open={open} dismissed={dismissed} hasNotes={notes.length > 0} onOpen={openFromSpeech} />
  </div>;
}

/** Rewind and Pause / Play. Rewind jumps to the start of the PREVIOUS sentence (the first sentence, or a stopped card, restarts from the beginning); Pause keeps the word and its highlight, and Play continues from that word. */
function SpeechControls({ model, language, speech, status, disabled, hint, onSpeak }: { model: CardSpeech; language: DestinationDetailsProps['language']; speech: CardSpeechController; status: CardSpeechState['state']; disabled: boolean; hint?: string; onSpeak: (offset: number) => void }) {
  const hintId = useId();
  const kept = () => status === 'stopped' ? -1 : speech.getState().charIndex;
  const playing = status === 'playing';
  return <div className="rp-tts" role="group" aria-label={t(language, 'ttsControls')}>
    {hint && <span className="sr-only" id={hintId}>{hint}</span>}
    <button type="button" className="rp-tts-btn" data-testid="tts-rewind" title={hint} aria-describedby={hint ? hintId : undefined} aria-label={t(language, 'ttsRewind')} disabled={disabled} onClick={() => onSpeak(rewindTarget(model.sentenceStarts, kept()))}><RotateCcw size={20} strokeWidth={2.5} aria-hidden="true" /></button>
    <button type="button" className="rp-tts-btn" data-testid="tts-toggle" title={hint} aria-describedby={hint ? hintId : undefined} data-action={playing ? 'pause' : 'play'} aria-label={t(language, playing ? 'ttsPause' : status === 'paused' ? 'ttsContinue' : 'ttsPlay')} disabled={disabled} onClick={() => { if (playing) speech.pause(); else onSpeak(Math.max(0, kept())); }}>{playing ? <Pause size={20} strokeWidth={2.5} aria-hidden="true" /> : <Play size={20} strokeWidth={2.5} aria-hidden="true" />}</button>
  </div>;
}

/** The card of the selected place: a room's, or the small card of a point without a block. */
export function RoomPopupCard(props: RoomPopupCardProps) {
  const { room, floor, language, onClose, onStart, onDestination, bodyRef } = props;
  return isPointPlace(room) ? <PointCard place={room} floor={floor} language={language} onClose={onClose} onStart={onStart} onDestination={onDestination} closureNote={props.closureNote} hasSimilar={props.hasSimilar} bodyRef={bodyRef} /> : <RoomCard {...props} />;
}

function RoomCard({ room, content: raw, floor, language, audioSupported = true, voiceMissing = false, voiceAllowed = true, onClose, onDestination, onStart, onSignLanguage, closureNote, hasSimilar, bodyRef, speech: speechProp }: RoomPopupCardProps) {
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
  // Tap-to-seek and the buttons do nothing when voice is muted, unsupported or switched off in the CMS (no errors, no sound).
  const speechUsable = !!speechProp && voiceAllowed && audioSupported && !voiceMissing && !muted;
  const speakFrom = (offset: number) => { if (speechUsable) speech.speak(model.text, language, offset); };
  const blocked = blockLabel(room, language); const reason = blockReason(room, language);
  // A shop with a logo gets a profile header: the round logo on the photo's edge, the name beside it on the white body. Without one, or when its
  // file does not load, the name stands on the photo. One heading either way.
  const [brokenLogo, setBrokenLogo] = useState<string | null>(null);
  const logo = room.place?.logo ?? null;
  const profile = !!logo && logo !== brokenLogo;
  const offer = <OfferMark roomId={room.id} />;
  const identity = <div className={profile ? 'rp-id' : undefined}>{blocked && <p className="rp-mark"><span className="place-mark" data-testid="room-block-mark">{blocked}</span></p>}
        <h2 className="rp-title"><SignLabel text={roomName(room, language)} language={language} /></h2>
        <p className="rp-meta"><bdi>{room.code}</bdi><span aria-hidden="true"> · </span>{floor.name[language]}{!profile && offer}</p>{profile && offer}</div>;
  return <aside id="room-details" dir={rtl ? 'rtl' : 'ltr'} className="rp-card" aria-label={t(language, 'roomDetails')} data-testid="room-details" data-tts-state={status}>
    <div className="rp-hero" style={{ aspectRatio: `${POPUP.cardW} / ${POPUP.heroH}` }}>
      {content?.image ? <img className="rp-photo" src={content.image} alt={content.imageAlt[language]} decoding="async" /> : <SourceThumbnail room={room} floor={floor} language={language} hero={POPUP.cardW / POPUP.heroH} />}
      <button type="button" className="rp-round rp-close" aria-label={t(language, 'close')} onClick={onClose}><X size={20} strokeWidth={2.5} aria-hidden="true" /></button>
      {voiceAllowed && <button type="button" className="rp-round rp-mute" aria-label={t(language, muted ? 'unmuteVoice' : 'muteVoice')} aria-pressed={muted} disabled={!audioSupported} onClick={() => a11yStore.set({ voiceMuted: !muted })}>{muted ? <VolumeX size={20} strokeWidth={2.5} aria-hidden="true" /> : <Volume2 size={20} strokeWidth={2.5} aria-hidden="true" />}</button>}
      {speechProp && voiceAllowed && <SpeechControls model={model} language={language} speech={speech} status={status} disabled={!speechUsable} hint={voiceMissing ? t(language, 'noInstalledVoice') : undefined} onSpeak={speakFrom} />}
      {!profile && <div className="rp-over">
        {identity}
      </div>}
    </div>
    {/* Right before the body: RoomPopupDriver.tsx fades the two together. It stays while the body scrolls (place-logo.css). */}
    {profile && <div className="rp-head">
      <PlaceLogo room={room} className="rp-logo" eager onFail={() => setBrokenLogo(logo)} />
      {identity}
    </div>}
    <div ref={bodyRef} className="rp-body">
      <p className="rp-sr" lang={alternate} dir={alternate === 'ar' ? 'rtl' : 'ltr'}>{roomName(room, alternate)}</p>
      <div className="rp-info" data-sign={content?.signLanguageVideo?.url ? '' : undefined}>
        <Description key={room.id} model={model} language={language} routeNote={!!(room.navigationPartial || room.navigationNote)} speech={speech} seekable={speechUsable} onSeek={speakFrom} />
        {content?.signLanguageVideo?.url && <button type="button" className="rp-sign" aria-haspopup="dialog" aria-label={t(language, 'signLanguageDescription')} data-testid="sign-language-action" onClick={event => { event.currentTarget.focus(); onSignLanguage?.(); }}>
          <span className="rp-play" aria-hidden="true" /><span className="rp-sign-caption">{t(language, 'signLanguageShort')}</span>
        </button>}
      </div>
      {closureNote && !blocked && <p className="rp-closure" role="status" data-testid="room-closure">{closureNote}</p>}
      {reason && <p className="rp-reason" data-testid="room-block-reason">{reason}</p>}
      <div className="rp-actions">
        <button type="button" className="rp-btn rp-start" onClick={onStart}><SignLabel text={t(language, 'setStart')} language={language} /></button>
        <button type="button" className="rp-btn rp-go" disabled={!!blocked} onClick={onDestination}><SignLabel text={blocked || (closureNote && hasSimilar ? closureWords(language).seeSimilar : t(language, 'setDestination'))} language={language} /></button>
      </div>
    </div>
  </aside>;
}
