'use client';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { startTransition, type MutableRefObject, useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, ArrowUpRight, Building2, Check, ChevronDown, Headphones, Info, Layers, LocateFixed, MapPin, Minus, Plus, RotateCcw, RotateCw, Search, Square, Tag, Volume2, VolumeX, X } from 'lucide-react';
import type { Floor, FloorBundle, FloorData, Language, NavigationGraph, Point, RouteResult, Room, RoomContent } from '@wayfinding/map-engine';
import { searchRooms } from '@wayfinding/search';
import { getDirection, t } from '@wayfinding/i18n';
import { createBrowserTTS, type TTSService } from '@wayfinding/audio';
import { createRouteVoice, HOLD_CAP_MS } from '../lib/route-voice';
import { findRoute } from '@wayfinding/routing';
import { createRouteSmoother, routeProtectedPoints, type VisualRoute } from '../../../packages/routing/src/visual-route';
import { routeSmootherFor } from '../lib/route-smoother-cache';
import { smoothPartCached, speculationSteps } from '../lib/route-prep';
import { prefetchFloorPayload, takePrefetchedFloorPayload } from '../lib/floor-bundle-prefetch';
import { cancelIdle, enqueueIdle } from '../lib/idle-queue';
import { speculateInWorker, warmRouteWorkerGraphInBackground } from '../lib/route-worker/route-worker-client';
import { keyVisual } from './map-render/routeReveal';
import { createRideResolver, leaveVisual, rideVisual, wallClearance } from './map-render/escalatorRide';
import { playbackPlanDuration, playbackPlanPosition, routePlaybackPlan, type PlaybackPhase, type RoutePlaybackPart } from './routePlayback';
import { SignLanguageDialog } from './SignLanguageDialog';
import { isPlaceholderVideo } from './RoomContentPresentation';
import { RoomPopup, useNarrowSheet } from './room-popup/RoomPopup';
import { createPopupBridge } from './room-popup/popupBridge';
import { pauseCardMedia } from './room-popup/media-playback';
import { buildCardSpeech, createCardSpeech, type CardSpeechController } from './room-popup/cardSpeech';
import type { WayOption } from './room-popup/WayChoice';
import { RouteScrubber, type ScrubberHandle } from './RouteScrubber';
import { RouteCard } from './route-card/RouteCard';
import { RouteCaptions } from './RouteCaptions';
import { FloorSwitch } from './FloorSwitch';
import './quick/quick-narrow.css';
import './quick/side-layout.css';
import { LanguageSwitch } from './language/LanguageSwitch';
import { PlaceSearch } from './search/PlaceSearch';
import { PlacePanel } from './search/PlacePanel';
import { categoryChoices, categoryTree, placesInCategoryNamed } from '../lib/place-categories';
import { FloorChangeNotice } from './FloorChangeNotice';
import { onwardAt, planSteps, progressAtStep, stepIndexAt, voiceIndexAt, type RouteStep } from '../lib/route-steps';
import { playbackFor, prepareChoiceSteps } from '../lib/choice-prep';
import type { KioskSettings } from '../lib/kiosk-settings-store';
import type { FacilityType, PublicClosure } from '../lib/venue';
import { curationForFloor, defaultSteppingCuration, filterSteppable } from '../lib/low-reach-curation';
import { verticalLinks } from '../lib/multi-floor-navigation';
import { closedAreasOn, type JourneyInput } from '../lib/journey';
import { blockingClosure, closureOn, wayStates } from '../lib/closure-status';
import { casingCentre, casingOf, landingNames } from '../lib/landing-names';
import { closureSentence, closureWords, detourSentence } from './closures/closure-text';
import { MaintenanceDialog } from './closures/MaintenanceDialog';
import { ClosureLine } from './closures/ClosureLine';
import { useRouteClosures, useSimilarPlaces } from './closures/useRouteClosures';
import { QuickActions } from './a11y/QuickActions';
import { ScreenIdle } from './idle/ScreenIdle';
import { IdleNotice } from './idle/IdleNotice';
import { usePageRole, useVenue } from './venue/VenueProvider';
import type { ClosureMark } from './map-render/ClosureMarks';
import { KeyboardNav, type KbRouteState } from './a11y/KeyboardNav';
import { a11yStore, useA11y, useLiftOnly } from './a11y/a11y-store';
import { SignLabel } from './a11y/AltText';
import { SPEECH_RATES } from './a11y/settings-model';
import { publicRoomsFor } from '../lib/public-rooms';
import { listedRooms, withSelectedRoom } from '../lib/listing-visibility';
import { roomName } from '../lib/display-name';
import { isListedPoint, isPointPlace, pointPlaces } from '../lib/places';
import type { RouteEnds } from '../lib/point-graph';
import { applyPlaces, applyPlacesToDirectory } from '../lib/apply-places';
import { blockLabel, destinationBlock } from '../lib/destination-block';
import { liveOffers } from '../lib/live-offers';
import { OfferList, type ShownOffer } from './offers/OfferList';
import { OfferMark, OfferMarksProvider, NO_OFFER_MARKS } from './offers/OfferMark';
import { PlaceLogo } from './PlaceLogo';
import { QuickPlaces } from './quick/QuickPlaces';
import { facilityPlaces, QUICK_KINDS } from '../lib/quick-places';
import { similarCandidates } from '../lib/similar-places';
import { nearestPlace, nearestPlaces } from '../lib/nearest-place';
import { LowReachToggle } from './low-reach/LowReachToggle';
import { LowReachStrip, type LowReachView } from './low-reach/LowReachStrip';
import { MapPane } from './low-reach/MapPane';
import { FindPane } from './low-reach/FindPane';
import { ViewHead } from './low-reach/ViewHead';
import { DockedRoomCard } from './low-reach/DockedRoomCard';
import { useLowReach } from './low-reach/useLowReach';
import { createPadBridge } from './map-render/padBridge';
import { startAddress } from '../lib/page-role';
import { usePageSource } from './venue/page-source';
import type { PhoneEntry } from '../lib/phone-entry';
import { routeLinkPath } from '../lib/route-link';
import { forgetRoute, savedRoute, saveRoute, type SavedRoute } from '../lib/saved-route';
import { usePhoneLayout } from './phone/usePhoneLayout';
import { useHandheld } from './phone/useHandheld';
import { WheelchairButton } from './a11y/WheelchairButton';
import { legPoints } from './phone/phone-leg';
import { p } from './phone/strings';
import type { PhoneRoute } from './phone/PhoneSheet';
import { track } from '../lib/track';
import { UsageTracking, type ScannedCode } from './UsageTracking';
// Stable empties keep the memo chains below from recomputing on every render.
const DEFAULT_SETTINGS: KioskSettings = { captionsEnabled: true, voiceEnabled: true, brailleEnabled: false, signsEnabled: false, lowReachStripHeight: 45, lowReachStepping: defaultSteppingCuration() };
const EMPTY_POINTS: Point[] = [];
const EMPTY_PARTS: RoutePlaybackPart[] = [];
const EMPTY_STEPS: RouteStep[] = [];
const EMPTY_FEATURES: never[] = [];
const EMPTY_VISUAL: VisualRoute = { points: EMPTY_POINTS, sourceDistances: [], sourceLength: 0 };
const FloorMap = dynamic(() => import('./FloorMap'), { ssr: false });
// Feature 3: a phone never downloads the big screen's code panel, and a screen never downloads the phone's sheet or its ad.
const PhoneSheet = dynamic(() => import('./phone/PhoneSheet').then(module => module.PhoneSheet));
const PhoneAd = dynamic(() => import('./phone/PhoneAd'), { ssr: false });
const HandoffCode = dynamic(() => import('./qr/HandoffCode'), { ssr: false });
function warmScene(bundle: FloorBundle, language: Language, front: boolean) {
  const { floorData } = bundle;
  void import('./FloorMap').then(({ warmFloorScene }) => warmFloorScene(floorData.floor, publicRoomsFor(floorData.rooms, floorData.building.id), bundle.contents, floorData.mapFeatures, language, front)).catch(() => {});
}
/** Dev and test only: records every speak/stop with a timestamp on window.__ttsLog. Production builds drop it. */
function withDevLog(service: TTSService): TTSService {
  if (process.env.NODE_ENV === 'production' || typeof window === 'undefined') return service;
  const log: { at: number; op: string; text?: string; language?: string; muted?: boolean; startAt?: number }[] = [];
  (window as unknown as { __ttsLog?: unknown }).__ttsLog = log;
  let muted = false;
  return {
    isSupported: () => service.isSupported(),
    setMuted: value => { muted = value; log.push({ at: performance.now(), op: value ? 'mute' : 'unmute' }); service.setMuted(value); },
    setRate: rate => { log.push({ at: performance.now(), op: `rate:${rate}` }); service.setRate?.(rate); },
    stop: () => { log.push({ at: performance.now(), op: 'stop' }); service.stop(); },
    speak: (text, language, options) => { log.push({ at: performance.now(), op: 'speak', text, language, muted, startAt: options?.startAt }); service.speak(text, language, options); },
    hasVoice: language => service.hasVoice?.(language) ?? null,
    onVoicesChanged: listener => service.onVoicesChanged?.(listener) ?? (() => {}),
  };
}
/** Per quick type: none on the shown floor, or one is there but no route leads to it. Exits are only where they are, so they are never asked about (D168). */
/** A press of the map's zoom or turn buttons is a move by the visitor (D174); FloorMap marks the drags and pinches. */
const markMapMoved = (from: Element) => from.closest('.wayfinding-app')?.setAttribute('data-map-moved', '');
const QUICK_NONE = {
  'toilet-men': ['quickNoneMen', 'quickBlockedMen'], 'toilet-women': ['quickNoneWomen', 'quickBlockedWomen'], prayer: ['quickNonePrayer', 'quickBlockedPrayer'],
  atm: ['quickNoneAtm', 'quickBlockedAtm'], security: ['quickNoneSecurity', 'quickBlockedSecurity'], info: ['quickNoneInfo', 'quickBlockedInfo'],
} as const;
type DirectoryRoom = Pick<Room, 'id' | 'code' | 'buildingId' | 'floorId' | 'name' | 'category' | 'centroid' | 'doorNodeId' | 'aliases' | 'public' | 'navigationPartial' | 'navigationNote' | 'geometryStatus' | 'contentRef' | 'availability' | 'place'>;
type FloorDirectory = { floor: Floor; rooms: DirectoryRoom[]; kiosks: FloorData['kiosks']; navigationDefaults: FloorData['navigationDefaults']; revision: string };
/** The share of the canvas the building takes on the main screen: the rest shows the ground and trees around it whole, with no cut edge. */
const MAP_GROUND_MARGIN = .88;
const copy = { en: { brand: 'NAID', wayfinding: 'CAMPUS WAYFINDING', welcome: 'Where would you like to go?', explore: 'Explore the ground floor', all: 'All spaces', spaces: 'spaces', browse: 'Browse', navigate: 'Navigate', floorNote: 'Find your way to every destination.', selectedDetails: 'DESTINATION DETAILS', resetKiosk: 'Reset to kiosk', plan: 'Plan your visit', sourcePreview: 'Drawing detail', category: 'Filter by category' }, ar: { brand: 'الأكاديمية', wayfinding: 'دليل التنقل في الحرم', welcome: 'إلى أين تريد الذهاب؟', explore: 'استكشف الدور الأرضي', all: 'جميع المساحات', spaces: 'مساحات', browse: 'استكشاف', navigate: 'التنقل', floorNote: 'الطريق إلى كل الوجهات.', selectedDetails: 'تفاصيل الوجهة', resetKiosk: 'العودة إلى الكشك', plan: 'خطط لزيارتك', sourcePreview: 'تفصيل من الرسم', category: 'تصفية حسب الفئة' } };

export function WayfindingApp({ entry, floorData, graph, contents, floorBundle, initialGraphLoaded = true, floorDirectories, initialRevision, floorBundles: suppliedFloorBundles, routeGraph: suppliedRouteGraph, floorOptions, audioService, configuredKioskId, homeFloorId, settings = DEFAULT_SETTINGS }: { /** A scanned address (feature 3): what the page opens with. */ entry?: PhoneEntry; floorData?: FloorData; graph?: NavigationGraph; contents?: RoomContent[]; floorBundle?: FloorBundle; initialGraphLoaded?: boolean; floorDirectories?: FloorDirectory[]; initialRevision?: string; floorBundles?: FloorBundle[]; routeGraph?: NavigationGraph; floorOptions?: Floor[]; audioService?: TTSService; configuredKioskId?: string; /** Floor a fresh load shows; Reset returns to it. */ homeFloorId?: string; settings?: KioskSettings }) {
  const router = useRouter();
  // Memoised: a fresh object per render would recreate `directories` and re-run its revision-reset effect forever.
  const initialBundle = useMemo(() => floorBundle ?? suppliedFloorBundles?.[0] ?? (floorData && graph && contents ? { floorData, graph, contents } : null), [floorBundle, suppliedFloorBundles, floorData, graph, contents]);
  if (!initialBundle) throw new Error('WayfindingApp requires a floor bundle');
  // Shops from the CMS (D091): floors and directories are kept as the server sent them, and everything below reads them with the shops applied.
  const { places, roomTags } = useVenue().venue;
  const sourceDirectories = useMemo<FloorDirectory[]>(() => floorDirectories ?? (suppliedFloorBundles ?? [initialBundle]).map(bundle => ({
    floor: bundle.floorData.floor,
    rooms: bundle.floorData.rooms,
    kiosks: bundle.floorData.kiosks,
    navigationDefaults: bundle.floorData.navigationDefaults,
    revision: '',
  })), [floorDirectories, suppliedFloorBundles, initialBundle]);
  const directories = useMemo(() => sourceDirectories.map(directory => applyPlacesToDirectory(directory, places)), [sourceDirectories, places]);
  const availableFloors = floorOptions ?? directories.map(directory => directory.floor);
  const defaultOriginDirectory = directories.find(directory => directory.floor.id === 'GF') ?? directories[0];
  const [language, setLanguage] = useState<Language>(entry?.language ?? 'en');
  const [readyDrawing, setReadyDrawing] = useState<string | null>(null);
  const [buildingId] = useState(initialBundle.floorData.building.id); const [floorId, setFloorId] = useState(initialBundle.floorData.floor.id);
  const [revisionOverrides, setRevisionOverrides] = useState<Map<string, string>>(() => new Map());
  const [sourceBundles, setBundles] = useState<FloorBundle[]>(() => suppliedFloorBundles ?? [initialBundle]);
  const bundles = useMemo(() => sourceBundles.map(bundle => applyPlaces(bundle, places, roomTags)), [sourceBundles, places, roomTags]);
  const [loadedGraphFloorIds, setLoadedGraphFloorIds] = useState<Set<string>>(() => new Set(
    suppliedFloorBundles?.map(bundle => bundle.floorData.floor.id)
      ?? (initialGraphLoaded ? [initialBundle.floorData.floor.id] : []),
  ));
  const loadedGraphFloorIdsRef = useRef(loadedGraphFloorIds);
  loadedGraphFloorIdsRef.current = loadedGraphFloorIds;
  const floorRevision = (id: string) => revisionOverrides.get(id) ?? directories.find(directory => directory.floor.id === id)?.revision ?? '';
  const loadedGraphRevisions = useRef(new Map([...loadedGraphFloorIds].map(id => [id, directories.find(directory => directory.floor.id === id)?.revision || initialRevision || ''])));
  const graphIsCurrent = (id: string) => {
    if (!loadedGraphFloorIdsRef.current.has(id)) return false;
    const currentRevision = floorRevision(id);
    return !currentRevision || loadedGraphRevisions.current.get(id) === currentRevision;
  };
  const preview = usePageSource();
  const floorUrl = (id: string) => {
    const revision = floorRevision(id);
    if (preview) return preview.navigationUrl(id, revision);
    return revision ? `/api/navigation/${id}?revision=${encodeURIComponent(revision)}` : `/api/navigation/${id}`;
  };
  const bundleRequests = useRef(new Map<string, Promise<FloorBundle>>());
  const [bundleLoadError, setBundleLoadError] = useState<string | null>(null);
  const ensureFloorBundle = useCallback((requestedFloorId: string): Promise<FloorBundle> => {
    const loaded = bundles.find(bundle => bundle.floorData.floor.id === requestedFloorId);
    if (loaded && graphIsCurrent(requestedFloorId)) return Promise.resolve(loaded);
    const pending = bundleRequests.current.get(requestedFloorId);
    if (pending) return pending;
    const directory = directories.find(item => item.floor.id === requestedFloorId);
    if (!directory) return Promise.reject(new Error(`Unknown floor ${requestedFloorId}`));
    const url = floorUrl(requestedFloorId);
    const prefetched = takePrefetchedFloorPayload(url);
    const request = (prefetched ?? fetch(url).then(async response => ({ status: response.status, payload: await response.json() as { revision?: string; bundle?: FloorBundle } }))).then(async ({ status, payload }) => {
      if (status < 200 || (status > 299 && status !== 409)) throw new Error(`Could not load floor ${requestedFloorId}`);
      const nextBundle = payload.bundle;
      if (typeof payload.revision !== 'string' || !nextBundle
        || nextBundle.floorData.floor.id !== requestedFloorId
        || nextBundle.floorData.building.id !== buildingId
        || !Array.isArray(nextBundle.graph.nodes) || !Array.isArray(nextBundle.graph.edges)
        || !Array.isArray(nextBundle.contents)) throw new Error(`Invalid floor bundle ${requestedFloorId}`);
      if (status === 409) {
        setRevisionOverrides(current => new Map(current).set(requestedFloorId, payload.revision!));
        router.refresh();
      }
      setBundles(current => current.some(bundle => bundle.floorData.floor.id === requestedFloorId)
        ? current.map(bundle => bundle.floorData.floor.id === requestedFloorId ? nextBundle : bundle)
        : [...current, nextBundle]);
      loadedGraphFloorIdsRef.current = new Set(loadedGraphFloorIdsRef.current).add(requestedFloorId);
      setLoadedGraphFloorIds(loadedGraphFloorIdsRef.current);
      loadedGraphRevisions.current.set(requestedFloorId, payload.revision!);
      return nextBundle;
    }).finally(() => bundleRequests.current.delete(requestedFloorId));
    bundleRequests.current.set(requestedFloorId, request);
    return request;
  }, [bundles, directories, buildingId, revisionOverrides, router]);
  useEffect(() => { setRevisionOverrides(new Map()); }, [sourceDirectories]);
  // Once the first map frame is up, fetch the floors' data into memory (not into state, so routing sees the same floors as before)
  // and build each floor's route smoother in idle slices. A later tap then finds both ready.
  const phone = usePhoneLayout(!!entry); const inHand = useHandheld() || phone;
  useEffect(() => {
    if (!readyDrawing) return;
    // A phone gets only the floor on show; the route effects below ask for the other floor when a route needs it (T303).
    const ids = phone ? [floorId] : [floorId, ...directories.map(directory => directory.floor.id).filter(id => id !== floorId)];
    for (const id of ids) {
      if (graphIsCurrent(id)) {
        // Loaded floors go to the route worker too (D032): it fetches the same payload itself and keeps its own graph copy.
        const loaded = bundles.find(bundle => bundle.floorData.floor.id === id);
        if (loaded) warmRouteWorkerGraphInBackground(id, floorUrl(id), loaded.graph);
        continue;
      }
      prefetchFloorPayload(floorUrl(id), ({ payload }) => {
        const bundle = payload.bundle;
        if (bundle?.graph) warmRouteWorkerGraphInBackground(id, floorUrl(id), bundle.graph);
        if (bundle?.graph) enqueueIdle({ key: `smoother:${id}`, step: () => { routeSmootherFor(bundle.graph, id); return true; } });
        if (bundle && id !== floorIdRef.current) warmScene(applyPlaces(bundle, places, roomTags), languageRef.current, false);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readyDrawing, directories]);
  useEffect(() => {
    if (!floorBundle || !initialRevision) return;
    setBundles([floorBundle]);
    const loadedIds = initialGraphLoaded ? new Set([floorBundle.floorData.floor.id]) : new Set<string>();
    loadedGraphFloorIdsRef.current = loadedIds;
    setLoadedGraphFloorIds(loadedIds);
    loadedGraphRevisions.current = new Map(initialGraphLoaded ? [[floorBundle.floorData.floor.id, initialRevision]] : []);
    bundleRequests.current.clear();
  }, [floorBundle, initialGraphLoaded, initialRevision]);
  const homeOriginFloorId = directories.find(directory => directory.kiosks.some(item => item.id === configuredKioskId))?.floor.id ?? defaultOriginDirectory.floor.id;
  const [originFloorId, setOriginFloorId] = useState(homeOriginFloorId);
  const [selectedId, setSelectedId] = useState<string | null>(null); const [customStartId, setCustomStartId] = useState<string | null>(entry?.startId ?? null); const [destinationId, setDestinationId] = useState<string | null>(entry?.destinationId ?? null);
  // A route is computed and played only while armed: choosing a destination or Go here arms it, changing the start (or clearing the route) disarms it, so the visitor presses Go for the new route.
  const [routeArmed, setRouteArmed] = useState(!!entry?.destinationId);
  // A scanned address names "elevator" or "escalator"; one made before D094 names one lift, which nothing here matches, so the visitor is asked.
  const [selectedTransitionId, setSelectedTransitionId] = useState<WayOption['id'] | null>((entry?.transitionId ?? null) as WayOption['id'] | null); const scannedTransition = useRef(!!entry?.transitionId);
  const [signLanguageRoomId, setSignLanguageRoomId] = useState<string | null>(null);
  const liftOnly = useLiftOnly(); // the wheelchair card (a11y/cards-model.ts): the lift, without asking
  const [query, setQuery] = useState(''); const [category, setCategory] = useState('all'); /* a Room.category, or a category of the published list (D163) */ const [mode, setMode] = useState<'browse' | 'navigate' | 'offers'>('navigate');
  const [journeyStarted, setJourneyStarted] = useState(false);
  const [playbackPhase, setPlaybackPhase] = useState<PlaybackPhase>('idle'); const [playbackProgress, setPlaybackProgress] = useState(0); const [followCamera, setFollowCamera] = useState(true); const [followView, setFollowView] = useState(true); const [cardExpanded, setCardExpanded] = useState(false);
  const [playbackRouteKey, setPlaybackRouteKey] = useState('');
  /** Counts every Go there: asking again for the route already shown must restart it exactly like a new route (the key alone does not change then). */
  const [routeRequest, setRouteRequest] = useState(0);
  // Floor-change notice (D049): shown once per floor change per playback; playback is paused while it shows (noticePaused) and resumes when it ends.
  // Set when a quick press asks before leaving the shown floor (D168); the next choice, floor change or Reset drops it.
  const [quickAsk, setQuickAsk] = useState<{ type: keyof typeof QUICK_NONE; shown: string; blocked: boolean; keyboard: boolean; choices: { id: string; floorId: string; to: 'go' | 'you' | 'floor' }[] } | null>(null);
  const [floorNotice, setFloorNotice] = useState<{ floorId: string } | null>(null); const noticePaused = useRef(false); const noticeShown = useRef(new Set<string>());
  const playbackTimer = useRef<number | null>(null); const playbackStartedAt = useRef(0);
  // Per-frame playback state lives in refs: the map reads it in its render loop, so React renders only at coarse points.
  const liveProgress = useRef(0); const liveReveal = useRef(0) as MutableRefObject<number> & { key?: number }; const livePartIndex = useRef(-1);
  const playbackPartsRef = useRef<RoutePlaybackPart[]>(EMPTY_PARTS);
  // Scrubber: dragging pauses playback, writes the same refs the frame loop writes, and resumes from where it was released.
  const [scrubbing, setScrubbing] = useState(false);
  const scrubbingRef = useRef(false); const scrubWasPlaying = useRef(false); const scrubberHandle = useRef<ScrubberHandle | null>(null);
  const phaseRef = useRef<PlaybackPhase>('idle'); const durationRef = useRef(0); const floorIdRef = useRef(''); const renderCount = useRef(0); renderCount.current += 1;
  const role = usePageRole(); const { venue, revision: venueRevision, today, setInUse, checkNow } = useVenue();
  // Updates wait while a visitor's choices are on screen (T005).
  const inUse = !!destinationId || !!selectedId || !!customStartId || !!query || playbackPhase === 'playing' || playbackPhase === 'paused';
  useEffect(() => { setInUse(inUse); }, [inUse, setInUse]);
  // The route is not held up for the answer; a closure on it is then told by the dialog below (T807).
  useEffect(() => { if (routeArmed && destinationId) void checkNow(); }, [routeArmed, destinationId, routeRequest, checkNow]);
  const muted = useA11y(setting => setting.voiceMuted); const setMuted = useCallback((next: boolean | ((current: boolean) => boolean)) => a11yStore.set({ voiceMuted: typeof next === 'function' ? next(a11yStore.get().voiceMuted) : next }), []);
  const phoneRef = useRef(phone); phoneRef.current = phone;
  const captionsOn = useA11y(setting => setting.captions); const motionReduced = useA11y(setting => setting.reducedMotion); const speechRate = useA11y(setting => SPEECH_RATES[setting.speechRate]);
  const [audioSupported, setAudioSupported] = useState(true); const [accessibleOnly, setAccessibleOnly] = useState(entry?.accessibleOnly ?? false); const [zoom, setZoom] = useState(1); const [zoomNudge, setZoomNudge] = useState({ n: 0, factor: 1 }); const [reset, setReset] = useState(0); const [turn, setTurn] = useState(0); const [flatMap, setFlatMap] = useState(false); const [kioskResets, setKioskResets] = useState(0); const [kbDriven, setKbDriven] = useState(false);
  // A big screen (spec 004, D080): `visit` counts the visitors a screen has started over for; `mapAsleep` is true while ads cover the map.
  const [visit, setVisit] = useState(0); const [kbReset, setKbReset] = useState(false); const [mapAsleep, setMapAsleep] = useState(false);
  const isScreen = role?.kind === 'screen'; const screenLanguage = venue.settings.defaultLanguage;
  useEffect(() => { if (isScreen) setLanguage(screenLanguage); }, [isScreen]); // eslint-disable-line react-hooks/exhaustive-deps
  const [directoryCollapsed, setDirectoryCollapsed] = useState(true); const [followPopupClosed, setFollowPopupClosed] = useState(false);
  const audio = useRef<TTSService | null>(null); const c = copy[language];
  // Card speech (F2/F4): the store holds playing/paused/stopped and the spoken char index for the highlight. Start again, Play (also after a pause) and tap-to-seek on the card go through
  // cardControls, which keeps the existing rule that card speech never runs over route narration (phase 'playing') or after the journey started.
  const cardSpeech = useMemo(() => createCardSpeech(() => audio.current), []);
  const routeVoice = useMemo(() => createRouteVoice(() => audio.current, pauseCardMedia), []);
  /** The installed voices have none for this language: nothing is spoken, and the arrow is neither slowed nor held. */
  const [voiceMissing, setVoiceMissing] = useState(false); const voiceActiveRef = useRef(true);
  /** The arrow is waiting where the next cue starts, for the cue before it. */
  const hold = useRef<{ cue: number; since: number; still: boolean }>({ cue: -2, since: 0, still: false });
  const cardGuard = useRef({ journeyStarted: false }); cardGuard.current.journeyStarted = journeyStarted;
  const cardControls = useMemo<CardSpeechController>(() => ({ ...cardSpeech, speak: (text, lang, startAt) => { if (phaseRef.current !== 'playing' && !cardGuard.current.journeyStarted) { audio.current?.setMuted(a11yStore.get().voiceMuted); /* Listen unmutes and speaks in the same tap */ cardSpeech.speak(text, lang, startAt); } } }), [cardSpeech]);
  // The phone counts its own steps: two turns close together share one moment of the playback, and the caption would skip the first.
  const [phoneStep, setPhoneStep] = useState(0);
  const [captionIndex, setCaptionIndex] = useState(0); const captionIndexRef = useRef(0); const voicedIndexRef = useRef(-1); const [captionOnward, setCaptionOnward] = useState(false); const onwardRef = useRef(false); const arrivalCue = useRef<(() => void) | null>(null);
  const stepsRef = useRef<RouteStep[]>(EMPTY_STEPS); const planRef = useRef(planSteps(EMPTY_STEPS, EMPTY_PARTS, 'en', false)); const languageRef = useRef<Language>('en'); const voiceOnRef = useRef(true);
  const currentBundle = bundles.find(bundle => bundle.floorData.floor.id === floorId) ?? applyPlaces(initialBundle, places, roomTags);
  const originDirectory = directories.find(directory => directory.floor.id === originFloorId) ?? defaultOriginDirectory;
  const activeFloor = currentBundle.floorData;
  const activeGraph = currentBundle.graph;
  const activeContents = currentBundle.contents;
  const allRooms = useMemo(() => directories.flatMap(directory => directory.rooms).filter(room => room.public && room.buildingId === buildingId), [directories, buildingId]);
  const floorLabelFor = useCallback((id: string) => id, []);
  const floorName = (id: string) => directories.find(directory => directory.floor.id === id)?.floor.name[language] ?? id;
  // Points without a block (feature 2) are places like rooms from here on: `allPlaces` finds one by id, the lists and the map get the listed ones.
  const points = useMemo(() => pointPlaces(venue.points, buildingId, id => directories.find(directory => directory.floor.id === id)?.floor.name[language] ?? id), [venue.points, buildingId, directories, language]);
  const listedPoints = useMemo(() => points.filter(place => isListedPoint(place.venuePoint)), [points]);
  const allPlaces = useMemo(() => [...allRooms, ...points], [allRooms, points]);
  const allContents = useMemo(() => bundles.flatMap(bundle => bundle.contents), [bundles]);
  const rooms = useMemo(() => publicRoomsFor(activeFloor.rooms, buildingId), [activeFloor.rooms, buildingId]);
  const floorPlaces = useMemo(() => [...rooms, ...points.filter(place => place.floorId === floorId)], [rooms, points, floorId]);
  const floorMarkers = useMemo(() => listedPoints.filter(place => place.floorId === floorId), [listedPoints, floorId]);
  const selected = floorPlaces.find(room => room.id === selectedId) ?? null;
  const rawSelectedContent = selected ? allContents.find(item => item.id === selected.contentRef) : null;
  const selectedContent = rawSelectedContent && isPlaceholderVideo(rawSelectedContent) ? { ...rawSelectedContent, signLanguageVideo: undefined } : rawSelectedContent;
  const signLanguageRoom = signLanguageRoomId ? rooms.find(room => room.id === signLanguageRoomId) ?? null : null;
  const rawSignLanguageContent = signLanguageRoom ? allContents.find(item => item.id === signLanguageRoom.contentRef) : null;
  const signLanguageContent = rawSignLanguageContent && !isPlaceholderVideo(rawSignLanguageContent) ? rawSignLanguageContent : null;
  // What the card says aloud: name, code, the full description and the notes under More, built by the same function the card renders its highlighted words from.
  const speechText = useMemo(() => !selected ? '' : isPointPlace(selected) ? `${selected.name[language]}. ${selected.code}.` : buildCardSpeech(selected, rawSelectedContent, language).text, [selected, rawSelectedContent, language]);
  // D061: lists offer only destinations (no corridors, stairs, lobbies, storage, IT and service rooms); the map, `rooms` and `allRooms` keep every block.
  const listedFloorRooms = useMemo(() => listedRooms(rooms), [rooms]);
  const listedAllRooms = useMemo(() => [...listedRooms(allRooms), ...listedPoints], [allRooms, listedPoints]);
  // The list shows the floor on display; a search covers every floor (T205), with this floor's places first among equals.
  const searching = query.trim() !== '';
  // Typed: the places whose name or code matches, then those of a category the words name. Low reach and the phone also narrow by the category filter.
  const found = useMemo(() => {
    const here = [...listedFloorRooms, ...floorMarkers];
    const places = searching ? [...here, ...(listedAllRooms as Room[]).filter(room => room.floorId !== floorId)] : here;
    const hits = searchRooms(places, query, language); const ids = new Set(hits.map(room => room.id));
    return [...hits, ...placesInCategoryNamed(places, query, venue.categories).filter(room => !ids.has(room.id))];
  }, [listedFloorRooms, floorMarkers, listedAllRooms, floorId, searching, query, language, venue.categories]);
  const results = useMemo(() => {
    if (category === 'all') return found;
    const inChosen = new Set(categoryChoices(categoryTree(found, venue.categories), 'en').find(item => item.id === category)?.places);
    return found.filter(room => inChosen.has(room));
  }, [found, category, venue.categories]);
  const categories = useMemo(() => [...new Set([...listedFloorRooms, ...floorMarkers].map(room => room.category))], [listedFloorRooms, floorMarkers]);
  const kiosk = originDirectory.kiosks.find(item => item.buildingId === buildingId && item.floorId === originFloorId && (configuredKioskId ? item.id === configuredKioskId : originDirectory.kiosks.length === 1));
  const kioskNode = kiosk?.status === 'confirmed' ? kiosk.nodeId : null;
  const originRooms = originDirectory.rooms;
  const defaultStartRoom = originRooms.find(room => room.id === originDirectory.navigationDefaults?.startRoomId) ?? null;
  // Where this screen stands, once staff have placed it (4.1): its start until the visitor picks another, and again after a reset.
  const screenId = role?.kind === 'screen' ? role.screenId : null;
  const screenPlace = screenId ? points.find(place => place.venuePoint.screenId === screenId) ?? null : null;
  const startRoom = customStartId ? allPlaces.find(room => room.id === customStartId) ?? null : screenPlace ?? (kioskNode ? null : defaultStartRoom);
  const startDoor = customStartId || screenPlace ? startRoom?.doorNodeId ?? null : kioskNode ?? defaultStartRoom?.doorNodeId ?? null;
  const defaultStartLabel = screenPlace ? `${roomName(screenPlace, language)} (${t(language, 'defaultStart')})` : kioskNode ? t(language, 'kiosk') : defaultStartRoom ? `${roomName(defaultStartRoom, language)} (${t(language, 'defaultStart')})` : t(language, 'chooseStart');
  const destinationRoom = allPlaces.find(room => room.id === destinationId) ?? null;
  // Both languages: the arrival step says the name, on screen and aloud (route-steps.ts).
  const destinationName = useMemo(() => destinationRoom ? { en: roomName(destinationRoom, 'en'), ar: roomName(destinationRoom, 'ar') } : undefined, [destinationRoom?.name, destinationRoom?.place]); // eslint-disable-line react-hooks/exhaustive-deps
  // A start or destination chosen by tapping a hidden block (stairs, storage...) must still show in its select.
  const startOptions = useMemo(() => [...withSelectedRoom(allRooms, customStartId), ...points.filter(place => isListedPoint(place.venuePoint) || place.id === customStartId)], [allRooms, points, customStartId]);
  const destinationOptions = useMemo(() => [...withSelectedRoom(allRooms, destinationId), ...points.filter(place => isListedPoint(place.venuePoint) || place.id === destinationId)], [allRooms, points, destinationId]);
  const optionLabel = (place: DirectoryRoom) => isPointPlace(place) ? `${roomName(place, language)} · ${place.code}` : `${roomName(place, language)} — ${place.code} · ${floorName(place.floorId)}`;
  const startPoint = isPointPlace(startRoom) ? startRoom.venuePoint : undefined;
  const partialRoute = Boolean(startRoom?.navigationPartial || destinationRoom?.navigationPartial);
  const startFloorId = startRoom?.floorId ?? originFloorId;
  const crossFloor = !!destinationRoom && startFloorId !== destinationRoom.floorId;
  // The journey, from the graphs in lib/journey.ts. A route already on screen keeps the closures it was drawn with (rule 10, useRouteClosures.ts).
  const { closures, shown: routeShown } = useRouteClosures(venue.closures, `${routeRequest}|${destinationId}|${customStartId}`);
  const destinationNode = destinationBlock(destinationRoom) ? null : destinationRoom?.doorNodeId ?? null;
  const destinationPoint = isPointPlace(destinationRoom) ? destinationRoom.venuePoint : undefined;
  const destinationFloorId = destinationRoom?.floorId;
  const journeyInput = useMemo<(JourneyInput & { bundles: FloorBundle[] }) | null>(() => destinationFloorId === undefined ? null
    : { bundles, suppliedRouteGraph, startFloorId, destinationFloorId, startNode: startDoor, destinationNode, startPoint, destinationPoint, liftOnly },
  [bundles, suppliedRouteGraph, startFloorId, destinationFloorId, startDoor, destinationNode, startPoint, destinationPoint, liftOnly]);
  useEffect(() => {
    if (!destinationRoom) return;
    const requiredFloorIds = new Set([startFloorId, destinationRoom.floorId]);
    const missing = [...requiredFloorIds].filter(id => !graphIsCurrent(id));
    if (!missing.length) { setBundleLoadError(null); return; }
    let active = true;
    setBundleLoadError(null);
    void Promise.all(missing.map(ensureFloorBundle)).catch(error => {
      if (active) setBundleLoadError(error instanceof Error ? error.message : String(error));
    });
    return () => { active = false; };
  }, [startFloorId, destinationRoom?.floorId, bundles, loadedGraphFloorIds, ensureFloorBundle]);
  // The panel lists every floor: their drawings and pictures are read when it first opens. A floor that fails keeps its empty thumbnails.
  useEffect(() => { if (!directoryCollapsed) for (const option of availableFloors) void ensureFloorBundle(option.id).catch(() => {}); }, [directoryCollapsed]); // eslint-disable-line react-hooks/exhaustive-deps
  // Every way there with its route: one on a floor, "lift" and "escalator" between two. A closed one says which closure is the cause.
  const ways = useMemo(() => journeyInput && (crossFloor || routeArmed) && graphIsCurrent(startFloorId) && graphIsCurrent(journeyInput.destinationFloorId)
    ? wayStates({ ...journeyInput, closures, accessibleOnly }) : null,
  [journeyInput, crossFloor, routeArmed, closures, accessibleOnly, loadedGraphFloorIds, directories, startFloorId]);
  const transitionChoices = useMemo(() => crossFloor && ways ? ways.flatMap(way => way.transitionId ? [{ ...way, transitionId: way.transitionId }] : [])
    .sort((left, right) => Number(left.transitionId === 'elevator') - Number(right.transitionId === 'elevator')) : [], [crossFloor, ways]);
  // The lift or escalator named in a scanned address may be gone or closed by now: then the visitor is asked, as on the screen.
  useEffect(() => {
    if (!scannedTransition.current || !transitionChoices.length) return;
    scannedTransition.current = false;
    if (!transitionChoices.some(option => option.available && option.transitionId === selectedTransitionId)) setSelectedTransitionId(null);
  }, [transitionChoices, selectedTransitionId]);
  useEffect(() => {
    if (!crossFloor || !destinationRoom) return;
    const destinationBundle = bundles.find(bundle => bundle.floorData.floor.id === destinationRoom.floorId);
    if (destinationBundle && graphIsCurrent(destinationRoom.floorId)) warmScene(destinationBundle, language, true);
  }, [crossFloor, destinationRoom, directories, bundles]);
  // While the transition dialog is open, route and smooth each available option in idle slices, so choosing one only reads the cache.
  useEffect(() => {
    if (!crossFloor || !destinationRoom || selectedTransitionId || !transitionChoices.some(option => option.available)) return;
    for (const { transitionId, available, graph, route: okRoute } of transitionChoices) {
      if (!available) continue;
      let parts: RoutePlaybackPart[] | null = null; let index = 0;
      enqueueIdle({ key: `presmooth:${transitionId}`, step: () => {
        parts ??= routePlaybackPlan(graph, okRoute);
        const part = parts[index++];
        const bundle = part && bundles.find(item => item.floorData.floor.id === part.floorId);
        if (part && bundle) smoothFor(bundle.graph, part, okRoute);
        return index >= parts.length;
      } });
    }
    return () => cancelIdle('presmooth:');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transitionChoices, bundles, selectedTransitionId]);
  // Speculative route preparation (lib/route-prep.ts, D031): a selected room that is not yet the destination is routed from the current start in
  // idle slices (route, smoothed parts, warm destination floor), so "Go here" finds it in the same caches. Nothing visible changes and hover never gets here.
  useEffect(() => {
    const room = selectedId && selectedId !== destinationId ? allPlaces.find(item => item.id === selectedId) : undefined;
    const roomPoint = isPointPlace(room) ? room.venuePoint : undefined;
    if (!room || !(room.doorNodeId || roomPoint) || !(startDoor || startPoint) || destinationBlock(room)) return;
    const missing = [startFloorId, room.floorId].filter(id => !graphIsCurrent(id));
    if (missing.length) { for (const id of missing) void ensureFloorBundle(id).catch(() => {}); return; }
    if (room.floorId !== startFloorId) {
      const destinationBundle = bundles.find(bundle => bundle.floorData.floor.id === room.floorId);
      if (destinationBundle) warmScene(destinationBundle, language, true);
    }
    const speculatedEnds: RouteEnds = { startNode: startDoor, destinationNode: room.doorNodeId, startPoint, destinationPoint: roomPoint };
    const input = { bundles, suppliedRouteGraph, startFloorId, destinationFloorId: room.floorId, ...speculatedEnds, closures: venue.closures, accessibleOnly };
    // Same work on this thread, in idle slices: used when there is no worker (tests, a failed worker, a supplied route graph).
    const onThisThread = () => { const steps = speculationSteps(input); enqueueIdle({ key: 'speculate', step: () => steps.next().done === true }); };
    let cancelWorker: (() => void) | null = null;
    // A short delay first, so tapping through several rooms prepares only the one that stays selected; leaving or changing drops the work.
    const timer = setTimeout(() => {
      cancelWorker = suppliedRouteGraph ? null : speculateInWorker({ bundles, startFloorId, destinationFloorId: room.floorId, ...speculatedEnds, closures: venue.closures, accessibleOnly, floorUrl }, onThisThread);
      if (!cancelWorker) onThisThread();
    }, 250);
    return () => { clearTimeout(timer); cancelIdle('speculate'); cancelWorker?.(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, destinationId, startDoor, startPoint, startFloorId, accessibleOnly, bundles, loadedGraphFloorIds, allPlaces, suppliedRouteGraph, venue.closures]);
  // Opening the room directory means a room card is next: read the floor's source drawing now (the card's thumbnail), not at the tap (D032).
  const showTransitionChoice = routeArmed && crossFloor && !liftOnly && transitionChoices.some(option => option.available) && !selectedTransitionId;
  // The lift counts as the visitor's choice, so switching the card off later does not ask in the middle of the route.
  useEffect(() => { if (liftOnly && crossFloor && routeArmed && selectedTransitionId !== 'elevator') setSelectedTransitionId('elevator'); }, [liftOnly, crossFloor, routeArmed, selectedTransitionId]);
  const selectedWay = ways?.find(way => way.transitionId === selectedTransitionId) ?? ways?.[0] ?? null;
  const selectedRoutingGraph = selectedWay?.graph;
  const route = routeArmed && destinationId && !showTransitionChoice ? selectedWay?.route ?? null : null;
  routeShown.current = route?.status === 'ok';
  // Lifts and escalators by the words a visitor knows them by, for the steps, the messages and the closure signs.
  const landings = useMemo(() => new Map(bundles.flatMap(bundle => [...landingNames({ nodes: bundle.graph.nodes, features: bundle.floorData.mapFeatures ?? EMPTY_FEATURES })])), [bundles]);
  // With voice on and unmuted the arrow slows by at most 25% where voice cues need room; otherwise the pace is exactly the base pace.
  const voiceActive = settings.voiceEnabled && !muted && audioSupported && !voiceMissing;
  voiceActiveRef.current = voiceActive;
  const floorNameLocalized = useCallback((id: string) => directories.find(directory => directory.floor.id === id)?.floor.name, [directories]);
  // Playback parts, the one simplified step list that feeds the directions panel, the captions and the voice (D026), its plan and the stretched parts.
  // Read from lib/choice-prep.ts: the transition dialog prepares them for each option while it is open (D038), so choosing only finds them.
  const reducedMotion = motionReduced || (typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  // Escalator ride (D048): visual only, resolved from the loaded floors' casings. Rebuilt only when a loaded floor or its features change, never for reduced motion.
  const bundlesRef = useRef(bundles); bundlesRef.current = bundles;
  const rideKey = reducedMotion ? '' : bundles.map(bundle => `${bundle.floorData.floor.id}:${bundle.floorData.floor.level}:${bundle.floorData.mapFeatures?.length ?? 0}`).join('|');
  const rideFor = useMemo(() => rideKey ? createRideResolver(new Map(bundlesRef.current.map(bundle => [bundle.floorData.floor.id, { level: bundle.floorData.floor.level, features: bundle.floorData.mapFeatures ?? EMPTY_FEATURES }]))) : undefined, [rideKey]);
  const playback = useMemo(() => route?.status === 'ok' && selectedRoutingGraph
    ? playbackFor({ graph: selectedRoutingGraph, route, partialRoute, destinationNote: !!destinationRoom?.navigationNote, destinationName, namesSource: directories, floorName: floorNameLocalized, landings, language, voiceActive, speechRate, rideFor })
    : null, [route, selectedRoutingGraph, partialRoute, destinationRoom?.navigationNote, destinationName, directories, landings, floorNameLocalized, language, voiceActive, speechRate, rideFor]);
  const idlePlan = useMemo(() => planSteps(EMPTY_STEPS, EMPTY_PARTS, language, voiceActive, undefined, speechRate), [language, voiceActive, speechRate]);
  const basePlaybackParts = playback?.baseParts ?? EMPTY_PARTS;
  const baseDurationMs = useMemo(() => playbackPlanDuration(basePlaybackParts), [basePlaybackParts]);
  const routeSteps = playback?.steps ?? EMPTY_STEPS;
  const stepPlan = playback?.plan ?? idlePlan;
  const playbackParts = playback?.parts ?? EMPTY_PARTS;
  // While the transition dialog is open, build the playback inputs of each available option in idle slices (one small unit per slice).
  // Cancelled when the dialog closes or its inputs change; a result is only ever read for exactly the inputs it was built for (lib/choice-prep.ts).
  useEffect(() => {
    if (!crossFloor || !destinationRoom || selectedTransitionId || !transitionChoices.some(option => option.available)) return;
    for (const { transitionId, available, graph, route } of transitionChoices) {
      if (!available) continue;
      const steps = prepareChoiceSteps({ graph, route, partialRoute, destinationNote: !!destinationRoom.navigationNote, destinationName, namesSource: directories, floorName: floorNameLocalized, landings, language, voiceActive, speechRate, rideFor });
      enqueueIdle({ key: `choice:${transitionId}`, step: () => steps.next().done === true });
    }
    return () => cancelIdle('choice:');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transitionChoices, selectedTransitionId, partialRoute, directories, landings, floorNameLocalized, language, voiceActive, speechRate, rideFor]);
  playbackPartsRef.current = playbackParts;
  // The reveal and the index of the part whose visual it belongs to are written together (the map reads both; React hands it that part's visual a little later).
  const setLiveReveal = (position: { part: RoutePlaybackPart; reveal: number } | null) => {
    liveReveal.current = position?.reveal ?? 0;
    const at = position ? playbackPartsRef.current.indexOf(position.part) : -1;
    liveReveal.key = at < 0 ? undefined : position!.part.kind === 'ride' ? at + 1 : at;
  };
  const playbackDurationMs = useMemo(() => playbackPlanDuration(playbackParts), [playbackParts]);
  durationRef.current = playbackDurationMs; phaseRef.current = playbackPhase; floorIdRef.current = floorId;
  const playbackPosition = useMemo(() => playbackPlanPosition(playbackParts, playbackProgress), [playbackParts, playbackProgress]);
  const activePart = playbackPosition?.part;
  // Escalator ride (D048): the floor switches when the ride starts and the ride is played on the new floor, so the ride part draws the floor part after it
  // (one line: ride, then that part's route). The origin pin of that line sits where the line starts, at the lane entry.
  const drawnPart = activePart?.kind === 'ride' ? playbackParts[playbackParts.indexOf(activePart) + 1] ?? activePart : activePart;
  const floorRoute = useMemo(() => {
    if (drawnPart?.floorId !== floorId) return EMPTY_POINTS;
    return drawnPart.kind === 'floor' && drawnPart.ride ? [drawnPart.ride.near, ...drawnPart.points.slice(1)] : drawnPart.points;
  }, [drawnPart, floorId]);
  const phoneLeg = useMemo(() => phone && drawnPart?.floorId === floorId ? legPoints(floorRoute, routeSteps, phoneStep, playbackParts.indexOf(drawnPart)) : null, [phone, drawnPart, floorId, floorRoute, routeSteps, phoneStep, playbackParts]);
  const frameRoute = activePart?.kind === 'transition' ? activePart.framePoints : phoneLeg ?? floorRoute;
  // Smooth every loaded part when the route is set, so a floor change during playback does not stall on smoothing.
  // Keyed on the route result (the transition dialog and the chosen route share one object, see findRouteCached) and the part's points,
  // so smoothing done while the dialog is open is found again when the visitor chooses.
  const smoothFor = useCallback((graph: NavigationGraph, part: RoutePlaybackPart, okRoute: RouteResult | null): VisualRoute => {
    if (okRoute) return smoothPartCached(graph, part, okRoute, closedAreasOn(closures, part.floorId));
    return routeSmootherFor(graph, part.floorId)(part.points, { protectedPoints: EMPTY_POINTS });
  }, [closures]);
  // Parts after the active one are smoothed in idle slices (below), so the click that starts a route pays for one part only.
  const smoothPart = (part: RoutePlaybackPart | undefined) => {
    if (part?.kind === 'ride') return null;
    const bundle = part && bundles.find(item => item.floorData.floor.id === part.floorId);
    return part && bundle && route?.status === 'ok' ? smoothFor(bundle.graph, part, route) : null;
  };
  const visualKey = drawnPart ? playbackParts.indexOf(drawnPart) : -1;
  const visualRoute = useMemo(() => {
    const visual = (() => {
    const smoothed = drawnPart && drawnPart.floorId === floorId ? smoothPart(drawnPart) : null;
    if (smoothed) {
      // The ride in front of the floor part's route, joined at the lane exit (drawn line only).
      if (drawnPart?.kind === 'floor' && drawnPart.ride) return rideVisual(smoothed, drawnPart.ride, wallClearance(bundles.find(item => item.floorData.floor.id === floorId)?.graph.walls));
      // The floor part before a ride ends at this floor's lane entry, so the marker stands at the escalator when the floor switches.
      if (drawnPart?.kind === 'floor' && drawnPart.leave) return leaveVisual(smoothed, drawnPart.leave, wallClearance(bundles.find(item => item.floorData.floor.id === floorId)?.graph.walls));
      return smoothed;
    }
    if (!floorRoute.length) return EMPTY_VISUAL;
    return createRouteSmoother(activeGraph, { preservePolyline: floorId === '02' })(floorRoute, { protectedPoints: route?.status === 'ok' ? routeProtectedPoints(activeGraph, route) : EMPTY_POINTS });
    })();
    return visual !== EMPTY_VISUAL && visualKey >= 0 ? keyVisual(visual, visualKey) : visual;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawnPart, visualKey, floorId, bundles, smoothFor, activeGraph, floorRoute, route]);
  useEffect(() => {
    if (route?.status !== 'ok') return;
    let index = 0;
    enqueueIdle({ key: 'smooth', step: () => {
      if (index < playbackParts.length) smoothPart(playbackParts[index++]);
      return index >= playbackParts.length;
    } });
    return () => cancelIdle('smooth');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playbackParts, bundles, route, smoothFor]);
  // Every floor a route reaches is built and mounted hidden before the marker gets there, so the floor switch (at the start of an escalator ride) is a visibility flip, never a half-built frame (D048).
  useEffect(() => {
    for (const id of new Set(playbackParts.map(part => part.floorId))) {
      const bundle = bundles.find(item => item.floorData.floor.id === id);
      if (bundle && id !== floorIdRef.current) warmScene(bundle, language, true);
    }
  }, [playbackParts, bundles, language]);
  const routeInstructions = route?.status === 'ok' ? route.instructions : [];
  const routeKey = route?.status === 'ok' ? `${route.nodeIds.join(';')}|${route.edgeIds.join(';')}` : '';
  stepsRef.current = routeSteps; planRef.current = stepPlan; languageRef.current = language; voiceOnRef.current = settings.voiceEnabled;
  /** Caption and voice follow the playback refs; React hears only when the step changes. Voice only on a forward change during playback. */
  const dropArrival = useCallback(() => { arrivalCue.current?.(); arrivalCue.current = null; }, []);
  const syncCaption = useCallback((progress: number, speak: boolean) => {
    const schedule = planRef.current;
    const index = Math.max(0, stepIndexAt(schedule, progress));
    if (index !== captionIndexRef.current) { captionIndexRef.current = index; setCaptionIndex(index); }
    const onward = onwardAt(schedule, progress);
    if (onward !== onwardRef.current) { onwardRef.current = onward; setCaptionOnward(onward); }
    if (progress < 1) dropArrival();
    // A cue has its own time: it may trail its caption a little while the cue before it ends.
    const due = voiceIndexAt(schedule, progress);
    if (!speak) { voicedIndexRef.current = due; return; }
    if (due <= voicedIndexRef.current) return;
    voicedIndexRef.current = due;
    const say = () => { arrivalCue.current = null; if (voiceOnRef.current && stepsRef.current[due]) routeVoice.speak(schedule.cue[due], languageRef.current, due); };
    if (progress < 1) { say(); return; }
    // Playback has ended: the arrival follows the cue before it, as planned and as the voice really is.
    const free = () => { arrivalCue.current = routeVoice.whenFree(say); };
    const wait = schedule.voiceStartMs[due] - schedule.totalMs;
    if (wait > 0) { const timer = window.setTimeout(free, wait); arrivalCue.current = () => window.clearTimeout(timer); } else free();
  }, [routeVoice, dropArrival]);
  useEffect(() => () => dropArrival(), [dropArrival]);
  // Follow view (chase camera) is the default view of a route (D039); the visitor's switch holds until the kiosk resets for the next visitor.
  // Reduced motion never uses it, and Low reach keeps the normal view because its pad moves the camera.
  const lowReach = useA11y(setting => setting.lowReach) && !inHand;
  const followViewOn = followView && !reducedMotion && !lowReach && !phone;
  // The route card (D164) is the main screen's route screen: it replaces the search field, the quick places and, outside Whole map, the floor switch and zoom.
  const routeScreen = !phone && !lowReach && routeArmed && !!destinationId && !showTransitionChoice;
  const wholeMap = !followViewOn;
  const placeSheet = useNarrowSheet() && !routeScreen && !phone && !lowReach;
  // Reveal of the active part while paused/complete/idle; during playback the map reads liveReveal instead.
  const staticReveal = (reducedMotion && playbackPhase !== 'paused') || (playbackPhase === 'complete' && playbackRouteKey === routeKey) ? 1
    : playbackRouteKey === routeKey ? playbackPosition?.reveal ?? 0 : 0;
  const transitionInstruction = activePart?.kind === 'transition' || activePart?.kind === 'ride' ? routeInstructions.find(instruction =>
    instruction.nodeId === activePart.fromNodeId && ['stairs', 'elevator', 'escalator'].includes(instruction.type)) : undefined;

  useEffect(() => { const service = withDevLog(audioService ?? createBrowserTTS()); audio.current = service; setAudioSupported(service.isSupported()); return () => service.stop(); }, [audioService]);
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const channel = new BroadcastChannel('wayfinding-navigation-publication');
    channel.onmessage = event => {
      if (event.data?.settings || directories.some(directory => directory.floor.id === event.data?.floorId)) router.refresh();
    };
    return () => channel.close();
  }, [directories, router]);
  useEffect(() => { setFloorId(initialBundle.floorData.floor.id); }, [initialBundle.floorData.floor.id]);
  useEffect(() => {
    if (!floorBundle || !initialRevision) return;
    setBundles([floorBundle]);
    bundleRequests.current.clear();
  }, [floorBundle, initialRevision]);
  useEffect(() => {
    const syncFloorFromHistory = () => {
      const requestedFloor = new URLSearchParams(window.location.search).get('floor');
      if (!requestedFloor || !directories.some(directory => directory.floor.id === requestedFloor)) return;
      if (graphIsCurrent(requestedFloor)) setFloorId(requestedFloor);
      else void ensureFloorBundle(requestedFloor).then(() => setFloorId(requestedFloor)).catch(error => setBundleLoadError(String(error)));
    };
    window.addEventListener('popstate', syncFloorFromHistory);
    return () => window.removeEventListener('popstate', syncFloorFromHistory);
  }, [bundles, directories, ensureFloorBundle]);
  // Muting ends a card that is speaking. A paused one keeps its place (it is silent already), so Continue goes on after unmuting.
  useEffect(() => { audio.current?.setMuted(muted); if (muted) { routeVoice.stop(); if (cardSpeech.getState().state !== 'paused') cardSpeech.stop(); } }, [muted, cardSpeech, routeVoice]);
  useEffect(() => {
    const service = audio.current;
    const check = () => setVoiceMissing(service?.hasVoice?.(language) === false);
    check();
    return service?.onVoicesChanged?.(check);
  }, [language, audioService]);
  // The sign-language video and the card's voice do not run over each other: opening the dialog is a press of Pause (closing it does not start again).
  useEffect(() => { if (signLanguageRoomId) cardSpeech.pause(); }, [signLanguageRoomId, cardSpeech]);
  useEffect(() => { audio.current?.setRate?.(speechRate); }, [speechRate, audioSupported]);
  // What the route is saying, and what waits to be said, belongs to the sound and the language it was made for.
  useEffect(() => () => { dropArrival(); routeVoice.stop(); }, [muted, language, dropArrival, routeVoice]);
  // A phone in a pocket or a queue says nothing by itself: its card and its step have a button for that. Nor does a card opened only to ask lift or escalator.
  // A card the visitor paused does not start again by itself when only the language changes: it waits for Play. The cleanup, which stops the voice,
  // remembers whose pause that was; while that card stays silent, further switches keep it so.
  const quietCard = useRef<{ id: string; language: Language } | null>(null);
  useEffect(() => {
    if (phone) return () => cardSpeech.stop();
    const before = quietCard.current; quietCard.current = null; const id = selected?.id;
    const quiet = !!before && before.id === id && before.language !== language;
    if (speechText && !journeyStarted && !showTransitionChoice) { if (!quiet) cardSpeech.speak(speechText, language); } else if (!journeyStarted) cardSpeech.stop();
    return () => {
      const voice = cardSpeech.getState();
      // Still silent: nothing was spoken since the switch, so the store is not about this text.
      quietCard.current = id && (voice.state === 'paused' || quiet && voice.text !== speechText) ? { id, language } : null;
      cardSpeech.stop();
    };
  }, [speechText, language, journeyStarted, cardSpeech, phone, selected?.id]);
  useEffect(() => {
    if (playbackPhase !== 'playing' || !playbackDurationMs || reducedMotion) return;
    // Resume from the current progress at the same pace (a pause or a scrub never restarts the route).
    playbackStartedAt.current = performance.now() - liveProgress.current * playbackDurationMs;
    const startPosition = playbackPlanPosition(playbackPartsRef.current, liveProgress.current);
    setLiveReveal(startPosition);
    livePartIndex.current = startPosition ? playbackPartsRef.current.indexOf(startPosition.part) : -1;
    // A cue that was cut (mute, language, a card) is said again while the point it speaks of is still ahead.
    const cut = routeVoice.cutCue();
    if (cut !== null && voiceActiveRef.current && (planRef.current.nodeMs[cut] ?? 0) > liveProgress.current * planRef.current.totalMs) voicedIndexRef.current = Math.min(voicedIndexRef.current, cut - 1);
    hold.current = { cue: -2, since: 0, still: false };
    /** Where the arrow may go: not past the start of the next cue while the one before it is still being spoken. */
    const held = (wanted: number): number => {
      const schedule = planRef.current; let cue = voicedIndexRef.current + 1;
      while (cue < schedule.spoken.length && !schedule.spoken[cue]) cue++;
      const at = schedule.voiceStartMs[cue] ?? Infinity;
      if (voiceActiveRef.current && routeVoice.speakingCue() && at < schedule.totalMs && wanted * schedule.totalMs >= at) {
        if (hold.current.cue !== cue) hold.current = { cue, since: performance.now(), still: false };
        if (performance.now() - hold.current.since < HOLD_CAP_MS) {
          const stopped = Math.max(liveProgress.current, (at - 1) / schedule.totalMs);
          playbackStartedAt.current = performance.now() - stopped * playbackDurationMs;
          if (!hold.current.still) { hold.current.still = true; scrubberHandle.current?.set(stopped); }
          return stopped;
        }
      }
      if (hold.current.still) { hold.current.still = false; scrubberHandle.current?.run(wanted, (1 - wanted) * playbackDurationMs); }
      return wanted;
    };
    const tick = () => {
      if (scrubbingRef.current) { playbackTimer.current = window.requestAnimationFrame(tick); return; }
      const next = held(Math.min(1, Math.max(0, (performance.now() - playbackStartedAt.current) / playbackDurationMs)));
      liveProgress.current = next;
      const position = playbackPlanPosition(playbackPartsRef.current, liveProgress.current);
      setLiveReveal(position);
      syncCaption(next, true);
      if (next >= 1) { liveProgress.current = 1; liveReveal.current = 1; liveReveal.key = Number.MAX_SAFE_INTEGER; scrubberHandle.current?.set(1); setPlaybackProgress(1); setPlaybackPhase('complete'); return; }
      const partIndex = position ? playbackPartsRef.current.indexOf(position.part) : -1;
      // React learns the progress only when the active part changes (floor switch / transition), not per frame.
      if (partIndex !== livePartIndex.current) { livePartIndex.current = partIndex; setPlaybackProgress(liveProgress.current); }
      playbackTimer.current = window.requestAnimationFrame(tick);
    };
    scrubberHandle.current?.run(liveProgress.current, (1 - liveProgress.current) * playbackDurationMs);
    playbackTimer.current = window.requestAnimationFrame(tick);
    return () => { if (playbackTimer.current !== null) window.cancelAnimationFrame(playbackTimer.current); playbackTimer.current = null; hold.current.still = false; scrubberHandle.current?.set(liveProgress.current); };
  }, [playbackPhase, playbackDurationMs, routeKey, reducedMotion, syncCaption, language, voiceActive, routeVoice]);
  useEffect(() => {
    if (route?.status !== 'ok' || !playbackParts.length) {
      if (playbackTimer.current !== null) window.cancelAnimationFrame(playbackTimer.current);
      playbackTimer.current = null;
      routeVoice.stop(); routeVoice.forget(); dropArrival();
      setPlaybackRouteKey(''); setPlaybackPhase('idle'); liveProgress.current = 0; setPlaybackProgress(0); setJourneyStarted(false); return;
    }
    // A new valid route always cancels the prior animation and starts from zero.
    noticeShown.current.clear(); noticePaused.current = false; setFloorNotice(null);
    routeVoice.stop(); routeVoice.forget(); dropArrival();
    // On a phone the visitor moves from step to step; nothing plays by itself (feature 3, rule 2).
    const byStep = phoneRef.current; setPhoneStep(0);
    const completeImmediately = !byStep && (reducedMotion || baseDurationMs === 0);
    setPlaybackRouteKey(routeKey); playbackStartedAt.current = performance.now(); liveProgress.current = completeImmediately ? 1 : 0; setPlaybackProgress(completeImmediately ? 1 : 0); scrubberHandle.current?.set(liveProgress.current); setJourneyStarted(true); setFollowCamera(!completeImmediately);
    syncCaption(liveProgress.current, false); voicedIndexRef.current = completeImmediately ? captionIndexRef.current : -1;
    setPlaybackPhase(byStep ? 'paused' : completeImmediately ? 'complete' : 'playing');
  }, [routeKey, routeRequest, route?.status, basePlaybackParts.length, baseDurationMs, reducedMotion, syncCaption]);
  // Not playing (paused, stopped, complete, a new language or plan): the caption follows the parked progress and nothing is spoken.
  useEffect(() => {
    if (playbackPhase === 'playing') return;
    syncCaption(liveProgress.current, false);
  }, [routeSteps, stepPlan, playbackPhase, playbackProgress, syncCaption]);
  useLayoutEffect(() => {
    const nextFloor = playbackPosition?.part.floorId;
    if (!nextFloor || nextFloor === floorId || !['playing', 'paused', 'complete'].includes(playbackPhase)) return;
    // The map switches floors while playing (the ride start with an escalator): pause and tell the visitor once per change (never at the start, never while scrubbing).
    if (playbackPhase === 'playing' && !scrubbingRef.current && playbackPosition) {
      const partIndex = playbackParts.indexOf(playbackPosition.part); const key = `${routeKey}:${partIndex}`;
      if (partIndex > 0 && !noticeShown.current.has(key)) { noticeShown.current.add(key); noticePaused.current = true; setPlaybackProgress(liveProgress.current); setPlaybackPhase('paused'); setFloorNotice({ floorId: nextFloor }); sayFloorNotice(nextFloor); }
    }
    setFloorId(nextFloor);
    // The address bar follows in an idle slice: replaceState costs about 14 ms at 3x CPU (it forces a layout) and nothing on screen waits for it (D038).
    enqueueIdle({ key: 'url-floor', step: () => {
      const params = new URLSearchParams(window.location.search);
      params.set('floor', floorIdRef.current);
      window.history.replaceState(null, '', `${window.location.pathname}?${params.toString()}`);
      return true;
    } });
  }, [playbackPosition?.part.floorId, floorId, playbackPhase]);
  /** The notice said aloud, exactly its title and hint, once the cue before it has ended; the phone does not speak by itself. */
  const floorSentence = useRef<(() => void) | null>(null);
  function sayFloorNotice(id: string) {
    if (phoneRef.current) return;
    floorSentence.current = routeVoice.whenFree(() => {
      const spoken = languageRef.current; const name = floorNameLocalized(id)?.[spoken];
      if (name && voiceOnRef.current && voiceActiveRef.current) routeVoice.speak(`${t(spoken, 'floorNoticeGoing')} ${name}. ${t(spoken, 'floorNoticeHint')}.`, spoken);
    });
  }
  /** The visitor ended the notice: the route goes on without waiting for the rest of it. */
  const dropFloorSentence = useCallback(() => { floorSentence.current?.(); floorSentence.current = null; routeVoice.stopSentence(); }, [routeVoice]);
  const continueAfterNotice = useCallback((byVisitor: boolean) => { if (byVisitor) dropFloorSentence(); if (!noticePaused.current) return; noticePaused.current = false; if (phaseRef.current === 'paused' && !scrubbingRef.current) setPlaybackPhase('playing'); }, [dropFloorSentence]);
  useEffect(() => { document.documentElement.lang = language; document.documentElement.dir = getDirection(language); }, [language]);
  // The panel the destination was chosen in closes as the card appears.
  useEffect(() => { if (routeScreen) setDirectoryCollapsed(true); }, [routeScreen, routeRequest, destinationId]);
  useEffect(() => { if (!routeScreen && toSearch.current) { toSearch.current = false; document.querySelector<HTMLElement>('[data-testid="search-open"]')?.focus({ preventScroll: true }); } }, [routeScreen]);
  /** A search result can be on another floor: its floor comes first, then its card. */
  function selectPlace(id: string) { const target = allPlaces.find(place => place.id === id)?.floorId; if (!target || target === floorId) selectRoom(id); else void changeFloor(target).then(changed => { if (changed) selectRoom(id); }); }
  /** A result opened from a list: after typing, it counts as searched. The typed text never leaves the page. */
  function openResult(id: string) { if (searching) track('place-from-search', id); setDirectoryCollapsed(true); selectPlace(id); }
  function selectRoom(id: string) { if (destinationBlock(allPlaces.find(place => place.id === id)) === 'vacant') return; /* an empty block has nothing to show */ if (showTransitionChoice && id !== destinationId) closeTransitionChoice(); quickPress.current += 1; setQuickAsk(null); setSelectedId(id); setSignLanguageRoomId(null); setCardExpanded(true); }
  function stopPlayback() { routeVoice.stop(); routeVoice.forget(); dropArrival(); noticePaused.current = false; setFloorNotice(null); if (playbackTimer.current !== null) window.cancelAnimationFrame(playbackTimer.current); playbackTimer.current = null; setPlaybackPhase('stopped'); liveProgress.current = 0; setPlaybackProgress(0); setFollowCamera(false); scrubberHandle.current?.set(0); }
  async function changeFloor(nextFloorId: string): Promise<boolean> {
    if (!graphIsCurrent(nextFloorId)) {
      try {
        floorComing.current = nextFloorId;
        await ensureFloorBundle(nextFloorId);
      } catch (error) {
        if (floorComing.current === nextFloorId) { floorComing.current = null; quickWaiting.current = null; }
        setBundleLoadError(error instanceof Error ? error.message : String(error));
        return false;
      }
    }
    setBundleLoadError(null); floorComing.current = null;
    if (quickWaiting.current?.press !== quickPress.current) quickWaiting.current = null; // the visitor did something else since
    quickPress.current += 1; setQuickAsk(null); stopPlayback(); setFloorId(nextFloorId);
    // The visitor's explicit start (customStartId) survives a floor change: only the start controls or Reset clear it.
    setDestinationId(null); setRouteArmed(false); setSelectedTransitionId(null); setSelectedId(null); setJourneyStarted(false); setPlaybackPhase('idle');
    const params = new URLSearchParams(window.location.search); params.set('floor', nextFloorId);
    window.history.pushState(null, '', `${window.location.pathname}?${params.toString()}`);
    return true;
  }
  /** A later refresh reads `?floor=`: leaving it there would bring back the last visitor's floor (T005). */
  function clearFloorFromAddress() { cancelIdle('url-floor'); if (window.location.search.includes('floor=')) window.history.replaceState(null, '', startAddress(window.location)); }
  /** The map's + and - buttons: the overview zoom (0.6 to 3 of the default view; the map also stops at its touch limit) and one step of the Follow view camera (D053). */
  function zoomBy(factor: number) { setZoom(value => Math.min(3, Math.max(.6, value * factor))); setZoomNudge(previous => ({ n: previous.n + 1, factor })); }
  /** `press`: the click that asked for it. A click made by the keyboard or a screen reader counts no pointer presses (`detail` 0). */
  function resetKiosk(press?: { detail: number }) { setKbReset(press?.detail === 0); quickPress.current += 1; setQuickAsk(null); stopPlayback(); setOriginFloorId(homeOriginFloorId); clearFloorFromAddress(); const home = homeFloorId ?? defaultOriginDirectory.floor.id; void ensureFloorBundle(home).then(() => setFloorId(home)).catch(error => setBundleLoadError(String(error))); setCustomStartId(null); setDestinationId(null); setRouteArmed(false); setSelectedTransitionId(null); setSelectedId(null); setSignLanguageRoomId(null); setQuery(''); setCategory('all'); setJourneyStarted(false); setDirectoryCollapsed(true); setFollowView(true); setZoom(1); setReset(value => value + 1); setKioskResets(value => value + 1); setKbDriven(false); audio.current?.stop(); }
  /** The screen was left alone (D080): everything a visitor can change goes back, so the next one finds the page as after a fresh load. The Reset button keeps the language, the mode and the options. */
  function startOver() {
    pauseCardMedia();
    resetKiosk(); setPlaybackPhase('idle'); a11yStore.reset();
    setLanguage(screenLanguage); setMode('navigate'); setAccessibleOnly(false); setDirectoryCollapsed(true); setFollowCamera(true); setBundleLoadError(null);
    // KeyboardNav takes the focus on a counted reset; here nobody pressed anything, so it and the accessibility panel are mounted afresh instead.
    setKioskResets(0); setVisit(value => value + 1);
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }
  // The closing card hands the focus back to its opener; after a screen's own reset nobody holds it.
  useEffect(() => { if (visit && document.activeElement instanceof HTMLElement) document.activeElement.blur(); }, [visit]);
  function goToRoom(id: string) { if (destinationBlock(allPlaces.find(room => room.id === id))) return; quickPress.current += 1; setQuickAsk(null); setKbDriven(false); stopPlayback(); setRouteRequest(count => count + 1); setSelectedTransitionId(null); setDestinationId(id); setRouteArmed(true); setSelectedId(id); // A cross-floor route opens the route-choice dialog first; the panel swap behind it follows in its own render so the dialog is not held up by it (D038).
    if (allPlaces.find(room => room.id === id)?.floorId !== startFloorId) startTransition(() => setMode('navigate')); else setMode('navigate');
    setJourneyStarted(false); setPlaybackPhase('idle'); }
  // Offers (feature 8, D110): touching one is "Go here" for its shop, closures and lift choice included. With none live, the tab, the section and the marks are gone.
  const offersLabel = venue.settings.offersLabel[language];
  const shownOffers = useMemo(() => liveOffers(venue.offers, today, venue.roomTags, allRooms).map(({ offer, room }): ShownOffer => ({ offer, room, shop: roomName(room, language), where: `${room.code} · ${floorName(room.floorId)}` })), [venue.offers, today, venue.roomTags, allRooms, language]); // eslint-disable-line react-hooks/exhaustive-deps
  const offerMarks = useMemo(() => shownOffers.length ? { label: offersLabel, roomIds: new Set(shownOffers.map(item => item.room.id)) } : NO_OFFER_MARKS, [shownOffers, offersLabel]);
  const tab = mode === 'offers' && !shownOffers.length ? 'navigate' : mode;
  // Low reach shows the route by itself for a new destination; the same shop again changes nothing it listens to.
  function goToOffer(roomId: string) { setDirectoryCollapsed(true); goToRoom(roomId); low.setOffersOpen(false); }
  /** The offers button of the bottom row (D112): the room directory opens on its offers tab, and the keyboard goes there with it. */
  const [offersOpened, setOffersOpened] = useState(0);
  const offersButton = shownOffers.length ? { label: offersLabel, onOpen: () => { setMode('offers'); setDirectoryCollapsed(false); setOffersOpened(count => count + 1); } } : undefined;
  useEffect(() => { if (offersOpened) document.querySelector<HTMLElement>('#directory [data-testid="offers-title"]')?.focus({ preventScroll: true }); }, [offersOpened]);
  // Quick buttons (feature 5, D093): one touch routes to the nearest place of a type. Floors load first; if the visitor does anything else meanwhile, the press is dropped.
  const facilities = useMemo(() => facilityPlaces(allRooms, roomTags, points), [allRooms, roomTags, points]);
  const facilityTypes = useMemo(() => new Set(facilities.keys()), [facilities]);
  const quickState = `${visit}|${reset}|${destinationId}|${customStartId}|${startDoor}|${floorId}|${accessibleOnly}|${liftOnly}`;
  const quickStateRef = useRef(quickState); quickStateRef.current = quickState;
  const quickPress = useRef(0);
  // A quick press made while a chosen floor is still loading waits for it, then acts on that floor; otherwise the arriving floor would drop the press.
  const floorComing = useRef<string | null>(null); const quickWaiting = useRef<{ type: FacilityType; keyboard: boolean; press: number } | null>(null);
  useEffect(() => { const waiting = quickWaiting.current; quickWaiting.current = null; if (waiting) void goToNearest(waiting.type, waiting.keyboard); }, [floorId]); // eslint-disable-line react-hooks/exhaustive-deps
  async function goToNearest(type: FacilityType, keyboard: boolean) {
    if (floorComing.current && floorComing.current !== floorId) { quickWaiting.current = { type, keyboard, press: ++quickPress.current }; return; }
    const candidates = facilities.get(type) ?? [];
    if (!candidates.length) return;
    const press = ++quickPress.current; const before = quickState;
    const shownFloorId = floorId; // the floor on the screen at the moment of the press
    setQuickAsk(null);
    let loaded: FloorBundle[];
    try { loaded = await Promise.all([...new Set([startFloorId, shownFloorId, ...candidates.map(item => item.floorId)])].map(ensureFloorBundle)); }
    catch (error) { setBundleLoadError(error instanceof Error ? error.message : String(error)); return; }
    if (press !== quickPress.current || before !== quickStateRef.current) return;
    const fresh = [...bundles.map(bundle => loaded.find(item => item.floorData.floor.id === bundle.floorData.floor.id) ?? bundle), ...loaded.filter(item => !bundles.some(bundle => bundle.floorData.floor.id === item.floorData.floor.id))];
    const from = { candidates, bundles: fresh, suppliedRouteGraph, startFloorId, startNode: startDoor, startPoint, liftOnly, accessibleOnly };
    if (type !== 'exit') { // The floor on the screen comes first; when it has none to reach, ask before any route starts (D168).
      const near = nearestPlaces({ ...from, shownFloorId, closures: venue.closures }) ?? (venue.closures.length ? nearestPlaces({ ...from, shownFloorId }) : null);
      if (near) {
        const { shown, visitor } = near;
        if (shown.floorId === shownFloorId) { goToRoom(shown.id); return; }
        setSelectedId(null); setSignLanguageRoomId(null);
        setQuickAsk({ type, shown: shownFloorId, blocked: candidates.some(item => item.floorId === shownFloorId), keyboard,
          choices: visitor.id === shown.id ? [{ id: shown.id, floorId: shown.floorId, to: 'go' }] : [{ id: visitor.id, floorId: visitor.floorId, to: 'you' }, { id: shown.id, floorId: shown.floorId, to: 'floor' }] });
        return;
      }
    }
    const id = nearestPlace({ ...from, closures: venue.closures })
      // Closures cut all of them off: go to the usual one, so the visitor is told about the maintenance and offered what can be reached.
      ?? (venue.closures.length ? nearestPlace(from) : null)
      // None is reachable: go to one anyway, so the route panel says why (no verified step-free route, or no confirmed start).
      ?? (candidates.find(item => item.floorId === shownFloorId) ?? candidates.find(item => item.floorId === startFloorId) ?? candidates[0]).id;
    goToRoom(id);
  }
  const speakQuick = (words: string) => { if (settings.voiceEnabled && !muted && !phone) audio.current?.speak(words, language); };
  // The floor question: its words, what is read out, Escape, and the focus back to the button that opened it.
  const quickFloor = (id: string) => floorNameLocalized(id)?.[language] ?? id;
  const quickQuestion = quickAsk && {
    sentence: t(language, QUICK_NONE[quickAsk.type][quickAsk.blocked ? 1 : 0]).replace('{floor}', quickFloor(quickAsk.shown)), keyboard: quickAsk.keyboard,
    choices: quickAsk.choices.map(choice => ({ id: choice.id, label: t(language, choice.to === 'go' ? 'quickAskGo' : choice.to === 'you' ? 'quickAskYou' : 'quickAskFloor').replace('{shown}', quickFloor(quickAsk.shown)).replace('{floor}', quickFloor(choice.floorId)) })),
    onPick: goToRoom, onClose: (press: { detail: number }) => closeQuickAsk(press.detail === 0),
  };
  const quickReturn = useRef<string | null>(null);
  const closeQuickAsk = useCallback((toButton: boolean) => { setQuickAsk(current => { if (current && toButton) quickReturn.current = QUICK_KINDS.find(item => item.types.includes(current.type))?.kind ?? null; return null; }); }, []);
  useEffect(() => {
    if (quickAsk) {
      speakQuick([quickQuestion!.sentence, ...quickQuestion!.choices.map(choice => choice.label)].join(' '));
      const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') closeQuickAsk(true); };
      document.addEventListener('keydown', onKey);
      return () => document.removeEventListener('keydown', onKey);
    }
    const kind = quickReturn.current; quickReturn.current = null;
    if (kind) document.querySelectorAll<HTMLElement>(`[data-testid="quick-${kind}"]`).forEach(button => button.focus({ preventScroll: true }));
  }, [quickAsk, closeQuickAsk]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { quickPress.current += 1; setQuickAsk(null); }, [accessibleOnly, liftOnly, lowReach]);
  const quickProps = { language, available: facilityTypes, ask: quickQuestion, onChoose: (type: FacilityType, press: { detail: number }) => { void goToNearest(type, press.detail === 0); }, onSpeak: speakQuick };
  const quickShown = !lowReach && !scrubbing && playbackPhase !== 'playing' && playbackPhase !== 'paused';
  // Closures (feature 7): the place asked for is cut off, or a closure published while its route is on screen lies on that route.
  const blocked = routeArmed ? blockingClosure(ways) : undefined;
  const interrupted = useMemo(() => route?.status === 'ok' && selectedRoutingGraph && venue.closures !== closures ? closureOn(selectedRoutingGraph, route, venue.closures) : undefined, [route, selectedRoutingGraph, venue.closures, closures]);
  const latestWays = useMemo(() => interrupted && journeyInput ? wayStates({ ...journeyInput, closures: venue.closures, accessibleOnly }) : null, [interrupted, journeyInput, venue.closures, accessibleOnly]);
  const cutOff = blocked ?? (latestWays?.some(way => way.available) ? undefined : interrupted);
  const blockedMessage = blocked ? closureSentence(liftOnly && crossFloor && blocked.kind !== 'corridor' ? 'liftClosed' : 'unavailable', blocked, language) : '';
  const noLiftMessage = liftOnly && crossFloor && route && route.status !== 'ok' && !ways?.some(way => way.closure) ? closureWords(language).noLift : '';
  const closureMessage = interrupted ? [closureSentence('justClosed', interrupted, language), cutOff && closureSentence('unavailable', cutOff, language)].filter(Boolean).join(' ') : blockedMessage;
  useEffect(() => { if (interrupted && phaseRef.current === 'playing') { setPlaybackProgress(liveProgress.current); setPlaybackPhase('paused'); } }, [interrupted]);
  const offerReady = !!cutOff && directories.every(directory => graphIsCurrent(directory.floor.id));
  useEffect(() => { if (cutOff) for (const directory of directories) if (!graphIsCurrent(directory.floor.id)) void ensureFloorBundle(directory.floor.id).catch(error => setBundleLoadError(String(error))); }, [cutOff, directories, ensureFloorBundle]); // eslint-disable-line react-hooks/exhaustive-deps
  /** The places to offer in place of one: none is an answer too, and then the message stands alone. */
  const similarTo = (place: DirectoryRoom) => similarCandidates(place, isPointPlace(place) ? place.venuePoint.facility : roomTags[place.id]?.facility, facilities, listedAllRooms);
  const alike = cutOff && destinationRoom ? similarTo(destinationRoom).filter(place => place.id !== startRoom?.id) : [];
  const similarIds = useSimilarPlaces(alike.length ? `${venueRevision}|${routeRequest}|${destinationId}|${accessibleOnly}|${liftOnly}` : null, offerReady, () =>
    ({ candidates: alike, bundles, suppliedRouteGraph, startFloorId, startNode: startDoor, startPoint, liftOnly, accessibleOnly, closures: venue.closures }));
  const nothingAlike = !!cutOff && !alike.length;
  const offered = useMemo(() => nothingAlike ? [] : similarIds && similarIds.flatMap(id => { const place = allPlaces.find(item => item.id === id); return place ? [{ id, name: roomName(place, language), where: isPointPlace(place) ? place.code : `${place.code} · ${floorName(place.floorId)}` }] : []; }), [nothingAlike, similarIds, allPlaces, language]); // eslint-disable-line react-hooks/exhaustive-deps
  const closureDialogOpen = !!closureMessage;
  // Read out once, when there is something to choose from.
  useEffect(() => { if (closureDialogOpen && (offered || !cutOff)) speakQuick([closureMessage, offered?.length ? `${closureWords(language).instead}: ${offered.map(place => place.name).join('، ')}` : ''].filter(Boolean).join(' ')); }, [closureDialogOpen, offered, language]); // eslint-disable-line react-hooks/exhaustive-deps
  /** The same place again, with the closures in force now. The way chosen before is kept while it works. */
  function takeNewRoute() { const keep = latestWays?.some(way => way.available && way.transitionId === selectedTransitionId); const chosen = selectedTransitionId; if (destinationId) goToRoom(destinationId); if (keep) setSelectedTransitionId(chosen); }
  const closeTransitionChoice = useCallback(() => {
    setSelectedTransitionId(null);
    setDestinationId(null); setRouteArmed(false);
  }, []);
  const chooseTransition = useCallback((transitionId: WayOption['id']) => setSelectedTransitionId(transitionId), []);
  // Which landing is closed decides the words: "the left lift is closed, use the right one".
  const detour = route?.status === 'ok' && !interrupted ? selectedWay?.closure : undefined;
  const closedLanding = (closure: PublicClosure) => closure.kind === 'corridor' ? undefined : bundles.find(bundle => bundle.floorData.floor.id === startFloorId)?.graph.nodes.filter(node => node.transitionId === closure.transitionId).map(node => landings.get(node.id))[0];
  const choiceOptions = showTransitionChoice ? transitionChoices.map((way): WayOption => {
    const links = verticalLinks(way.graph, startFloorId, destinationRoom!.floorId);
    return { id: way.transitionId, available: way.available, name: links.length === 1 ? landings.get(links[0].from)?.name[language] ?? '' : '',
      note: !way.closure ? undefined : way.available ? detourSentence(way.closure, closedLanding(way.closure), language) : closureSentence('unavailable', way.closure, language) };
  }) : [];
  // The question stands in the place's own card (D167): lift first; down when the place is on a lower floor than the start.
  const floorIndex = (id: string | undefined) => availableFloors.findIndex(option => option.id === id);
  const choice = showTransitionChoice ? { options: [...choiceOptions].sort((a, b) => Number(b.id === 'elevator') - Number(a.id === 'elevator')), down: floorIndex(destinationRoom?.floorId) < floorIndex(startFloorId), onChoose: chooseTransition, onBack: closeTransitionChoice } : undefined;
  // Asked without a card on screen (a quick place, an offer, the planning fields): the place's card opens to ask.
  useEffect(() => { if (showTransitionChoice && destinationRoom) { setSelectedId(destinationRoom.id); setFloorId(destinationRoom.floorId); } }, [showTransitionChoice, routeRequest, destinationId]); // eslint-disable-line react-hooks/exhaustive-deps
  // The card of a place that a closure cuts off says so before the visitor asks for the route. Worked out in idle time, from the routes prepared for that place anyway.
  const [cardClosure, setCardClosure] = useState<{ id: string; list: readonly PublicClosure[]; closure: PublicClosure | undefined } | null>(null);
  useEffect(() => {
    if (!venue.closures.length || !selected || destinationBlock(selected) || !graphIsCurrent(startFloorId) || !graphIsCurrent(selected.floorId)) return;
    const point = isPointPlace(selected) ? selected.venuePoint : undefined;
    enqueueIdle({ key: 'card-closure', step: () => {
      setCardClosure({ id: selected.id, list: venue.closures, closure: blockingClosure(wayStates({ bundles, suppliedRouteGraph, startFloorId, destinationFloorId: selected.floorId, startNode: startDoor, startPoint, destinationNode: selected.doorNodeId, destinationPoint: point, liftOnly, closures: venue.closures, accessibleOnly })) });
      return true;
    } });
    return () => cancelIdle('card-closure');
  }, [selected, venue.closures, bundles, suppliedRouteGraph, startFloorId, startDoor, startPoint, accessibleOnly, liftOnly, loadedGraphFloorIds]); // eslint-disable-line react-hooks/exhaustive-deps
  const closureNoteFor = (id: string | undefined) => cardClosure?.closure && cardClosure.id === id && cardClosure.list === venue.closures ? closureSentence(liftOnly && cardClosure.closure.kind !== 'corridor' ? 'liftClosed' : 'unavailable', cardClosure.closure, language) : undefined;
  const closureMarks = useMemo(() => venue.closures.flatMap((closure): ClosureMark[] => {
    if (closure.kind === 'corridor') return closure.floorId !== floorId ? [] : [{ id: closure.id, area: closure.area, at: [closure.area.reduce((sum, corner) => sum + corner[0], 0) / closure.area.length, closure.area.reduce((sum, corner) => sum + corner[1], 0) / closure.area.length] }];
    return activeGraph.nodes.filter(node => node.transitionId === closure.transitionId).map(node => { const casing = casingOf(node, activeFloor.mapFeatures ?? EMPTY_FEATURES); return { id: closure.id, at: casing ? casingCentre(casing) : node.point }; });
  }), [venue.closures, floorId, activeGraph, activeFloor.mapFeatures]);
  /** Every way the start changes: stop the route, keep the destination, and wait for Go (D051). */
  function changeStart(roomId: string | null) { quickPress.current += 1; setQuickAsk(null); stopPlayback(); setRouteArmed(false); setSelectedTransitionId(null); setCustomStartId(roomId); setJourneyStarted(false); setPlaybackPhase('idle'); }
  function togglePlayback() {
    noticePaused.current = false; setFloorNotice(null);
    if (floorNotice) dropFloorSentence();
    if (playbackPhase === 'playing') { setPlaybackProgress(liveProgress.current); setPlaybackPhase('paused'); return; }
    setJourneyStarted(true);
    setFollowCamera(!reducedMotion);
    if (reducedMotion || playbackDurationMs === 0) {
      liveProgress.current = 1; setPlaybackProgress(1);
      setPlaybackPhase('complete');
    } else {
      setPlaybackPhase('playing');
    }
  }
  // Seeking: progress follows the pointer through refs; React hears only about the start, the end and part (floor) changes.
  const seekTo = useCallback((progress: number) => {
    liveProgress.current = progress;
    const position = playbackPlanPosition(playbackPartsRef.current, progress);
    setLiveReveal(position);
    const partIndex = position ? playbackPartsRef.current.indexOf(position.part) : -1;
    if (partIndex !== livePartIndex.current) { livePartIndex.current = partIndex; setPlaybackProgress(progress); }
    syncCaption(progress, false);
  }, [syncCaption]);
  const beginScrub = useCallback(() => {
    if (!scrubbingRef.current) {
      scrubWasPlaying.current = phaseRef.current === 'playing';
      scrubbingRef.current = true;
      routeVoice.stop(); // the place it speaks of is being left
      if (noticePaused.current) { noticePaused.current = false; scrubWasPlaying.current = true; setFloorNotice(null); } // a drag ends the floor-change notice and playback continues from where it is released
      const position = playbackPlanPosition(playbackPartsRef.current, liveProgress.current);
      livePartIndex.current = position ? playbackPartsRef.current.indexOf(position.part) : -1;
    }
    setScrubbing(true); setFollowCamera(true); setJourneyStarted(true); setPlaybackPhase('paused');
  }, [routeVoice]);
  const endScrub = useCallback(() => {
    const progress = liveProgress.current;
    scrubbingRef.current = false; setScrubbing(false); setPlaybackProgress(progress);
    if (progress >= 1) { liveReveal.current = 1; liveReveal.key = Number.MAX_SAFE_INTEGER; setPlaybackPhase('complete'); return; }
    if (scrubWasPlaying.current) { playbackStartedAt.current = performance.now() - progress * durationRef.current; setPlaybackPhase('playing'); } else setPlaybackPhase('paused');
  }, []);
  // Dev/test only: playback state for browser checks. Ships nothing in production.
  useEffect(() => {
    if (process.env.NODE_ENV === 'production') return;
    (window as unknown as { __playback?: unknown }).__playback = {
      progress: () => liveProgress.current, reveal: () => liveReveal.current, phase: () => phaseRef.current, floor: () => floorIdRef.current,
      scrubbing: () => scrubbingRef.current, renders: () => renderCount.current, duration: () => durationRef.current, caption: () => captionIndexRef.current,
      steps: () => ({ steps: stepsRef.current.map(step => ({ kind: step.kind, type: step.type, en: step.text.en, ar: step.text.ar, nodeMs: step.nodeMs, voice: step.voice })), announceMs: planRef.current.announceMs, spoken: planRef.current.spoken, speechMs: planRef.current.speechMs, factors: planRef.current.factors, totalMs: planRef.current.totalMs, voiceStartMs: planRef.current.voiceStartMs }),
    };
  }, []);
  // Keyboard and Braille access (D029): jump to a step and stay paused there; the scrubber, caption and map follow through the same refs a drag uses.
  const goToStep = useCallback((index: number) => {
    const plan = planRef.current; const last = plan.announceMs.length - 1;
    if (last < 0) return;
    const at = Math.min(last, Math.max(0, index));
    const progress = phoneRef.current && at === last && last > 0 ? 1 : progressAtStep(plan, at);
    beginScrub(); scrubWasPlaying.current = false; seekTo(progress); scrubberHandle.current?.set(progress); endScrub(); setKbDriven(true); setPhoneStep(at);
  }, [beginScrub, seekTo, endScrub]);
  const kbSteps = useMemo(() => routeSteps.map(step => [step.text[language], step.note?.[language]].filter(Boolean).join(' ')), [routeSteps, language]);
  const kbRoute: KbRouteState = !destinationRoom || !routeArmed ? 'none' : showTransitionChoice ? 'choose' : route?.status === 'ok' && routeSteps.length ? 'ready' : route || bundleLoadError ? 'failed' : 'finding';
  // Phone (feature 3): the unfinished destination stays on the phone for a second scan (T308), until the visitor arrives, ends the route or forgets it.
  const [resumeRoute, setResumeRoute] = useState<SavedRoute | null>(null);
  useEffect(() => { if (entry?.address === 'point' && !preview) setResumeRoute(savedRoute()); }, [entry?.address]);
  useEffect(() => { if (phone && !preview && routeKey && destinationId) { saveRoute({ destinationId, accessibleOnly }); setResumeRoute(null); } }, [phone, routeKey, destinationId, accessibleOnly]);
  useEffect(() => { if (phone && !preview && playbackPhase === 'complete') forgetRoute(); }, [phone, playbackPhase]);
  const resumePlace = resumeRoute && !destinationId ? allPlaces.find(place => place.id === resumeRoute.destinationId && place.id !== customStartId && !destinationBlock(place)) ?? null : null;
  /** End (and Done): the route goes, the map takes its default view. The start the visitor chose stays. */
  function endRoute() { stopPlayback(); audio.current?.stop(); setDestinationId(null); setRouteArmed(false); setSelectedTransitionId(null); setSelectedId(null); setSignLanguageRoomId(null); setJourneyStarted(false); setPlaybackPhase('idle'); setZoom(1); setReset(value => value + 1); }
  function endPhoneRoute() { if (!preview) forgetRoute(); setResumeRoute(null); endRoute(); }
  // Pressed by the keyboard or a screen reader: the card is gone, so the focus goes to the search field that takes its place.
  const toSearch = useRef(false);
  function endShownRoute(press: { detail: number }) { toSearch.current = press.detail === 0; endRoute(); }
  const phoneNotes = [...(detour ? [detourSentence(detour, closedLanding(detour), language)] : []), ...(partialRoute ? [t(language, 'partialRouteNote')] : []), ...(destinationRoom?.navigationNote ? [destinationRoom.navigationNote[language]] : [])];
  // At a floor-change step: the floor you are on and the one the lift or stairs take you to.
  const phoneChange = (index: number) => {
    const step = routeSteps[index]; if (step?.kind !== 'vertical' || !route || !selectedRoutingGraph) return null;
    const floorOf = (id: string) => selectedRoutingGraph.nodes.find(node => node.id === id)?.floorId;
    const now = floorOf(step.nodeId); const next = route.nodeIds.slice(route.nodeIds.indexOf(step.nodeId) + 1).map(floorOf).find(floor => floor && floor !== now);
    return now && next ? { now: floorName(now), next: floorName(next) } : null;
  };
  const phoneRoute: PhoneRoute = !destinationRoom ? { state: 'none' }
    : !routeArmed ? { state: 'waiting', name: roomName(destinationRoom, language), onGo: () => goToRoom(destinationRoom.id) }
    : route?.status === 'ok' && routeSteps.length ? { state: 'ready', name: roomName(destinationRoom, language), meta: floorName(destinationRoom.floorId), floor: floorName(floorId), steps: routeSteps, index: Math.min(phoneStep, routeSteps.length - 1), change: phoneChange(Math.min(phoneStep, routeSteps.length - 1)), notes: phoneNotes, onStep: index => { audio.current?.stop(); goToStep(index); }, onEnd: endPhoneRoute, onListen: settings.voiceEnabled && audioSupported && !voiceMissing ? () => { setMuted(false); audio.current?.setMuted(false); routeVoice.speak(routeSteps[Math.min(phoneStep, routeSteps.length - 1)].text[language], language); } : null }
    : { state: route || bundleLoadError ? 'failed' : 'finding', name: roomName(destinationRoom, language), reason: blockedMessage || noLiftMessage || route?.reason?.[language], onEnd: endPhoneRoute };
  // The code beside a route on a big screen (T307). The address holds both ends, so it needs a start that is a place; without a public address there is nothing a phone could open.
  const [scannedCode] = useState<ScannedCode | null>(() => entry?.address === 'point' && entry.hereId ? { type: 'qr-scan', item: entry.hereId } : entry?.address === 'route' && entry.destinationId ? { type: 'handoff', item: entry.destinationId } : null);
  const handoffBase = isScreen ? venue.settings.publicBaseUrl : null;
  const handoffUrl = handoffBase && route?.status === 'ok' && startRoom && destinationRoom ? handoffBase + routeLinkPath({ start: startRoom.id, destination: destinationRoom.id, via: crossFloor ? selectedTransitionId : null, accessibleOnly, language }) : null;
  const handoff = handoffUrl && destinationRoom ? <HandoffCode url={handoffUrl} name={roomName(destinationRoom, language)} language={language} docked={lowReach} /> : null;
  const closeSignLanguage = useCallback(() => setSignLanguageRoomId(null), []);

  // Room pop-up (D034): the selected room, or in Follow view the route destination (compact label growing into the card on approach).
  const popupBridge = useState(createPopupBridge)[0];
  // Dev/test only: the pop-up bridge, so browser checks can read where the card went and which blocks it covers (D042).
  useEffect(() => { if (process.env.NODE_ENV !== 'production') (window as unknown as { __popupBridge?: unknown }).__popupBridge = popupBridge; }, [popupBridge]);
  useEffect(() => { setFollowPopupClosed(false); setCardExpanded(false); }, [destinationId, playbackPhase]);
  useEffect(() => { if (playbackPhase === 'playing') pauseCardMedia(); }, [playbackPhase]);
  // D039: while a route is in progress the destination card is a chip (normal view) or the small label (Follow view); it opens in full when the
  // visitor taps the room or the chip, and by itself when the route completes. The card of another room the visitor taps is always whole.
  // D050: the destination block pulses while a route plays, is paused or has arrived, until the route is cleared or another room is selected.
  const destinationPulseId = destinationId && (selectedId === null || selectedId === destinationId) && (playbackPhase === 'playing' || playbackPhase === 'paused' || playbackPhase === 'complete') ? destinationId : null;
  const routeInProgress = playbackPhase === 'playing' || playbackPhase === 'paused' || scrubbing;
  const followRoom = !followPopupClosed && destinationId && ((followViewOn && (playbackPhase === 'playing' || scrubbing)) || playbackPhase === 'complete') ? floorPlaces.find(room => room.id === destinationId) ?? null : null;
  // On a phone only a tap opens a card: by itself it would cover the last step.
  const popupRoom = selected ?? (phone ? null : followRoom);
  const popupContent = popupRoom === selected ? selectedContent : popupRoom ? allContents.find(item => item.id === popupRoom.contentRef) : null;
  // The floating card mounts in the render after the tap that selects its room (its markup, layout and measuring were about half of that tap, D038); closing is immediate.
  const deferredPopupRoom = useDeferredValue(popupRoom);
  // Only a room the visitor selected is deferred; the follow-view card (floor changes during playback) mounts with its floor.
  const shownPopupRoom = popupRoom && popupRoom === selected ? deferredPopupRoom : popupRoom;
  const shownPopupContent = shownPopupRoom === popupRoom ? popupContent : shownPopupRoom ? allContents.find(item => item.id === shownPopupRoom.contentRef) : null;

  // Low reach (D036): every control in a strip along the bottom edge. The strip's room card replaces the floating pop-up, the pad moves the map camera.
  const captionSize = useA11y(setting => setting.captionSize);
  const padBridge = useState(createPadBridge)[0];
  // Stepping (D037): the directory result narrowed by the published curation of this floor. The Rooms section keeps the full result.
  const floorCuration = curationForFloor(settings.lowReachStepping ?? DEFAULT_SETTINGS.lowReachStepping, floorId);
  const steppable = useMemo(() => filterSteppable(results.filter(room => room.floorId === floorId), floorCuration), [results, floorId, floorCuration]);
  const curatedFloorEmpty = useMemo(() => filterSteppable(listedFloorRooms, floorCuration).length === 0, [listedFloorRooms, floorCuration]);
  const low = useLowReach({ on: lowReach, language, rooms: steppable, selectedId, destinationId, floorId, onSelectRoom: selectRoom, padBridge, reducedMotion });
  const stripPct = settings.lowReachStripHeight ?? DEFAULT_SETTINGS.lowReachStripHeight;
  // One view at a time (D167): the place's card while it is open or asking, then the panels the visitor opened, then the way, then find.
  const lowView: LowReachView = choice || (selected && !(routeArmed && selectedId === destinationId)) ? 'place' : low.moveOpen ? 'move' : routeArmed && destinationId && !showTransitionChoice ? 'way' : low.offersOpen && shownOffers.length ? 'offers' : 'find';
  // Its search shows every floor's pictures.
  useEffect(() => { if (lowReach) for (const directory of directories) if (!graphIsCurrent(directory.floor.id)) void ensureFloorBundle(directory.floor.id).catch(error => setBundleLoadError(String(error))); }, [lowReach, directories, ensureFloorBundle]); // eslint-disable-line react-hooks/exhaustive-deps
  const routeReady = route?.status === 'ok' && playbackParts.length > 0;
  // The strip's scrubber mounts with the way view, after playback may already be running: bring its thumb to the live position.
  useEffect(() => {
    if (!lowReach || lowView !== 'way') return;
    if (phaseRef.current === 'playing' && !hold.current.still) scrubberHandle.current?.run(liveProgress.current, (1 - liveProgress.current) * durationRef.current);
    else scrubberHandle.current?.set(liveProgress.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lowReach, lowView, routeReady, playbackPhase === 'idle']);
  /** The card's close button: it also withdraws the question it was asking. */
  function closeCard() { if (showTransitionChoice) closeTransitionChoice(); setSelectedId(null); setSignLanguageRoomId(null); setFollowPopupClosed(true); }
  const popupCardProps = popupRoom ? { room: popupRoom, content: popupContent, floor: activeFloor.floor, language, audioSupported, voiceMissing, voiceAllowed: settings.voiceEnabled, onClose: closeCard, choice: popupRoom.id === destinationId ? choice : undefined, onDestination: () => goToRoom(popupRoom.id), closureNote: closureNoteFor(popupRoom.id), hasSimilar: similarTo(popupRoom).length > 0, onStart: () => { changeStart(popupRoom.id); setMode('navigate'); }, speech: cardControls, onSpeak: () => { if (phaseRef.current !== 'playing') cardSpeech.speak(speechText, language); }, onStop: () => cardSpeech.stop(), onSignLanguage: () => setSignLanguageRoomId(popupRoom.id) } : null;

  // The same card on the main screen and in the Low reach strip.
  const routeCard = destinationRoom && <RouteCard language={language} placeName={roomName(destinationRoom, language)} state={kbRoute === 'ready' ? 'ready' : kbRoute === 'failed' ? 'failed' : 'finding'} reason={blockedMessage || noLiftMessage || route?.reason?.[language] || (route ? undefined : bundleLoadError ?? undefined)}
            steps={routeSteps} index={captionIndex} onward={captionOnward} quiet={kbDriven} captions={settings.captionsEnabled && captionsOn} phase={playbackPhase} reducedMotion={reducedMotion} partial={partialRoute} detour={detour ? detourSentence(detour, closedLanding(detour), language) : undefined}
            notes={{ distance: route?.status === 'ok' && route.distanceUnit === 'meter' ? `${Math.round(route.distance)} ${t(language, 'meters')}` : t(language, 'routeOnPlan'), drawing: selectedRoutingGraph?.routingPolicy === 'drawing-based', start: startRoom?.navigationNote?.[language], destination: destinationRoom.navigationNote?.[language], floorChange: routeInstructions.some(instruction => ['stairs', 'elevator', 'escalator'].includes(instruction.type)) ? transitionInstruction?.text[language] ?? floorName(destinationRoom.floorId) : undefined }}
            wholeMap={wholeMap} wholeMapAction={lowReach} onWholeMap={() => { if (!lowReach) setFollowView(value => !value); else { setFollowCamera(false); setZoom(1); setReset(value => value + 1); } }} onToggle={togglePlayback} onReplay={() => setRouteRequest(count => count + 1)} onEnd={endShownRoute}
            scrubber={playbackParts.length > 0 && playbackPhase !== 'idle' ? <RouteScrubber parts={playbackParts} language={language} rtl={getDirection(language) === 'rtl'} value={playbackProgress} handle={scrubberHandle} floorLabel={floorLabelFor} onScrubStart={beginScrub} onScrub={seekTo} onScrubEnd={endScrub} /> : null} />;
  return <OfferMarksProvider value={offerMarks}><div className="wayfinding-app" dir={getDirection(language)} data-language={language} data-low-reach={lowReach ? '' : undefined} data-phone={phone ? '' : undefined} data-floor-notice={floorNotice ? '' : undefined} data-route-screen={routeScreen ? '' : undefined} data-directory-open={directoryCollapsed ? undefined : ''} style={{ '--lr-strip-pct': stripPct } as React.CSSProperties}>
    <KeyboardNav key={`kb-${visit}`} language={language} rooms={listedAllRooms} destination={destinationRoom ? { name: roomName(destinationRoom, language), code: destinationRoom.code } : null} route={kbRoute} steps={kbSteps} stepIndex={captionIndex} playing={playbackPhase === 'playing'} resetToken={kioskResets} resetFocus={kbReset} onChoose={id => { track('place-from-search', id); goToRoom(id); }} onStep={goToStep} />
    {!phone && !routeScreen && <a className="skip-link" href="#directory" onClick={event => { event.preventDefault(); document.querySelector<HTMLElement>('[data-testid="search-open"]')?.click(); }}>{t(language, 'skipToDirectory')}</a>}
    {lowReach && <a className="skip-link" href="#lr-room-search" onClick={event => { event.preventDefault(); if (lowView !== 'find') { if (selectedId) closeCard(); low.setMoveOpen(false); low.setOffersOpen(false); if (destinationId) endRoute(); } requestAnimationFrame(() => document.getElementById('lr-room-search')?.focus()); }}>{t(language, 'skipToDirectory')}</a>}
    {!inHand && <LowReachToggle language={language} />}
    <header className="app-header"><a className="brand" href="#main-content" aria-label={t(language, 'appTitle')}><span className="brand-icon"><img src="/academy-logo.webp" alt="" /></span><span><strong><SignLabel text={c.brand} language={language} /></strong><small><SignLabel text={c.wayfinding} language={language} /></small></span></a>
      <div className="header-actions">
        {!routeScreen && (destinationId || selectedTransitionId || selectedId || customStartId || floorId !== (homeFloorId ?? defaultOriginDirectory.floor.id)) && <button className="reset-kiosk" onClick={resetKiosk} data-testid="reset-kiosk"><RotateCcw size={15} /><SignLabel text={kioskNode ? c.resetKiosk : t(language, 'resetPlanningRoute')} language={language} /></button>}
        <button className="icon-button header-audio" onClick={() => setMuted(!muted)} title={t(language, muted ? 'unmuteAudio' : 'muteAudio')} aria-label={t(language, muted ? 'unmuteAudio' : 'muteAudio')} aria-pressed={muted}>{muted ? <VolumeX size={20} /> : <Volume2 size={20} />}</button>
        {!lowReach && <LanguageSwitch language={language} onChange={setLanguage} />}
      </div></header>
    <main id="main-content" className={`main-layout ${directoryCollapsed ? 'directory-collapsed' : ''}`}>
      {bundleLoadError && <p role="alert" data-testid="bundle-load-error">{bundleLoadError}</p>}
      {routeArmed && destinationId && !route && (!graphIsCurrent(startFloorId) || (crossFloor && !graphIsCurrent(destinationRoom?.floorId ?? ''))) && !bundleLoadError && <p role="status" className="sr-only" data-testid="route-data-loading">{t(language, 'loading')}</p>}
      {!phone && <PlaceSearch language={language} title={c.welcome} open={!directoryCollapsed} onOpen={() => { quickPress.current += 1; setQuickAsk(null); setMode('browse'); setDirectoryCollapsed(false); }} onClose={() => setDirectoryCollapsed(true)}>{close => <PlacePanel language={language} open={!directoryCollapsed} onClose={close} title={c.welcome} building={buildingId}
        tab={tab} onTab={setMode} spacesLabel={c.spaces} offersLabel={offersLabel} offers={shownOffers.length ? <OfferList language={language} label={offersLabel} items={shownOffers} onChoose={goToOffer} /> : null}
        floors={availableFloors.map(option => ({ id: option.id, name: option.name[language] }))} here={startRoom?.floorId ?? originFloorId} query={query} onQuery={setQuery} startName={startRoom ? roomName(startRoom, language) : defaultStartLabel}
        places={listedAllRooms as Room[]} found={found} selectedId={selectedId} onChoose={openResult}
        content={room => allContents.find(item => item.id === room.contentRef)} floorRooms={id => bundles.find(bundle => bundle.floorData.floor.id === id)?.floorData.rooms ?? []} emptyText={t(language, rooms.length ? 'noResults' : 'noRooms')}
        journey={<div className="navigation-panel"><div className="journey-fields"><label htmlFor="start-room"><span className="start-dot" /><SignLabel text={t(language, 'start')} language={language} /></label><select id="start-room" value={customStartId ?? ''} onChange={event => changeStart(event.target.value || null)} data-testid="start-select"><option value="">{defaultStartLabel}</option>{startOptions.map(room => <option key={room.id} value={room.id}>{optionLabel(room)}</option>)}</select><label htmlFor="destination-room"><MapPin size={14} /><SignLabel text={t(language, 'destination')} language={language} /></label><select id="destination-room" value={destinationId ?? ''} onChange={event => { const roomId = event.target.value || null; quickPress.current += 1; setQuickAsk(null); setSelectedTransitionId(null); setDestinationId(roomId); setRouteArmed(!!roomId); setSelectedId(roomId); }} data-testid="destination-select"><option value="">{t(language, 'chooseDestination')}</option>{destinationOptions.map(room => <option key={room.id} value={room.id} disabled={!!destinationBlock(room)}>{optionLabel(room)}{destinationBlock(room) ? ` · ${blockLabel(room, language)}` : ''}</option>)}</select>{destinationId && !routeArmed && <button type="button" className="secondary-button route-go" onClick={() => goToRoom(destinationId)} data-testid="route-go"><SignLabel text={t(language, 'goRoute')} language={language} /></button>}</div>{!customStartId && !screenPlace && !kioskNode && <p className="inline-note" data-testid="kiosk-status"><Info size={15} />{t(language, defaultStartRoom ? 'planningOriginNote' : 'kioskUnconfigured')}</p>}<label className="checkbox-label"><input type="checkbox" checked={accessibleOnly} onChange={event => setAccessibleOnly(event.target.checked)} /><SignLabel text={t(language, 'accessibleOnly')} language={language} /></label><button className="text-button reset-start" onClick={() => changeStart(null)}><SignLabel text={t(language, kioskNode ? 'clearStart' : 'restoreDefaultStart')} language={language} /></button>{(destinationId || selectedTransitionId) && <button type="button" className="secondary-button clear-route" onClick={() => { setSelectedTransitionId(null); setDestinationId(null); setRouteArmed(false); }} data-testid="clear-route"><RotateCcw size={15} aria-hidden="true" /><SignLabel text={t(language, 'resetRoute')} language={language} /></button>}</div>} />}</PlaceSearch>}
      <section className="map-workspace" aria-label={t(language, 'map')}>
        <div className="map-canvas" data-testid="floor-map" data-drawing-ready={readyDrawing === activeFloor.floor.mapAsset}>
          <FloorMap margin={phone || lowReach ? 1 : MAP_GROUND_MARGIN} closureMarks={closureMarks} light={phone} here={entry?.hereId && startRoom?.id === entry.hereId && startRoom.floorId === floorId ? startRoom.centroid : null} pulseId={destinationPulseId} reducedMotion={reducedMotion} floor={activeFloor.floor} rooms={rooms} points={floorMarkers} contents={activeContents} mapFeatures={activeFloor.mapFeatures} language={language} selectedId={selectedId} onSelect={selectRoom} onDrawingReady={setReadyDrawing} route={floorRoute} frameRoute={frameRoute} visualRoute={visualRoute} reveal={staticReveal} liveReveal={liveReveal} playbackPhase={playbackPhase} followCamera={followCamera && !routeScreen} followView={followViewOn} scrubbing={scrubbing} asleep={mapAsleep} zoom={zoom} zoomNudge={zoomNudge} reset={reset} turn={turn} onFlat={() => setFlatMap(true)} popupBridge={popupBridge} padBridge={lowReach ? padBridge : undefined} highlightId={lowReach ? low.highlightId : null} keepWhole={placeSheet} />
        </div>
        <div className="map-bottom-row"><div className="route-dock">
          <IdleNotice language={language} />
          {quickShown && !phone && !routeScreen && <div className="quick-wide"><QuickPlaces key={`quick-${visit}-${reset}`} {...quickProps} offers={offersButton} /></div>}
          {routeScreen && routeCard}
          </div>
          {!lowReach && !(phone && routeArmed) && !(routeScreen && !wholeMap) && <FloorSwitch language={language} floors={availableFloors.map(option => ({ id: option.id, name: option.name[language] }))} floorId={floorId} onChange={changeFloor} />}
        </div>
        {quickShown && !phone && !routeScreen && (playbackPhase === 'idle' || playbackPhase === 'stopped' || playbackPhase === 'ready') && <div className="quick-phone"><QuickPlaces key={`quick-phone-${visit}-${reset}`} {...quickProps} offers={offersButton} bar /></div>}
        {!(routeScreen && !wholeMap) && <div className="map-control-stack" role="group" aria-label={t(language, 'mapControls')}><button onClick={event => { markMapMoved(event.currentTarget); zoomBy(1.2); }} aria-label={t(language, 'zoomIn')}><Plus size={20} /></button><button onClick={event => { markMapMoved(event.currentTarget); zoomBy(1 / 1.2); }} aria-label={t(language, 'zoomOut')}><Minus size={20} /></button>{!flatMap && <button onClick={event => { markMapMoved(event.currentTarget); setTurn(value => value + 1); }} aria-label={t(language, 'turnMap')}><RotateCw size={19} /></button>}<span /><button className="map-reset" onClick={event => { event.currentTarget.closest('.wayfinding-app')?.removeAttribute('data-map-moved'); setZoom(1); setReset(value => value + 1); }} aria-label={t(language, 'resetView')}><LocateFixed size={19} /></button></div>}
        {!lowReach && handoff}
        {shownPopupRoom && !lowReach && !phone && <RoomPopup bridge={popupBridge} routeScreen={routeScreen} voiceAllowed={settings.voiceEnabled} room={shownPopupRoom} content={shownPopupContent} floor={activeFloor.floor} language={language} audioSupported={audioSupported} voiceMissing={voiceMissing} takeFocus={shownPopupRoom === selected && shownPopupRoom.id !== destinationId} destinationLabel={!choice && followViewOn && shownPopupRoom.id === destinationId && !cardExpanded} minimized={routeInProgress && shownPopupRoom.id === destinationId && !cardExpanded} onExpand={() => setCardExpanded(true)} paused={playbackPhase === 'paused'} scrubbing={scrubbing} reducedMotion={reducedMotion} layoutKey={`${playbackPhase}-${directoryCollapsed}-${routeScreen}-${wholeMap}`} onClose={closeCard} choice={shownPopupRoom.id === destinationId ? choice : undefined} onDestination={() => goToRoom(shownPopupRoom.id)} closureNote={closureNoteFor(shownPopupRoom.id)} hasSimilar={similarTo(shownPopupRoom).length > 0} onStart={() => { changeStart(shownPopupRoom.id); setMode('navigate'); if (routeScreen) setDirectoryCollapsed(false); /* the card goes: route planning, with its Go button, takes its place */ }} speech={cardControls} onSpeak={() => { if (phaseRef.current !== 'playing') cardSpeech.speak(speechText, language); }} onStop={() => cardSpeech.stop()} onSignLanguage={() => setSignLanguageRoomId(shownPopupRoom.id)} arrived={routeScreen && playbackPhase === 'complete' && shownPopupRoom.id === destinationId} />}
        {inHand && <WheelchairButton key={`wc-${visit}`} language={language} />}
        <QuickActions key={`qa-${visit}`} phone={inHand} language={language} onLanguage={setLanguage} zoom={zoom} onMapZoom={setZoom} captionsAllowed={settings.captionsEnabled} voiceAllowed={settings.voiceEnabled} brailleAllowed={settings.brailleEnabled ?? false} signsAllowed={settings.signsEnabled ?? false} audioSupported={audioSupported} voiceMissing={voiceMissing} />
      </section>
      {phone && <PhoneSheet language={language} herePoint={entry?.hereId && startRoom?.id === entry.hereId ? roomName(startRoom, language) : null} startName={startRoom ? roomName(startRoom, language) : defaultStartLabel} startNote={!customStartId && defaultStartRoom && !kioskNode ? t(language, 'planningOriginNote') : null} notice={entry?.notice && !destinationId ? p(language, entry.notice === 'code-retired' ? 'retired' : 'changed') : null}
        resume={resumePlace && resumeRoute ? { name: roomName(resumePlace, language), onContinue: () => { setAccessibleOnly(resumeRoute.accessibleOnly); goToRoom(resumePlace.id); }, onForget: () => { forgetRoute(); setResumeRoute(null); } } : null}
        floors={availableFloors.map(option => ({ id: option.id, name: option.name[language] }))} here={startRoom?.floorId ?? originFloorId} query={query} onQuery={setQuery} places={listedAllRooms as Room[]} found={results} content={room => allContents.find(item => item.id === room.contentRef)} floorRooms={id => bundles.find(bundle => bundle.floorData.floor.id === id)?.floorData.rooms ?? []} selectedId={selectedId} onPlace={openResult} onShown={() => { for (const option of availableFloors) void ensureFloorBundle(option.id).catch(() => {}); }} accessibleOnly={accessibleOnly} onAccessibleOnly={setAccessibleOnly}
        card={popupCardProps && (showTransitionChoice || !(routeArmed && selectedId === destinationId)) ? <DockedRoomCard {...popupCardProps} takeFocus /> : null} route={phoneRoute} offers={shownOffers.length ? { label: offersLabel, items: shownOffers, onChoose: goToOffer } : null} quick={<QuickPlaces key={`quick-ph-${visit}-${reset}`} {...quickProps} />}
        ad={venue.settings.adsOnPhones && venue.ads.length > 0 && readyDrawing ? <PhoneAd ads={venue.ads} language={language} /> : null} />}
    </main>
    <div className="sr-only" aria-live="polite" aria-atomic="true" data-testid="live-status">{selected && !phone ? `${t(language, 'selectedRoom')}: ${roomName(selected, language)}, ${selected.code}.` : ''} {quickQuestion?.sentence} {route && route.status !== 'ok' && !blocked ? route.reason?.[language] : ''} {muted ? t(language, 'audioMuted') : ''} {low.announcement} {floorNotice ? `${t(language, 'floorNoticeGoing')} ${floorName(floorNotice.floorId)}.` : ''}</div>
    {floorNotice && <FloorChangeNotice floorName={floorName(floorNotice.floorId)} language={language} rtl={getDirection(language) === 'rtl'} reducedMotion={reducedMotion} onContinue={continueAfterNotice} busy={routeVoice.pending} onGone={() => setFloorNotice(null)} />}
    {lowReach && <LowReachStrip language={language} view={lowView} selectedId={selectedId} muted={muted} onMute={() => setMuted(value => !value)}
      onStartOver={press => { low.setMoveOpen(false); low.setOffersOpen(false); setQuery(''); setCategory('all'); resetKiosk(press); }}
      onMove={lowView === 'find' || lowView === 'way' ? () => low.setMoveOpen(true) : undefined}
      floors={lowView === 'find' || lowView === 'move' ? <FloorSwitch language={language} floors={availableFloors.map(option => ({ id: option.id, name: option.name[language] }))} floorId={floorId} onChange={changeFloor} /> : null}>
      {lowView === 'find' && <FindPane language={language} lang={<LanguageSwitch language={language} onChange={setLanguage} />} query={query} onQuery={setQuery} category={category} onCategory={setCategory}
        quick={<QuickPlaces key={`quick-lr-${visit}-${reset}`} {...quickProps} offers={shownOffers.length ? { label: offersLabel, onOpen: () => low.setOffersOpen(true) } : undefined} />}
        places={[...listedFloorRooms, ...floorMarkers]} results={results} floors={availableFloors.map(option => ({ id: option.id, name: option.name[language] }))} floorId={floorId} selectedId={selectedId} highlightId={low.highlightId} onChoose={openResult} accessibleOnly={accessibleOnly} onAccessibleOnly={setAccessibleOnly}
        content={room => allContents.find(item => item.id === room.contentRef)} floorRooms={id => bundles.find(bundle => bundle.floorData.floor.id === id)?.floorData.rooms ?? []} />}
      {lowView === 'place' && popupCardProps && <DockedRoomCard {...popupCardProps} headExtra={<LanguageSwitch language={language} onChange={setLanguage} />} takeFocus />}
      {lowView === 'way' && <div className="lr-way"><div className="lr-way-lang"><LanguageSwitch language={language} onChange={setLanguage} /></div>{routeCard}{handoff}</div>}
      {lowView === 'offers' && <><ViewHead language={language} title={offersLabel} onBack={() => low.setOffersOpen(false)} lang={<LanguageSwitch language={language} onChange={setLanguage} />} /><OfferList language={language} label={offersLabel} items={shownOffers} onChoose={goToOffer} /></>}
      {lowView === 'move' && <><ViewHead language={language} title={t(language, 'lrMove')} hint={t(language, 'lrMoveHelp')} onBack={() => low.setMoveOpen(false)} lang={<LanguageSwitch language={language} onChange={setLanguage} />} />
        <MapPane language={language} bridge={padBridge} reduced={reducedMotion} onHome={() => { setZoom(1); setReset(value => value + 1); }} highlightName={low.highlighted ? `${roomName(low.highlighted, language)} · ${low.highlighted.code}` : null} canStep={steppable.length > 0} stepReason={steppable.length > 0 ? null : t(language, curatedFloorEmpty ? 'lrStepNoCurated' : 'lrNoRoomsToStep')} onPrevious={() => low.step(-1)} onNext={() => low.step(1)} onSelect={low.selectHighlighted} search={query.trim() ? { query: query.trim(), rooms: steppable.length, onClear: () => setQuery('') } : null} /></>}
    </LowReachStrip>}
    {signLanguageRoom && signLanguageContent?.signLanguageVideo?.url && <SignLanguageDialog room={signLanguageRoom} video={signLanguageContent.signLanguageVideo} language={language} onClose={closeSignLanguage} />}
    {/* The CMS preview counts nothing and never starts over or plays ads (D169). */}
    {!preview && <UsageTracking scanned={scannedCode} resetMarker={`${visit}:${kioskResets}`} startedRoute={{ destinationId, ready: route?.status === 'ok' }} />}
    {!preview && <ScreenIdle playing={playbackPhase === 'playing' || !!floorNotice} routeOpen={route?.status === 'ok' && (playbackPhase === 'paused' || playbackPhase === 'complete')} speech={cardSpeech} reducedMotion={reducedMotion} settled={!!readyDrawing} onRest={startOver} onMapAsleep={setMapAsleep} />}
    {closureDialogOpen && destinationRoom && <MaintenanceDialog language={language} title={roomName(destinationRoom, language)} message={closureMessage} places={offered} onChoose={goToRoom} onNewRoute={interrupted && !cutOff ? takeNewRoute : undefined} onClose={closeTransitionChoice} />}
  </div></OfferMarksProvider>;
}
