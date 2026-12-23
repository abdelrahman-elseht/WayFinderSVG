'use client';
// Owns: the draggable route-preview bar (the progress line of the route card, and Low reach's bar): pointer (touch and mouse) and keyboard seeking, the slider semantics, thumb and
// fill position, and the floor-change marks. The thumb moves by writing transforms and ARIA attributes straight to the DOM (and gliding on the compositor during playback), so a drag
// or a playback causes no React render; the parent keeps the real progress in refs (WayfindingApp.tsx).
// Does not own: playback timing or what a seek does to the map (callbacks), the pure maths (scrubberModel.ts).
// Direction: matches the sidebar <progress>: in Arabic (dir=rtl) progress grows from the right edge. Left/Right keys follow the screen.
// Tests: tests/unit/scrubber-model.test.ts, tests/integration/route-scrubber.test.tsx, route-card.test.tsx
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, type KeyboardEvent, type MutableRefObject, type PointerEvent as ReactPointerEvent } from 'react';
import type { Language } from '@wayfinding/map-engine';
import { t } from '@wayfinding/i18n';
import type { RoutePlaybackPart } from './routePlayback';
import { floorAtProgress, floorMarks, percentOf, progressFromPixel, stepForKey, trackFraction } from './scrubberModel';

/** The parent moves the thumb without rendering: `set` parks it, `run` glides it to the end over the remaining playback time. */
export interface ScrubberHandle { set: (progress: number) => void; run: (progress: number, remainingMs: number) => void }

export function RouteScrubber({ parts, language, rtl, value, handle, floorLabel, onScrubStart, onScrub, onScrubEnd }: {
  parts: readonly RoutePlaybackPart[]; language: Language; rtl: boolean;
  /** Progress while nothing is drawing frames (paused, complete): applied when it changes. */
  value: number; handle: MutableRefObject<ScrubberHandle | null>; floorLabel: (floorId: string) => string;
  onScrubStart: () => void; onScrub: (progress: number) => void; onScrubEnd: () => void;
}) {
  const fill = useRef<HTMLSpanElement>(null); const rider = useRef<HTMLSpanElement>(null); const root = useRef<HTMLDivElement>(null); const track = useRef<HTMLDivElement>(null); const readout = useRef<HTMLSpanElement>(null);
  const animations = useRef<Animation[]>([]); const timer = useRef<number | null>(null); const announced = useRef({ percent: -1, floorId: '' }); const current = useRef(value); const pointer = useRef<number | null>(null); const box = useRef({ left: 0, width: 1 });
  const marks = useMemo(() => floorMarks(parts), [parts]);
  const startFloor = parts[0]?.floorId ?? '';
  const textFor = useCallback((progress: number) => {
    const floorId = floorAtProgress(parts, progress) ?? startFloor;
    return `${t(language, 'floor')} ${floorLabel(floorId)}, ${percentOf(progress)}%`;
  }, [parts, language, floorLabel, startFloor]);
  const announce = useCallback((progress: number) => {
    const element = root.current; if (!element) return;
    // ARIA and the readout change only when the whole percent (or the floor) does.
    const percent = percentOf(progress); const floorId = floorAtProgress(parts, progress) ?? startFloor;
    if (percent === announced.current.percent && floorId === announced.current.floorId) return;
    announced.current = { percent, floorId };
    element.setAttribute('aria-valuenow', String(percent));
    element.setAttribute('aria-valuetext', textFor(progress));
    if (readout.current) readout.current.textContent = `${percent}%`;
  }, [textFor, parts, startFloor]);
  const stopRun = useCallback(() => {
    for (const animation of animations.current) animation.cancel();
    animations.current = [];
    if (timer.current !== null) window.clearInterval(timer.current);
    timer.current = null;
  }, []);
  /** Parks the thumb at a progress value (drag, key, pause, stop): two transform writes. */
  const apply = useCallback((progress: number) => {
    stopRun(); current.current = progress;
    if (fill.current) fill.current.style.transform = `scaleX(${progress})`;
    if (rider.current) rider.current.style.transform = `translateX(${trackFraction(progress, rtl) * 100}%)`;
    announce(progress);
  }, [rtl, announce, stopRun]);
  /**
   * Playback: the thumb glides to the end on the compositor (Web Animations, linear) over the remaining time, so playback frames cost the
   * main thread nothing. ARIA and the readout follow at 5 Hz. Any apply() (pause, seek, stop) ends the glide at the exact progress.
   */
  const run = useCallback((progress: number, remainingMs: number) => {
    stopRun(); apply(progress);
    const first = fill.current; const second = rider.current;
    if (!first || !second || typeof first.animate !== 'function' || !(remainingMs > 0)) return;
    const options: KeyframeAnimationOptions = { duration: remainingMs, easing: 'linear', fill: 'forwards' };
    animations.current = [
      first.animate([{ transform: `scaleX(${progress})` }, { transform: 'scaleX(1)' }], options),
      second.animate([{ transform: `translateX(${trackFraction(progress, rtl) * 100}%)` }, { transform: `translateX(${trackFraction(1, rtl) * 100}%)` }], options),
    ];
    const t0 = performance.now();
    timer.current = window.setInterval(() => {
      const now = Math.min(1, progress + (1 - progress) * ((performance.now() - t0) / remainingMs));
      current.current = now; announce(now);
    }, 200);
  }, [apply, announce, rtl, stopRun]);
  // New language, direction or plan: force the next announce to rewrite ARIA text.
  useLayoutEffect(() => { announced.current = { percent: -1, floorId: '' }; }, [textFor, rtl]);
  useLayoutEffect(() => { handle.current = { set: apply, run }; return () => { handle.current = null; }; }, [handle, apply, run]);
  // Re-applies on language, direction, parts and parent value changes. Never while dragging or gliding, so it cannot fight the thumb.
  useLayoutEffect(() => { if (pointer.current === null && animations.current.length === 0) apply(value); }, [value, apply]);
  useEffect(() => () => { pointer.current = null; stopRun(); }, [stopRun]);

  const seekFromX = (clientX: number) => {
    const progress = progressFromPixel(clientX, box.current.left, box.current.width, rtl);
    apply(progress); onScrub(progress);
  };
  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (pointer.current !== null || (event.pointerType === 'mouse' && event.button !== 0)) return;
    const rect = track.current?.getBoundingClientRect(); if (!rect) return;
    box.current = { left: rect.left, width: rect.width };
    pointer.current = event.pointerId;
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* synthetic events have no active pointer */ }
    event.preventDefault(); root.current?.focus({ preventScroll: true });
    root.current?.setAttribute('data-dragging', 'true');
    onScrubStart(); seekFromX(event.clientX);
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => { if (pointer.current === event.pointerId) seekFromX(event.clientX); };
  const finish = (event: ReactPointerEvent<HTMLDivElement>, seek: boolean) => {
    if (pointer.current !== event.pointerId) return;
    if (seek) seekFromX(event.clientX);
    pointer.current = null;
    root.current?.removeAttribute('data-dragging');
    try { event.currentTarget.releasePointerCapture(event.pointerId); } catch { /* already released */ }
    onScrubEnd();
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const next = stepForKey(current.current, event.key, rtl);
    if (next === null) return;
    event.preventDefault();
    onScrubStart(); apply(next); onScrub(next); onScrubEnd();
  };

  return <div className={`route-scrubber${rtl ? ' is-rtl' : ''}`} data-testid="route-scrubber">
    <span className="scrubber-readout" ref={readout} aria-hidden="true" />
    <div ref={root} className="scrubber-hit" role="slider" tabIndex={0} aria-label={t(language, 'scrubberLabel')} aria-orientation="horizontal" aria-valuemin={0} aria-valuemax={100}
      data-testid="route-scrubber-slider" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={event => finish(event, true)} onPointerCancel={event => finish(event, false)}
      onLostPointerCapture={event => finish(event, false)} onKeyDown={onKeyDown}>
      <div ref={track} className="scrubber-track">
        {/* The painted line has its own box: the route card clips it to its rounded top corners without clipping the thumb. */}
        <span className="scrubber-line"><span ref={fill} className="scrubber-fill" /></span>
        {marks.map(mark => <span key={`${mark.floorId}-${mark.progress}`} className="scrubber-mark" data-testid="scrubber-floor-mark" style={{ left: `${trackFraction(mark.progress, rtl) * 100}%` }} title={t(language, 'scrubberFloorChange')}>
          <b>{floorLabel(mark.floorId)}</b>
        </span>)}
        {marks.length > 0 && <span className="scrubber-start-floor" data-testid="scrubber-start-floor" style={{ left: `${trackFraction(0, rtl) * 100}%` }}><b>{floorLabel(startFloor)}</b></span>}
        <span ref={rider} className="scrubber-rider"><span className="scrubber-thumb" /></span>
      </div>
    </div>
  </div>;
}
