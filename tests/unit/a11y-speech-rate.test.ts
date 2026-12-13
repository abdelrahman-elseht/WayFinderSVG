import { afterEach, describe, expect, it, vi } from 'vitest';
import { createBrowserTTS } from '@wayfinding/audio';
import { speechEstimateMs } from '../../apps/web/lib/route-steps';
import { SPEECH_RATES } from '../../apps/web/components/a11y/settings-model';

class FakeUtterance { lang = ''; rate = 1; voice = null; constructor(public text: string) {} }
afterEach(() => { vi.unstubAllGlobals(); });

describe('speech rate', () => {
  it('is passed to the next utterance and defaults to 1', () => {
    const speak = vi.fn();
    vi.stubGlobal('window', { speechSynthesis: { speak, cancel: vi.fn(), getVoices: () => [] }, SpeechSynthesisUtterance: FakeUtterance });
    const tts = createBrowserTTS();
    tts.speak('Turn left', 'en'); expect(speak.mock.calls[0][0].rate).toBe(1);
    tts.setRate?.(SPEECH_RATES.slow); tts.speak('Turn left', 'en'); expect(speak.mock.calls[1][0].rate).toBe(0.7);
    tts.setRate?.(SPEECH_RATES.fast); tts.speak('Turn left', 'en'); expect(speak.mock.calls[2][0].rate).toBe(1.3);
  });
  it('ignores invalid rates', () => {
    const speak = vi.fn();
    vi.stubGlobal('window', { speechSynthesis: { speak, cancel: vi.fn(), getVoices: () => [] }, SpeechSynthesisUtterance: FakeUtterance });
    const tts = createBrowserTTS(); tts.setRate?.(Number.NaN); tts.speak('Go', 'en'); expect(speak.mock.calls[0][0].rate).toBe(1);
  });
  it('the timing estimate follows the rate: slower speech needs longer, normal is unchanged', () => {
    const text = 'Turn left, then right, then go straight to the stairs';
    expect(speechEstimateMs(text)).toBe(speechEstimateMs(text, 1));
    expect(speechEstimateMs(text, SPEECH_RATES.slow)).toBeGreaterThan(speechEstimateMs(text));
    expect(speechEstimateMs(text, SPEECH_RATES.fast)).toBeLessThan(speechEstimateMs(text));
  });
});
