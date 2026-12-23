import type { Language } from '@wayfinding/map-engine';

/** A word-level progress report. `charIndex` is an offset into the FULL text passed to speak(), never into the sliced remainder. */
export interface TTSBoundary {
  charIndex: number;
  /** True when the position is the adapter's time-based estimate (no real `boundary` event arrived), not reported by the voice. */
  estimated?: boolean;
}

/** How a speak() call ended: `ended` = finished, `stopped` = stop(), muting or a newer speak() superseded it, `unavailable` = nothing was spoken (muted, blank, unsupported, engine error). */
export type TTSEndReason = 'ended' | 'stopped' | 'unavailable';

/** Optional per-call extras. Every field is optional so plain `speak(text, language)` callers and adapters keep working. */
export interface TTSSpeakOptions {
  /** Offset into `text` to start from; only `text.slice(startAt)` is spoken, boundary offsets stay relative to the full text. */
  startAt?: number;
  /** The engine began speaking (or the adapter's own clock did, when the engine never reports it). */
  onStart?(): void;
  /** Word progress: real `boundary` events when the voice sends them, else the adapter's time estimate. */
  onBoundary?(boundary: TTSBoundary): void;
  /** Called exactly once per speak() call, including when it is cancelled or never started. */
  onEnd?(reason: TTSEndReason): void;
}

/** UI-facing, replaceable speech boundary. Replay calls speak with the current text. */
export interface TTSService {
  speak(text: string, language: Language, options?: TTSSpeakOptions): void;
  stop(): void;
  setMuted(muted: boolean): void;
  /** Visitor speech rate, 1 = normal. Optional so existing adapters keep working; applies to the next utterance. */
  setRate?(rate: number): void;
  isSupported(): boolean;
  /** Whether a voice of this language is installed; null while the engine's list is empty (unknown). */
  hasVoice?(language: Language): boolean | null;
  /** Calls `listener` when the engine's voice list changes; returns how to unsubscribe. */
  onVoicesChanged?(listener: () => void): () => void;
}

/** Wait this long after speech starts for a real boundary event before switching to the time estimate. */
export const BOUNDARY_GRACE_MS = 600;
/** Estimate only (not measured per voice): about 14 characters per second at rate 1 for both English and Arabic. Scaled by the visitor rate. */
export const ESTIMATED_CHARS_PER_SECOND = 14;
const ESTIMATE_TICK_MS = 120;
/** With no engine events at all, the estimate itself ends the call this long after its predicted finish. */
const ESTIMATE_END_GRACE_MS = 1000;

/** Creating this adapter is safe during server rendering; browser access is lazy. */
export function createBrowserTTS(): TTSService {
  let muted = false;
  let rate = 1;
  /** The call whose onEnd has not fired yet; at most one. */
  let current: { finish(reason: TTSEndReason): void } | null = null;
  /** Kept while it may still report: Chrome can garbage-collect an unreferenced utterance and then never fire its `end`. */
  let held: SpeechSynthesisUtterance | null = null;

  function isSupported(): boolean {
    return typeof window !== 'undefined'
      && typeof window.speechSynthesis?.speak === 'function'
      && typeof window.speechSynthesis?.cancel === 'function'
      && typeof window.SpeechSynthesisUtterance === 'function';
  }

  function stop(): void {
    const ending = current;
    current = null;
    if (held) { held = null; }
    if (isSupported()) {
      try { window.speechSynthesis.cancel(); } catch { /* Restricted browser speech is unavailable. */ }
    }
    ending?.finish('stopped');
  }

  const ofLanguage = (voices: readonly SpeechSynthesisVoice[], language: Language) => voices.filter(voice => voice.lang.toLowerCase().split(/[-_]/)[0] === language);
  function hasVoice(language: Language): boolean | null {
    if (!isSupported()) return null;
    try {
      const voices = window.speechSynthesis.getVoices?.() ?? [];
      return voices.length ? ofLanguage(voices, language).length > 0 : null;
    } catch { return null; }
  }

  return {
    isSupported,
    stop,
    hasVoice,
    onVoicesChanged(listener) {
      const synthesis = isSupported() ? window.speechSynthesis : null;
      synthesis?.addEventListener?.('voiceschanged', listener);
      return () => synthesis?.removeEventListener?.('voiceschanged', listener);
    },
    setRate(value) { rate = Number.isFinite(value) && value > 0 ? Math.min(2, Math.max(0.5, value)) : 1; },
    setMuted(value) {
      muted = value;
      if (muted) stop();
    },
    speak(text, language, options) {
      if (!isSupported()) { options?.onEnd?.('unavailable'); return; }
      stop();
      const base = Math.min(text.length, Math.max(0, Math.floor(options?.startAt ?? 0)));
      const remainder = text.slice(base);
      const lead = remainder.length - remainder.trimStart().length;
      const spoken = remainder.trim();
      // Another language's voice reads the text as silence or noise: with a known list that lacks this language, say nothing.
      if (muted || !spoken || hasVoice(language) === false) { options?.onEnd?.('unavailable'); return; }
      const offset = base + lead;
      const speakRate = rate;
      let finished = false;
      let boundarySeen = false;
      let startSeen = false;
      let clockOrigin = 0;
      // Progress never moves backwards within one call: a late real boundary behind the estimate, or a voice with odd indexes, is held back.
      let reached = -1;
      let engineAt = -1;
      let restarts = 0;
      let graceTimer: ReturnType<typeof setTimeout> | null = null;
      let tick: ReturnType<typeof setInterval> | null = null;
      const clearTimers = () => {
        if (graceTimer !== null) clearTimeout(graceTimer);
        if (tick !== null) clearInterval(tick);
        graceTimer = null; tick = null;
      };
      const call: { finish(reason: TTSEndReason): void } = {
        finish(reason) {
          if (finished) return;
          finished = true;
          clearTimers();
          if (current === call) current = null;
          try { options?.onEnd?.(reason); } catch { /* A UI callback must not break speech. */ }
        },
      };
      const report = (charIndex: number, estimated?: boolean) => {
        if (charIndex <= reached || charIndex >= offset + spoken.length) return;
        reached = charIndex;
        try { options?.onBoundary?.(estimated ? { charIndex, estimated } : { charIndex }); } catch { /* A UI callback must not break speech. */ }
      };
      // ESTIMATE: progress is elapsed time x characters per second x the visitor's rate, counted from `from`. Not a measurement.
      const startEstimate = (from: number, since: number) => {
        tick = setInterval(() => {
          const seconds = (Date.now() - since) / 1000;
          const progressed = Math.floor(seconds * ESTIMATED_CHARS_PER_SECOND * speakRate);
          report(Math.min(offset + spoken.length - 1, from + progressed), true);
          // No engine event ever arrived: the estimate also decides when the call is over.
          if (!startSeen && !boundarySeen && seconds * 1000 > (spoken.length / (ESTIMATED_CHARS_PER_SECOND * speakRate)) * 1000 + ESTIMATE_END_GRACE_MS) call.finish('ended');
        }, ESTIMATE_TICK_MS);
      };
      // The clock starts at the engine's `start` event, or at the speak() call when the engine never reports one (some headless engines).
      const beginClock = () => {
        if (clockOrigin) return;
        clockOrigin = Date.now();
        graceTimer = setTimeout(() => {
          graceTimer = null;
          if (finished || boundarySeen) return;
          startEstimate(offset, clockOrigin);
        }, BOUNDARY_GRACE_MS);
      };
      try {
        const utterance = new window.SpeechSynthesisUtterance(spoken);
        utterance.lang = language;
        utterance.rate = speakRate;
        // An empty voice list can be temporary. Do not pretend a locale voice exists.
        const matchingVoices = ofLanguage(window.speechSynthesis.getVoices?.() ?? [], language);
        const voice = matchingVoices.find(item => item.lang.toLowerCase() === language)
          ?? matchingVoices.find(item => item.default)
          ?? matchingVoices[0];
        if (voice) {
          utterance.voice = voice;
          utterance.lang = voice.lang;
        }
        if (options) {
          utterance.onstart = () => {
            if (finished) return;
            startSeen = true;
            // The engine's own start is the better origin: restart the clock and the grace window from here.
            clearTimers(); clockOrigin = 0; beginClock();
            try { options.onStart?.(); } catch { /* ignore UI errors */ }
          };
          utterance.onboundary = (event: SpeechSynthesisEvent) => {
            if (finished) return;
            if (event.name && event.name !== 'word') return;
            const at = Math.max(0, event.charIndex);
            // An index that falls back means the voice counts from somewhere else (per sentence or chunk). Twice: stop trusting it.
            if (at < engineAt) restarts += 1;
            engineAt = at;
            if (restarts > 1) return;
            boundarySeen = true;
            clearTimers();
            if (restarts) { restarts = 2; startEstimate(Math.max(offset, reached), Date.now()); return; }
            report(offset + at);
          };
          utterance.onend = () => call.finish('ended');
          // `error` also fires for cancel()/interrupted; stop() has already finished the call by then.
          utterance.onerror = () => call.finish('unavailable');
        }
        current = call;
        held = utterance;
        window.speechSynthesis.speak(utterance);
        if (options) beginClock();
      } catch {
        // Speech is optional: denied or broken browser engines must not break the kiosk.
        call.finish('unavailable');
      }
    },
  };
}
