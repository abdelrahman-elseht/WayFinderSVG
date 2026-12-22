import { afterEach, describe, expect, it, vi } from 'vitest';
import { createBrowserTTS } from '../../packages/audio/src';

class Utterance { lang = ''; rate = 1; voice: unknown; onend?: () => void; constructor(public text: string) {} }
function browser(voices: { lang: string; name: string }[]) {
  const listeners = new Set<() => void>();
  const synthesis = {
    speak: vi.fn(), cancel: vi.fn(), getVoices: () => voices,
    addEventListener: (_: string, listener: () => void) => { listeners.add(listener); },
    removeEventListener: (_: string, listener: () => void) => { listeners.delete(listener); },
  };
  vi.stubGlobal('window', { speechSynthesis: synthesis, SpeechSynthesisUtterance: Utterance });
  return { synthesis, listeners, change: () => listeners.forEach(listener => listener()) };
}
afterEach(() => { vi.unstubAllGlobals(); });

describe('installed voices', () => {
  it('is unknown while the list is empty, then answers per language', () => {
    const voices: { lang: string; name: string }[] = []; browser(voices); const tts = createBrowserTTS();
    expect(tts.hasVoice!('ar')).toBeNull();
    voices.push({ lang: 'en_US', name: 'e' });
    expect(tts.hasVoice!('en')).toBe(true); expect(tts.hasVoice!('ar')).toBe(false);
    voices.push({ lang: 'ar-SA', name: 'a' });
    expect(tts.hasVoice!('ar')).toBe(true);
  });
  it('does not speak a language the known list has no voice for, and reports unavailable', () => {
    const { synthesis } = browser([{ lang: 'en-US', name: 'e' }]); const tts = createBrowserTTS(); const onEnd = vi.fn();
    tts.speak('مرحبا', 'ar', { onEnd });
    expect(synthesis.speak).not.toHaveBeenCalled(); expect(onEnd).toHaveBeenCalledWith('unavailable');
  });
  it('speaks as before when the list is unknown', () => {
    const { synthesis } = browser([]); createBrowserTTS().speak('مرحبا', 'ar');
    expect(synthesis.speak).toHaveBeenCalledTimes(1);
  });
  it('tells subscribers when the list changes, until they leave', () => {
    const page = browser([]); const listener = vi.fn(); const leave = createBrowserTTS().onVoicesChanged!(listener);
    page.change(); expect(listener).toHaveBeenCalledTimes(1);
    leave(); page.change(); expect(listener).toHaveBeenCalledTimes(1); expect(page.listeners.size).toBe(0);
  });
});
