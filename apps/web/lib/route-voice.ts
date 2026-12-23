// Owns: the route's own speech (cues, the floor sentence, the phone's Listen): what is being spoken, what waits for it to end, and which cue was cut.
// Route speech is stopped only through here or the service's own mute, so ending a room card never silences a route (and the reverse).
// Does not own: when a cue is due (route-steps.ts), the arrow (WayfindingApp.tsx), the card's voice (room-popup/cardSpeech.ts).
// Tests: tests/integration/route-voice-app.test.tsx, arrival-cue.test.tsx
import type { TTSService } from '@wayfinding/audio';
import type { Language } from '@wayfinding/map-engine';

/** The longest anything waits for an utterance to end: an engine that never reports it must not freeze the route. */
export const HOLD_CAP_MS = 4000;

/** `onSpeak`: told when the route is about to speak (the card's videos give way). */
export function createRouteVoice(service: () => TTSService | null, onSpeak?: () => void) {
  /** `started`: the engine said it began. Nothing waits for an utterance that never did. */
  let speaking: { started: boolean; cue: boolean } | null = null;
  let lastCue: { index: number; cut: boolean } | null = null;
  const waiting = new Set<{ run(): void; timer: number }>();
  const busy = () => !!speaking?.started;
  const next = (entry: { run(): void; timer: number }) => { if (!waiting.delete(entry)) return; window.clearTimeout(entry.timer); entry.run(); };
  /** Runs the waiting ones in order, as far as the voice is free. */
  const settle = () => { for (const entry of [...waiting]) { if (busy()) return; next(entry); } };
  const cancel = () => { for (const entry of waiting) window.clearTimeout(entry.timer); waiting.clear(); };

  function speak(text: string, language: Language, cue?: number): void {
    // A cue takes the voice: what still waits to be said is late by now.
    if (cue !== undefined) cancel();
    const tts = service(); if (!tts) return;
    onSpeak?.();
    const call = { started: false, cue: cue !== undefined };
    const record = cue === undefined ? null : { index: cue, cut: false };
    if (record) lastCue = record;
    speaking = call;
    tts.speak(text, language, {
      onStart: () => { call.started = true; },
      onBoundary: () => { call.started = true; },
      onEnd: reason => {
        if (record && reason !== 'ended') record.cut = true;
        if (speaking !== call) return;
        speaking = null; settle();
      },
    });
  }

  return {
    speak,
    /** A route cue is being spoken: the arrow may wait for it (the floor sentence gives way to the next cue instead). */
    speakingCue: () => busy() && !!speaking?.cue,
    /** Something is being spoken or waits to be: the floor notice stays for it. */
    pending: () => busy() || waiting.size > 0,
    /** Runs `run` when the voice is free, or after the cap. Returns how to call it off. */
    whenFree(run: () => void): () => void {
      if (!busy() && !waiting.size) { run(); return () => {}; }
      const entry = { run, timer: 0 };
      entry.timer = window.setTimeout(() => next(entry), HOLD_CAP_MS);
      waiting.add(entry);
      return () => { window.clearTimeout(entry.timer); waiting.delete(entry); };
    },
    /** Silences the route's speech and drops what waits. A card that is speaking is left alone. */
    stop(): void {
      cancel();
      if (speaking) { service()?.stop(); speaking = null; }
    },
    /** Silences what is not a cue (the floor notice being said); a cue goes on. */
    stopSentence(): void {
      if (speaking && !speaking.cue) { service()?.stop(); speaking = null; settle(); }
    },
    /** The last cue, when it was cut before its end. */
    cutCue: () => lastCue?.cut ? lastCue.index : null,
    forget(): void { lastCue = null; },
  };
}
