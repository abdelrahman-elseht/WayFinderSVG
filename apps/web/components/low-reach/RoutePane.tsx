'use client';
// Owns: the Route section of the Low reach strip (D036): play/pause, stop, previous and next step, the voice mute switch, the captions switch and
// size, and the route scrubber (passed in as a node, the app owns its handle). Shows a short note while there is no route.
// Does not own: playback timing and steps (WayfindingApp.tsx), the scrubber (../RouteScrubber.tsx), captions text (../RouteCaptions.tsx) or the look (low-reach.css).
import type { ReactNode } from 'react';
import { CaptionsOff, Captions, Check, Pause, Play, SkipBack, SkipForward, Square, Volume2, VolumeX, ALargeSmall } from 'lucide-react';
import type { Language } from '@wayfinding/map-engine';
import { t } from '@wayfinding/i18n';
import { CAPTION_SCALES } from '../a11y/settings-model';

export function RoutePane({ language, hasRoute, playing, canPlay, onToggle, onStop, onPreviousStep, onNextStep, stepsAvailable, muted, voiceAllowed, audioSupported, onMute, captionsAllowed, captionsOn, onCaptions, captionSize, onCaptionSize, scrubber, summary, handoff }: {
  language: Language; hasRoute: boolean; playing: boolean; canPlay: boolean; onToggle: () => void; onStop: () => void; onPreviousStep: () => void; onNextStep: () => void; stepsAvailable: boolean;
  muted: boolean; voiceAllowed: boolean; audioSupported: boolean; onMute: () => void; captionsAllowed: boolean; captionsOn: boolean; onCaptions: () => void;
  captionSize: number; onCaptionSize: () => void; scrubber: ReactNode; summary: ReactNode; /** The code that opens this route on a phone (feature 3). */ handoff?: ReactNode;
}) {
  if (!hasRoute) return <p className="lr-empty" data-testid="lr-route-none">{t(language, 'lrRouteNone')}</p>;
  return <div className="lr-route">
    <div className="lr-summary" data-testid="lr-route-summary">{summary}</div>
    <div className="lr-route-buttons" role="group" aria-label={t(language, 'lrRouteControls')}>
      <button type="button" className="lr-btn lr-primary" onClick={onToggle} disabled={!canPlay} data-testid="lr-play">{playing ? <Pause className="lr-icon" aria-hidden="true" /> : <Play className="lr-icon" aria-hidden="true" />}<span>{t(language, playing ? 'playbackPause' : 'playbackStart')}</span></button>
      <button type="button" className="lr-btn" onClick={onStop} data-testid="lr-stop"><Square className="lr-icon" aria-hidden="true" /><span>{t(language, 'playbackStop')}</span></button>
      <button type="button" className="lr-btn" onClick={onPreviousStep} disabled={!stepsAvailable} data-testid="lr-step-back"><SkipBack className="lr-icon" aria-hidden="true" /><span>{t(language, 'lrPrevStep')}</span></button>
      <button type="button" className="lr-btn" onClick={onNextStep} disabled={!stepsAvailable} data-testid="lr-step-forward"><SkipForward className="lr-icon" aria-hidden="true" /><span>{t(language, 'lrNextStep')}</span></button>
      {voiceAllowed && <button type="button" className="lr-btn lr-switch lr-mark" aria-pressed={muted} data-on={muted} disabled={!audioSupported} onClick={onMute} data-testid="lr-mute">{muted ? <VolumeX className="lr-icon" aria-hidden="true" /> : <Volume2 className="lr-icon" aria-hidden="true" />}<span>{t(language, muted ? 'unmuteVoice' : 'muteVoice')}</span></button>}
      {captionsAllowed && <button type="button" className="lr-btn lr-switch lr-mark" aria-pressed={captionsOn} data-on={captionsOn} onClick={onCaptions} data-testid="lr-captions">{captionsOn ? <Captions className="lr-icon" aria-hidden="true" /> : <CaptionsOff className="lr-icon" aria-hidden="true" />}<span>{t(language, 'lrCaptions')}</span>{captionsOn && <Check className="lr-icon" aria-hidden="true" />}</button>}
      {captionsAllowed && captionsOn && <button type="button" className="lr-btn" onClick={onCaptionSize} data-testid="lr-caption-size"><ALargeSmall className="lr-icon" aria-hidden="true" /><span>{t(language, 'lrCaptionSize')} {Math.round(CAPTION_SCALES[captionSize] * 100)}%</span></button>}
    </div>
    <div className="lr-scrub">{scrubber}</div>
    {handoff}
  </div>;
}
