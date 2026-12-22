// Owns: the section registry of the quick-actions panel: an ordered array of sections, each a heading, an icon and a render function over one
// shared context. Add a section (for example Braille or sign-language icons, slice 2) by appending an object to SECTIONS; the panel shell is not touched.
// Does not own: the panel shell and focus handling (QuickActionsPanel.tsx), controls (controls.tsx), state (a11y-store.ts), text (strings.ts).
import { BookOpen, Ear, Eye, Hand, Languages, Timer, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Language } from '@wayfinding/map-engine';
import { CAPTION_SCALES, MAP_ZOOM_PRESETS, TEXT_SCALES, type A11ySettings } from './settings-model';
import { t } from '@wayfinding/i18n';
import { a11yStrings, type A11yStringKey } from './strings';
import { Segmented, Stepper, Switch } from './controls';

export interface PanelContext {
  language: Language;
  settings: A11ySettings;
  set: (patch: Partial<A11ySettings>) => void;
  /** Current map zoom and its setter (the app owns the map). */
  zoom: number;
  onMapZoom: (zoom: number) => void;
  /** CMS building switches: when false the visitor option is hidden. */
  captionsAllowed: boolean;
  voiceAllowed: boolean;
  /** CMS switches for the Braille and sign-language options (D055). */
  brailleAllowed: boolean;
  signsAllowed: boolean;
  audioSupported: boolean; phone?: boolean;
  /** The device has no voice for the current language. */
  voiceMissing?: boolean;
}
export interface PanelSection { id: string; title: A11yStringKey; icon: LucideIcon; visible?: (ctx: PanelContext) => boolean; render: (ctx: PanelContext, text: (typeof a11yStrings)['en']) => ReactNode }

const zoomLabels: A11yStringKey[] = ['zoomFit', 'zoomClose', 'zoomCloser', 'zoomClosest'];
const nearestZoom = (zoom: number) => MAP_ZOOM_PRESETS.reduce((best, value, i) => Math.abs(value - zoom) < Math.abs(MAP_ZOOM_PRESETS[best] - zoom) ? i : best, 0);

export const SECTIONS: PanelSection[] = [
  { id: 'vision', title: 'vision', icon: Eye, render: ({ settings, set, zoom, onMapZoom }, x) => <>
    <Stepper label={x.textSize} value={settings.textSize} max={TEXT_SCALES.length - 1} valueLabel={`${Math.round(TEXT_SCALES[settings.textSize] * 100)}%`} lessLabel={`${x.textSize}: ${x.smaller}`} moreLabel={`${x.textSize}: ${x.larger}`} onChange={textSize => set({ textSize })} />
    <Segmented label={x.mapZoom} short={x.mapZoom} columns={4} value={nearestZoom(zoom)} options={MAP_ZOOM_PRESETS.map((_, i) => ({ value: i, label: x[zoomLabels[i]] }))} onChange={i => onMapZoom(MAP_ZOOM_PRESETS[i])} />
    <Segmented label={x.contrast} short={x.contrastShort} columns={2} value={settings.contrast} options={[{ value: 'default', label: x.contrastDefault }, { value: 'high', label: x.contrastHigh }, { value: 'dark', label: x.contrastDark }, { value: 'yellow', label: x.contrastYellow }]} onChange={contrast => set({ contrast })} />
    <Segmented label={x.colour} short={x.colourShort} columns={2} value={settings.colour} options={[{ value: 'default', label: x.colourDefault }, { value: 'protanopia', label: x.protanopia }, { value: 'deuteranopia', label: x.deuteranopia }, { value: 'tritanopia', label: x.tritanopia }, { value: 'monochrome', label: x.monochrome }]} onChange={colour => set({ colour })} />
    <p className="qa-note">{x.colourNote}</p>
  </> },
  { id: 'reading', title: 'reading', icon: BookOpen, render: ({ settings, set }, x) => <>
    <Switch label={x.focusMask} hint={x.focusMaskHint} checked={settings.focusMask} onChange={focusMask => set({ focusMask })} />
    {settings.focusMask && <Segmented label={x.maskHeight} short={x.focusMaskShort} columns={3} value={settings.maskHeight} options={[{ value: 0, label: x.maskSmall }, { value: 1, label: x.maskMedium }, { value: 2, label: x.maskLarge }]} onChange={maskHeight => set({ maskHeight })} />}
    <Switch label={x.guideLine} hint={x.guideLineHint} checked={settings.guideLine} onChange={guideLine => set({ guideLine })} />
    <Switch label={x.dyslexia} hint={x.dyslexiaHint} checked={settings.dyslexia} onChange={dyslexia => set({ dyslexia })} />
    {settings.dyslexia && <Switch label={x.dyslexiaFont} hint={x.dyslexiaFontHint} checked={settings.dyslexiaFont} onChange={dyslexiaFont => set({ dyslexiaFont })} />}
    <Switch label={x.simplified} hint={x.simplifiedHint} checked={settings.simplified} onChange={simplified => set({ simplified })} />
    <Switch label={x.highlightStep} hint={x.highlightStepHint} checked={settings.highlightStep} onChange={highlightStep => set({ highlightStep })} />
  </> },
  { id: 'hearing', title: 'hearing', icon: Ear, visible: ctx => ctx.captionsAllowed || ctx.voiceAllowed, render: ({ settings, set, captionsAllowed, voiceAllowed, audioSupported, voiceMissing, language }, x) => <>
    {captionsAllowed && <Switch label={x.captions} hint={x.captionsHint} checked={settings.captions} onChange={captions => set({ captions })} />}
    {captionsAllowed && settings.captions && <Segmented label={x.captionSize} short={x.captionSize} columns={3} value={settings.captionSize} options={CAPTION_SCALES.map((_, i) => ({ value: i, label: [x.capNormal, x.capLarge, x.capLarger][i] }))} onChange={captionSize => set({ captionSize })} />}
    {voiceAllowed && <Switch label={x.voice} hint={!audioSupported ? x.noVoice : voiceMissing ? t(language, 'noInstalledVoice') : x.voiceHint} checked={!settings.voiceMuted && audioSupported} disabled={!audioSupported} onChange={on => set({ voiceMuted: !on })} />}
    {voiceAllowed && <Segmented label={x.speechRate} short={x.speechRate} columns={3} value={settings.speechRate} options={[{ value: 'slow', label: x.rateSlow }, { value: 'normal', label: x.rateNormal }, { value: 'fast', label: x.rateFast }]} onChange={speechRate => set({ speechRate })} />}
  </> },
  { id: 'formats', title: 'formats', icon: Languages, visible: ctx => ctx.brailleAllowed || ctx.signsAllowed, render: ({ settings, set, brailleAllowed, signsAllowed }, x) => <>
    {brailleAllowed && <Switch label={x.braille} hint={x.brailleHint} checked={settings.braille} onChange={braille => set({ braille })} />}
    {signsAllowed && <Switch label={x.signs} hint={x.signsHint} checked={settings.signs} onChange={signs => set({ signs })} />}
  </> },
  { id: 'movement', title: 'movement', icon: Hand, render: ({ settings, set, phone }, x) => <>
    <Switch label={x.reducedMotion} hint={x.reducedMotionHint} checked={settings.reducedMotion} onChange={reducedMotion => set({ reducedMotion })} />
    <Switch label={x.largeTargets} hint={x.largeTargetsHint} checked={settings.largeTargets} onChange={largeTargets => set({ largeTargets })} />
    {!phone && <><Switch label={x.lowReach} hint={x.lowReachHint} checked={settings.lowReach} onChange={lowReach => set({ lowReach })} />
    <Switch label={x.reachMode} hint={x.reachModeHint} checked={settings.reachMode} onChange={reachMode => set({ reachMode })} />
    <Switch label={x.extendedTimeouts} hint={x.extendedTimeoutsHint} checked={settings.extendedTimeouts} onChange={extendedTimeouts => set({ extendedTimeouts })} /></>}
  </> },
  { id: 'session', title: 'session', icon: Timer, render: (_ctx, x) => <p className="qa-note">{x.sessionNote}</p> },
];
