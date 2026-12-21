import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BOUNDARY_GRACE_MS, ESTIMATED_CHARS_PER_SECOND, createBrowserTTS, type TTSService } from '@wayfinding/audio';

// Covers the optional speak() extras of packages/audio: startAt, boundary events, the time estimate used when a voice sends none, and onEnd.
class FakeUtterance {
  lang = ''; rate = 1; voice: SpeechSynthesisVoice | null = null;
  onstart: (() => void) | null = null; onend: (() => void) | null = null; onerror: (() => void) | null = null;
  onboundary: ((event: { name: string; charIndex: number }) => void) | null = null;
  constructor(public text: string) {}
}
function browser() {
  const spoken: FakeUtterance[] = [];
  const synthesis = { speak: vi.fn((utterance: FakeUtterance) => { spoken.push(utterance); }), cancel: vi.fn(), getVoices: vi.fn(() => []) };
  vi.stubGlobal('window', { speechSynthesis: synthesis, SpeechSynthesisUtterance: FakeUtterance });
  return { synthesis, spoken };
}
beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('browser TTS adapter: start offset, boundaries, estimate and end', () => {
  it('speaks only the text from startAt and reports boundary offsets relative to the full text', () => {
    const { spoken } = browser();
    const service: TTSService = createBrowserTTS();
    const onBoundary = vi.fn(); const onStart = vi.fn();
    const text = 'One two. Three four five.';
    service.speak(text, 'en', { startAt: 9, onBoundary, onStart });
    expect(spoken[0].text).toBe('Three four five.');
    spoken[0].onstart?.();
    spoken[0].onboundary?.({ name: 'word', charIndex: 6 });
    spoken[0].onboundary?.({ name: 'sentence', charIndex: 0 }); // not a word boundary: ignored
    expect(onStart).toHaveBeenCalledOnce();
    expect(onBoundary).toHaveBeenCalledTimes(1);
    expect(onBoundary).toHaveBeenCalledWith({ charIndex: 15 });
    expect(text.slice(15).startsWith('four')).toBe(true);
  });

  it('keeps leading whitespace out of the utterance but inside the offset', () => {
    const { spoken } = browser();
    const onBoundary = vi.fn();
    createBrowserTTS().speak('A.   Next one', 'en', { startAt: 2, onBoundary });
    expect(spoken[0].text).toBe('Next one');
    spoken[0].onboundary?.({ name: 'word', charIndex: 0 });
    expect(onBoundary).toHaveBeenCalledWith({ charIndex: 5 });
  });

  it('falls back to a time estimate scaled by the rate when no boundary arrives, and stops estimating once a real one does', () => {
    const { spoken } = browser();
    const service = createBrowserTTS(); service.setRate?.(2);
    const onBoundary = vi.fn();
    const text = 'x'.repeat(400);
    service.speak(text, 'en', { onBoundary });
    spoken[0].onstart?.();
    vi.advanceTimersByTime(BOUNDARY_GRACE_MS - 10);
    expect(onBoundary).not.toHaveBeenCalled();
    vi.advanceTimersByTime(10 + 1000);
    const last = onBoundary.mock.calls.at(-1)![0];
    expect(last.estimated).toBe(true);
    // About one second of speech at rate 2: roughly 2 x the per-second constant, never beyond the text.
    expect(last.charIndex).toBeGreaterThan(ESTIMATED_CHARS_PER_SECOND * 2 * 0.5);
    expect(last.charIndex).toBeLessThan(text.length);
    spoken[0].onboundary?.({ name: 'word', charIndex: 100 });
    const count = onBoundary.mock.calls.length;
    vi.advanceTimersByTime(2000);
    expect(onBoundary.mock.calls.length).toBe(count); // a real boundary ends the estimate
    expect(onBoundary).toHaveBeenLastCalledWith({ charIndex: 100 });
  });

  it('calls onEnd exactly once: ended, stopped, superseded, and never started (muted or blank)', () => {
    const { spoken } = browser();
    const service = createBrowserTTS();
    const first = vi.fn(); const second = vi.fn(); const blank = vi.fn(); const muted = vi.fn();
    service.speak('First sentence.', 'en', { onEnd: first });
    service.speak('Second sentence.', 'en', { onEnd: second });
    expect(first).toHaveBeenCalledOnce(); expect(first).toHaveBeenCalledWith('stopped'); // superseded
    spoken[0].onerror?.(); // the cancelled utterance reports late: ignored
    expect(first).toHaveBeenCalledOnce();
    spoken[1].onend?.();
    expect(second).toHaveBeenCalledWith('ended');
    spoken[1].onend?.();
    expect(second).toHaveBeenCalledOnce();
    service.speak('  ', 'en', { onEnd: blank });
    expect(blank).toHaveBeenCalledWith('unavailable');
    service.setMuted(true);
    service.speak('Muted text', 'en', { onEnd: muted });
    expect(muted).toHaveBeenCalledWith('unavailable');
    service.setMuted(false);
    const third = vi.fn();
    service.speak('Third.', 'en', { onEnd: third });
    service.stop();
    expect(third).toHaveBeenCalledWith('stopped');
  });

  it('with an engine that sends no events at all the estimate also finishes the call', () => {
    browser();
    const onEnd = vi.fn(); const onBoundary = vi.fn();
    createBrowserTTS().speak('Short text here.', 'en', { onEnd, onBoundary });
    vi.advanceTimersByTime(5000);
    expect(onBoundary).toHaveBeenCalled();
    expect(onEnd).toHaveBeenCalledWith('ended');
  });

  it('reports unavailable for unsupported browsers and keeps option-less callers working', () => {
    vi.stubGlobal('window', undefined);
    const onEnd = vi.fn();
    expect(() => createBrowserTTS().speak('Hello', 'en', { onEnd })).not.toThrow();
    expect(onEnd).toHaveBeenCalledWith('unavailable');
    const { synthesis } = browser();
    createBrowserTTS().speak('Plain call', 'en');
    expect(synthesis.speak).toHaveBeenCalledOnce();
  });
});
