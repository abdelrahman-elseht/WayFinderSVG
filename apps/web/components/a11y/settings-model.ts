// Owns: the visitor accessibility settings model: option types and scales, defaults, sanitising of stored values, the "any option on" count,
// the root data attributes the CSS keys on, and the idle timer (warn first, then expire). Pure: no React, no DOM, no storage.
// Does not own: persistence and subscriptions (a11y-store.ts), colour maths (colour-modes.ts), screens (QuickActions*.tsx), CSS (a11y-modes.css).
// Tests: tests/unit/a11y-settings-model.test.ts

export const TEXT_SCALES = [1, 1.15, 1.3, 1.5, 1.75] as const;
export const CAPTION_SCALES = [1, 1.25, 1.5] as const;
/** Focus band heights in CSS px at UI scale 1 (small, medium, large). */
export const MASK_HEIGHTS = [96, 160, 256] as const;
export const SPEECH_RATES = { slow: 0.7, normal: 1, fast: 1.3 } as const;
/** Map zoom presets: fit, then three closer steps. The app clamps zoom to 0.6..3. */
export const MAP_ZOOM_PRESETS = [1, 1.5, 2, 3] as const;
export const CONTRAST_MODES = ['default', 'high', 'dark', 'yellow'] as const;
export const COLOUR_MODES = ['default', 'protanopia', 'deuteranopia', 'tritanopia', 'monochrome'] as const;

export type ContrastMode = (typeof CONTRAST_MODES)[number];
export type ColourMode = (typeof COLOUR_MODES)[number];
export type SpeechRate = keyof typeof SPEECH_RATES;

export interface A11ySettings {
  textSize: number;
  contrast: ContrastMode;
  colour: ColourMode;
  focusMask: boolean;
  maskHeight: number;
  guideLine: boolean;
  dyslexia: boolean;
  dyslexiaFont: boolean;
  simplified: boolean;
  highlightStep: boolean;
  captions: boolean;
  captionSize: number;
  voiceMuted: boolean;
  speechRate: SpeechRate;
  reducedMotion: boolean;
  largeTargets: boolean;
  reachMode: boolean;
  /** Low reach (D036): every control in a strip along the bottom edge, for visitors who cannot reach the top of the screen. */
  lowReach: boolean;
  extendedTimeouts: boolean;
  /** Show Unicode Braille cells under captions and steps (braille.ts, lazy). */
  braille: boolean;
  /** Show sign pictures in place of the words in captions and steps (sign-tokens.ts, lazy). */
  signs: boolean;
}

export const DEFAULT_A11Y: Readonly<A11ySettings> = Object.freeze({
  textSize: 0, contrast: 'default', colour: 'default',
  focusMask: false, maskHeight: 1, guideLine: false, dyslexia: false, dyslexiaFont: false, simplified: false, highlightStep: false,
  captions: true, captionSize: 0, voiceMuted: false, speechRate: 'normal',
  reducedMotion: false, largeTargets: false, reachMode: false, lowReach: false, extendedTimeouts: false,
  braille: false, signs: false,
});

const keys = Object.keys(DEFAULT_A11Y) as (keyof A11ySettings)[];
const inList = <T extends string>(list: readonly T[], value: unknown, fallback: T): T => list.includes(value as T) ? value as T : fallback;
const index = (value: unknown, max: number, fallback: number) => Number.isInteger(value) && (value as number) >= 0 && (value as number) <= max ? value as number : fallback;

/** Stored values come from sessionStorage and are untrusted: every field falls back to its default when invalid. */
export function sanitizeA11y(raw: unknown): A11ySettings {
  const source = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const bool = (key: keyof A11ySettings) => typeof source[key] === 'boolean' ? source[key] as boolean : DEFAULT_A11Y[key] as boolean;
  return {
    textSize: index(source.textSize, TEXT_SCALES.length - 1, DEFAULT_A11Y.textSize),
    contrast: inList(CONTRAST_MODES, source.contrast, 'default'),
    colour: inList(COLOUR_MODES, source.colour, 'default'),
    focusMask: bool('focusMask'), maskHeight: index(source.maskHeight, MASK_HEIGHTS.length - 1, DEFAULT_A11Y.maskHeight),
    guideLine: bool('guideLine'), dyslexia: bool('dyslexia'), dyslexiaFont: bool('dyslexiaFont'), simplified: bool('simplified'), highlightStep: bool('highlightStep'),
    captions: bool('captions'), captionSize: index(source.captionSize, CAPTION_SCALES.length - 1, DEFAULT_A11Y.captionSize),
    voiceMuted: bool('voiceMuted'), speechRate: inList(Object.keys(SPEECH_RATES) as SpeechRate[], source.speechRate, 'normal'),
    reducedMotion: bool('reducedMotion'), largeTargets: bool('largeTargets'), reachMode: bool('reachMode'), lowReach: bool('lowReach'), extendedTimeouts: bool('extendedTimeouts'),
    braille: bool('braille'), signs: bool('signs'),
  };
}

/** Options that differ from the default. The mask height only counts while the mask is on. */
export function activeOptions(settings: A11ySettings): (keyof A11ySettings)[] {
  return keys.filter(key => settings[key] !== DEFAULT_A11Y[key] && !(key === 'maskHeight' && !settings.focusMask) && !(key === 'dyslexiaFont' && !settings.dyslexia));
}
export const activeCount = (settings: A11ySettings) => activeOptions(settings).length;

/** Data attributes on the document root; the CSS keys on these only, so default settings put no attribute and cost nothing. */
export function rootAttributes(settings: A11ySettings): Record<string, string> {
  const out: Record<string, string> = {};
  if (activeCount(settings) > 0) out['data-a11y'] = 'on';
  if (settings.textSize > 0) out['data-a11y-text'] = String(settings.textSize);
  if (settings.contrast !== 'default') out['data-a11y-contrast'] = settings.contrast;
  if (settings.colour !== 'default') out['data-a11y-colour'] = settings.colour;
  if (settings.dyslexia) out['data-a11y-dyslexia'] = settings.dyslexiaFont ? 'font' : 'spacing';
  if (settings.simplified) out['data-a11y-simplified'] = 'on';
  if (settings.highlightStep) out['data-a11y-highlight'] = 'on';
  if (settings.captionSize > 0) out['data-a11y-caption'] = String(settings.captionSize);
  if (settings.reducedMotion) out['data-a11y-motion'] = 'reduced';
  if (settings.largeTargets) out['data-a11y-targets'] = 'large';
  if (settings.reachMode) out['data-a11y-reach'] = 'on';
  if (settings.lowReach) out['data-a11y-low-reach'] = 'on';
  return out;
}
export const ROOT_ATTRIBUTE_NAMES = ['data-a11y', 'data-a11y-text', 'data-a11y-contrast', 'data-a11y-colour', 'data-a11y-dyslexia', 'data-a11y-simplified', 'data-a11y-highlight', 'data-a11y-caption', 'data-a11y-motion', 'data-a11y-targets', 'data-a11y-reach', 'data-a11y-low-reach'] as const;

/** Whether the colour options need the lazy colour module (a palette swap and a DOM filter). */
export const needsColourModule = (settings: A11ySettings) => settings.contrast !== 'default' || settings.colour !== 'default';

export const speechRateValue = (settings: A11ySettings) => SPEECH_RATES[settings.speechRate];

// --- Idle timer ---------------------------------------------------------------------------------------------------------------------
export const IDLE_MS = 90_000;
export const IDLE_WARN_MS = 20_000;
export const EXTENDED_FACTOR = 3;
export function idleTimings(extended: boolean) {
  return extended ? { idleMs: IDLE_MS * EXTENDED_FACTOR, warnMs: IDLE_WARN_MS * 2 } : { idleMs: IDLE_MS, warnMs: IDLE_WARN_MS };
}

export interface IdleTimerOptions { idleMs: number; warnMs: number; onWarn: (deadline: number) => void; onExpire: () => void; now?: () => number }
export interface IdleTimer {
  /** Records activity. O(1): a timestamp write, no timer calls. Ignored while the warning is showing (the visitor must confirm). */
  activity(): void;
  /** "I'm still here": leaves the warning and starts a fresh idle period. */
  stayHere(): void;
  stop(): void;
  state(): 'active' | 'warning' | 'stopped';
}
/** One timeout at a time: it wakes at the earliest possible idle time and re-arms for the remainder if there was activity meanwhile. */
export function createIdleTimer(options: IdleTimerOptions): IdleTimer {
  const now = options.now ?? Date.now;
  let status: 'active' | 'warning' | 'stopped' = 'active';
  let last = now();
  let handle: ReturnType<typeof setTimeout> | undefined;
  const arm = (delay: number, run: () => void) => { if (handle !== undefined) clearTimeout(handle); handle = setTimeout(run, Math.max(0, delay)); };
  const watch = () => arm(last + options.idleMs - now(), () => {
    if (status !== 'active') return;
    const remaining = last + options.idleMs - now();
    if (remaining > 0) { watch(); return; }
    status = 'warning';
    const deadline = now() + options.warnMs;
    options.onWarn(deadline);
    arm(options.warnMs, () => { if (status === 'warning') { status = 'stopped'; options.onExpire(); } });
  });
  watch();
  return {
    activity() { if (status === 'active') last = now(); },
    stayHere() { if (status === 'stopped') return; status = 'active'; last = now(); watch(); },
    stop() { status = 'stopped'; if (handle !== undefined) clearTimeout(handle); handle = undefined; },
    state: () => status,
  };
}

/** The panel and its button grow on very large screens (4K at 100% scale); a11y-panel.css uses the same breakpoint. */
export const QA_LARGE_SCREEN_PX = 2560;
export const qaScale = (viewportWidth: number) => viewportWidth >= QA_LARGE_SCREEN_PX ? 1.75 : 1;
