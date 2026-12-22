// Owns: the single source of truth for what the room card says aloud and what it highlights while it speaks (F4/F5): the speech text built from
// the room name, code, description and the notes that sit under "More", the char offset of every part inside that text, the word split used
// for the highlight spans, sentence starts (Rewind) and the small external store that tracks playback state and the current char index.
// Does not own: the speech engine and its boundary/estimate events (packages/audio), the card markup (RoomPopupCard.tsx), the mute state
// (a11yStore.voiceMuted, applied to the service by WayfindingApp), or the guard that keeps card speech off while a route plays (WayfindingApp.tsx).
// Pure and SSR safe: no window access. Tests: tests/unit/card-speech.test.ts, tests/integration/room-popup-tts.test.tsx
import type { Language, Room, RoomContent } from '@wayfinding/map-engine';
import type { TTSService } from '@wayfinding/audio';
import { t } from '@wayfinding/i18n';
import { roomName } from '../../lib/display-name';
import { blockLabel, blockReason } from '../../lib/destination-block';

export type SpeechPartId = 'name' | 'code' | 'availability' | 'description' | 'status' | 'partialRoute' | 'routeNote' | 'partialNote';
/** One piece of the spoken text. `start` is its offset in `CardSpeech.text`, so `text.slice(start, start + part.text.length) === part.text`. */
export interface SpeechPart { id: SpeechPartId; text: string; start: number }
/** One highlightable word: `text` includes its trailing whitespace so a part's words concatenate to the part exactly (Arabic words stay whole). */
export interface SpeechWord { start: number; text: string }
export interface CardSpeech {
  /** Exactly what is handed to the speech service. */
  text: string;
  description: SpeechPart;
  /** The notes revealed by "More", in display order; empty when the room has none. */
  notes: SpeechPart[];
  /** Offsets where a sentence of `text` begins (always starts with 0). */
  sentenceStarts: number[];
}

const TERMINAL = /[.!?؟۔…]["')\]»”’]*$/;
const SENTENCE_END = /[.!?؟۔…]+["')\]»”’]*\s+/g;

/** Notes in the order the card shows them under More: outline status, partial-route title, the room's own note, the partial-route explanation. */
export function noteParts(room: Room, language: Language): { id: SpeechPartId; text: string }[] {
  const parts: { id: SpeechPartId; text: string }[] = [];
  // Only a room outline that is not source-confirmed carries a status line; a confirmed one needs no extra text.
  if (room.geometryStatus !== 'confirmed') parts.push({ id: 'status', text: t(language, room.polygon ? 'geometryCandidate' : 'geometryUnknown') });
  if (room.navigationPartial) parts.push({ id: 'partialRoute', text: t(language, 'partialRoute') });
  if (room.navigationNote?.[language]) parts.push({ id: 'routeNote', text: room.navigationNote[language] });
  if (room.navigationPartial) parts.push({ id: 'partialNote', text: t(language, 'partialRouteNote') });
  return parts;
}

/** Builds the spoken text once; the card renders its description and notes from the same parts, so spans and speech cannot drift apart. */
export function buildCardSpeech(room: Room, content: Pick<RoomContent, 'description'> | null | undefined, language: Language): CardSpeech {
  const raw: { id: SpeechPartId; text: string }[] = [
    { id: 'name', text: roomName(room, language) },
    { id: 'code', text: room.code },
    { id: 'availability', text: blockReason(room, language) || blockLabel(room, language) },
    // A shop without a description says nothing about it; a drawing room says that none is verified yet.
    { id: 'description', text: content?.description[language] || (room.place ? '' : t(language, 'descriptionUnavailable')) },
    ...noteParts(room, language),
  ];
  let text = '';
  const parts: SpeechPart[] = [];
  for (const { id, text: piece } of raw) {
    const trimmed = (piece ?? '').trim();
    if (!trimmed) continue;
    if (text) text += TERMINAL.test(text) ? ' ' : '. ';
    parts.push({ id, text: trimmed, start: text.length });
    text += trimmed;
  }
  const description = parts.find(part => part.id === 'description') ?? { id: 'description' as const, text: '', start: text.length };
  const sentenceStarts = [0];
  for (const match of text.matchAll(SENTENCE_END)) {
    const next = (match.index ?? 0) + match[0].length;
    if (next < text.length) sentenceStarts.push(next);
  }
  return { text, description, notes: parts.filter(part => !['name', 'code', 'availability', 'description'].includes(part.id)), sentenceStarts };
}

/** Splits a part into words on whitespace; each word keeps its trailing whitespace. Offsets are absolute (part.start + local index). */
export function splitWords(part: SpeechPart): SpeechWord[] {
  return [...part.text.matchAll(/\S+\s*/g)].map(match => ({ start: part.start + (match.index ?? 0), text: match[0] }));
}

/**
 * Where a paused card continues from: the start of the word at `charIndex` (an estimated position can fall in the middle of a word).
 * A position on the space after a word belongs to that word, which is the one still highlighted.
 */
export function wordStart(text: string, charIndex: number): number {
  let at = Math.min(Math.max(charIndex, 0), text.length - 1);
  while (at > 0 && /\s/.test(text[at])) at -= 1;
  while (at > 0 && !/\s/.test(text[at - 1])) at -= 1;
  return Math.max(at, 0);
}

/**
 * Rewind target: the start of the sentence BEFORE the one being spoken; when already in the first sentence, the beginning (0).
 * A stopped card (charIndex < 0) also restarts from the beginning.
 */
export function rewindTarget(sentenceStarts: readonly number[], charIndex: number): number {
  if (charIndex < 0) return 0;
  let current = 0;
  for (let index = 0; index < sentenceStarts.length; index += 1) if (sentenceStarts[index] <= charIndex) current = index;
  return current > 0 ? sentenceStarts[current - 1] : 0;
}

export interface CardSpeechState { state: 'playing' | 'paused' | 'stopped'; /** Offset in `text` of the word being spoken (kept while paused); -1 when stopped. */ charIndex: number; /** The text this state is about. */ text: string }

/** What RoomPopupCard needs: read the state, subscribe, start from an offset, pause, stop. */
export interface CardSpeechController {
  subscribe(listener: () => void): () => void;
  getState(): CardSpeechState;
  /** Speaks `text` from `startAt` (default 0); no-op when speech is unavailable. */
  speak(text: string, language: Language, startAt?: number): void;
  /**
   * Cancels the voice and keeps the place; no-op unless playing. Continuing is speak() from the kept `charIndex`:
   * speechSynthesis.pause() / resume() are unreliable on Android and with network voices, so they are not used.
   */
  pause(): void;
  stop(): void;
}

const STOPPED: CardSpeechState = { state: 'stopped', charIndex: -1, text: '' };
/** Stand-in used when a card is rendered without speech wiring (CMS preview, tests): never playing, controls are not shown. */
export const NO_CARD_SPEECH: CardSpeechController = { subscribe: () => () => {}, getState: () => STOPPED, speak: () => {}, pause: () => {}, stop: () => {} };

/**
 * The store behind the card's highlight and buttons. Every speak() gets a token, so a late end/boundary event from a superseded utterance
 * can never overwrite the state of the current one. Progress is whatever the service reports: real word boundaries, or the adapter's
 * time estimate (packages/audio) when the voice sends none.
 */
export function createCardSpeech(service: () => TTSService | null): CardSpeechController {
  let state: CardSpeechState = STOPPED;
  let token = 0;
  const listeners = new Set<() => void>();
  const set = (next: CardSpeechState) => {
    if (next.state === state.state && next.charIndex === state.charIndex && next.text === state.text) return;
    state = next; listeners.forEach(listener => listener());
  };
  return {
    subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    getState: () => state,
    speak(text, language, startAt = 0) {
      const tts = service();
      if (!tts || !text.trim() || !tts.isSupported()) return;
      const mine = ++token;
      set({ state: 'playing', charIndex: startAt, text });
      tts.speak(text, language, {
        startAt,
        onBoundary: ({ charIndex }) => { if (mine === token && state.state === 'playing') set({ state: 'playing', charIndex, text }); },
        onEnd: () => { if (mine === token) set({ state: 'stopped', charIndex: -1, text }); },
      });
    },
    pause() {
      if (state.state !== 'playing') return;
      token += 1; // first, so the cancelled utterance's late onEnd cannot clear the paused state
      service()?.stop();
      set({ state: 'paused', charIndex: wordStart(state.text, state.charIndex), text: state.text });
    },
    stop() {
      token += 1;
      // Only when the card is the one speaking: ending a silent card must not cut the route's voice.
      if (state.state === 'playing') service()?.stop();
      set(state.state === 'stopped' ? state : { state: 'stopped', charIndex: -1, text: state.text });
    },
  };
}
