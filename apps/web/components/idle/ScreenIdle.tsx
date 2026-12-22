'use client';
// Owns: running the idle rules on a big screen (T102, D080): listening to input, telling the controller what plays, calling the reset when the time is up, and showing the ads after it.
// A visitor's own page mounts nothing here: it never resets and never shows full-screen ads (P2).
// Does not own: the rules (lib/idle-controller.ts), what a reset clears (WayfindingApp), the ads themselves (../ads/AdLayer.tsx, a lazy chunk).
// Tests: tests/integration/screen-idle.test.tsx
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { createIdleController, idleWaitMs, type IdleController, type IdlePhase } from '../../lib/idle-controller';
import { cancelIdle, enqueueIdle, setIdleQueuePaused } from '../../lib/idle-queue';
import { useA11y } from '../a11y/a11y-store';
import type { CardSpeechController } from '../room-popup/cardSpeech';
import type { WokenBy } from '../ads/AdLayer';
import { usePageRole, useVenue } from '../venue/VenueProvider';
import { setIdlePhase, useIdleHeld } from './idleStore';
import { pickVideo } from '../../lib/video-source';

const loadAdLayer = () => import('../ads/AdLayer');
const AdLayer = lazy(loadAdLayer);

/** A voice or video that never reports its end must not keep the screen busy for ever. */
export const MAX_HOLD_MS = 3 * 60_000;
/** The map keeps drawing this long under the ads, so the start view is finished before it stops. */
export const MAP_SETTLE_MS = 2000;
/** A mouse resting on a desk reports tiny moves, and browsers send a move of zero when the page changes under it. Neither is a person. */
const MOVE_PX = 4;

export interface ScreenIdleProps {
  /** A route plays or the floor-change notice shows. */
  playing: boolean;
  /** A route is on the map. */
  routeOpen: boolean;
  speech: CardSpeechController;
  reducedMotion: boolean;
  /** The first map frame is up: only then are the ads fetched ahead. */
  settled: boolean;
  /** The time is up: put everything back to the start. */
  onRest: () => void;
  /** The map is fully covered (true) or needed again (false). */
  onMapAsleep: (asleep: boolean) => void;
}

export function ScreenIdle(props: ScreenIdleProps) {
  return usePageRole()?.kind === 'screen' ? <RunningScreen {...props} /> : null;
}

function RunningScreen({ playing, routeOpen, speech, reducedMotion, settled, onRest, onMapAsleep }: ScreenIdleProps) {
  const { venue } = useVenue(); const { idleSeconds, adsEnabled } = venue.settings;
  const waitMs = idleWaitMs(idleSeconds, useA11y(settings => settings.extendedTimeouts));
  const speaking = useSyncExternalStore(speech.subscribe, () => speech.getState().state === 'playing', () => false);
  const media = useIdleHeld() || speaking;
  const [holdOver, setHoldOver] = useState(false);
  useEffect(() => { setHoldOver(false); if (!media) return; const timer = setTimeout(() => setHoldOver(true), MAX_HOLD_MS); return () => clearTimeout(timer); }, [media]);
  const held = playing || (media && !holdOver);

  const [resting, setResting] = useState(false); const [covered, setCovered] = useState(false); const coveredNow = useRef(false); coveredNow.current = covered;
  // What ended the ads. React may render between two listeners of one event, so the layer cannot rely on hearing the event itself: it is told here, in the same update that closes it.
  const [wokenBy, setWokenBy] = useState<WokenBy>(null);
  const callbacks = useRef({ onRest, onMapAsleep }); callbacks.current = { onRest, onMapAsleep };
  const controller = useRef<IdleController | null>(null);
  const first = useRef({ waitMs, held, routeOpen }); first.current = { waitMs, held, routeOpen };
  useEffect(() => {
    let cause: WokenBy = null;
    const onPhase = (phase: IdlePhase) => { setIdlePhase(phase); setWokenBy(cause); setResting(phase === 'resting'); if (phase === 'resting') callbacks.current.onRest(); };
    const idle = createIdleController({ waitMs: first.current.waitMs, activity: { playing: first.current.held, routeOpen: first.current.routeOpen }, onPhase });
    controller.current = idle; setIdlePhase(idle.phase());
    let at: { x: number; y: number } | null = null;
    const input = (event: Event) => {
      if (event.type === 'pointermove' || event.type === 'pointerdown') {
        const { screenX: x, screenY: y } = event as PointerEvent;
        if (event.type === 'pointermove') { if (!at) { at = { x, y }; return; } if (Math.abs(x - at.x) < MOVE_PX && Math.abs(y - at.y) < MOVE_PX) return; }
        at = { x, y };
      }
      cause = event.type === 'pointerdown' || event.type === 'touchstart' ? 'pointer' : event.type === 'keydown' ? 'key' : null;
      // The key that wakes the page does nothing else.
      if (cause === 'key' && coveredNow.current) { event.preventDefault(); event.stopPropagation(); }
      idle.input(); cause = null;
    };
    const events = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'] as const;
    for (const name of events) window.addEventListener(name, input, { passive: name !== 'keydown', capture: true });
    return () => { for (const name of events) window.removeEventListener(name, input, { capture: true }); idle.stop(); controller.current = null; setIdlePhase('counting'); };
  }, []);
  useEffect(() => { controller.current?.setActivity({ playing: held, routeOpen }); }, [held, routeOpen]);
  useEffect(() => { controller.current?.setWait(waitMs); }, [waitMs]);

  const ads = useMemo(() => adsEnabled ? venue.ads : [], [adsEnabled, venue.ads]);
  const hasAds = ads.length > 0;
  // Fetch the ad code and files ahead, in idle time, so the first ad shows as soon as the screen rests.
  useEffect(() => {
    if (!settled) return;
    enqueueIdle({ key: 'ads:keep', step: () => { void Promise.all([import('../../lib/ad-cache'), Promise.all(ads.map(ad => pickVideo(ad.url, ad.sources)))]).then(([cache, urls]) => cache.keepAdFiles(urls)); if (hasAds) void loadAdLayer().catch(() => {}); return true; } });
    return () => cancelIdle('ads:keep');
  }, [settled, ads, hasAds]);

  // While ads cover the page nothing behind them works: no map frames and no route warm-up (rule 11).
  useEffect(() => {
    if (!covered) return;
    const timer = setTimeout(() => { setIdleQueuePaused(true); callbacks.current.onMapAsleep(true); }, MAP_SETTLE_MS);
    return () => { clearTimeout(timer); setIdleQueuePaused(false); callbacks.current.onMapAsleep(false); };
  }, [covered]);
  const onCovered = useCallback((value: boolean) => setCovered(value), []);
  // Mounted from the first rest on: after a touch the layer still has to swallow the end of that touch.
  const [used, setUsed] = useState(false);
  useEffect(() => { if (resting && hasAds) setUsed(true); }, [resting, hasAds]);
  return used ? <Suspense fallback={null}><AdLayer ads={ads} open={resting && hasAds} wokenBy={wokenBy} reducedMotion={reducedMotion} onCovered={onCovered} /></Suspense> : null;
}
