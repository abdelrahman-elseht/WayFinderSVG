'use client';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { startTransition, type MutableRefObject, useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Info, LocateFixed, MapPin, Minus, Plus, RotateCcw, RotateCw, Volume2, VolumeX } from 'lucide-react';
import type { Floor, FloorBundle, FloorData, Language, NavigationGraph, Point, RouteResult, Room, RoomCategory, RoomContent } from '@wayfinding/map-engine';
import { searchRooms } from '@wayfinding/search';
import { getDirection, t } from '@wayfinding/i18n';
import { createBrowserTTS, type TTSService } from '@wayfinding/audio';
import { findRoute } from '@wayfinding/routing';
import { createRouteSmoother, routeProtectedPoints, type VisualRoute } from '../../../packages/routing/src/visual-route';
import { routeSmootherFor } from '../lib/route-smoother-cache';
import { findRouteCached, smoothPartCached, speculationSteps, verticalTransitionOptions } from '../lib/route-prep';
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
import { buildCardSpeech, createCardSpeech, type CardSpeechController } from './room-popup/cardSpeech';
import type { WayOption } from './room-popup/WayChoice';
import { RouteScrubber, type ScrubberHandle } from './RouteScrubber';
import { RouteCaptions } from './RouteCaptions';
import { FloorSwitch } from './FloorSwitch';
import './quick/quick-narrow.css';
import './quick/side-layout.css';
import { useHandheld } from './phone/useHandheld';
import { WheelchairButton } from './a11y/WheelchairButton';
import { FloorChangeNotice } from './FloorChangeNotice';
import { onwardAt, planSteps, stepIndexAt, voiceIndexAt, type RouteStep } from '../lib/route-steps';
import { createRouteVoice, HOLD_CAP_MS } from '../lib/route-voice';
import { landingNames } from '../lib/landing-names';
import { playbackFor, prepareChoiceSteps } from '../lib/choice-prep';
import type { KioskSettings } from '../lib/kiosk-settings-store';
import { curationForFloor, defaultSteppingCuration, filterSteppable } from '../lib/low-reach-curation';
import { multiFloorNavigation, reviewedLiftPair, routeGraphForTransition } from '../lib/multi-floor-navigation';
import { QuickActions } from './a11y/QuickActions';
import { KeyboardNav, type KbRouteState } from './a11y/KeyboardNav';
import { a11yStore, useA11y, useLiftOnly } from './a11y/a11y-store';
import { NO_LIFT_ROUTE } from './a11y/cards-model';
import { AltText, DestinationAlt, SignLabel } from './a11y/AltText';
import { SPEECH_RATES } from './a11y/settings-model';
import { publicRoomsFor } from '../lib/public-rooms';
import { listedRooms, withSelectedRoom } from '../lib/listing-visibility';
import { roomName } from '../lib/display-name';
import { LanguageSwitch } from './language/LanguageSwitch';
import { PlaceSearch } from './search/PlaceSearch';
import { PlacePanel } from './search/PlacePanel';
import { QuickPlaces } from './quick/QuickPlaces';
import { RouteCard } from './route-card/RouteCard';
import { categoryTree, placesInGroupNamed } from '../lib/place-categories';
import { QUICK_KINDS, quickRooms, type QuickKind } from '../lib/quick-places';
import { nearestPlaces } from '../lib/nearest-place';
import { LowReachToggle } from './low-reach/LowReachToggle';
import { LowReachStrip, type LowReachView } from './low-reach/LowReachStrip';
import { MapPane } from './low-reach/MapPane';
import { FindPane } from './low-reach/FindPane';
import { ViewHead } from './low-reach/ViewHead';
import { DockedRoomCard } from './low-reach/DockedRoomCard';
import { useLowReach } from './low-reach/useLowReach';
import { createPadBridge } from './map-render/padBridge';
// Stable empties keep the memo chains below from recomputing on every render.
const DEFAULT_SETTINGS: KioskSettings = { captionsEnabled: true, voiceEnabled: true, brailleEnabled: false, signsEnabled: false, lowReachStripHeight: 45, lowReachStepping: defaultSteppingCuration() };
const EMPTY_POINTS: Point[] = [];
const EMPTY_PARTS: RoutePlaybackPart[] = [];
const EMPTY_STEPS: RouteStep[] = [];
const EMPTY_FEATURES: never[] = [];
const EMPTY_VISUAL: VisualRoute = { points: EMPTY_POINTS, sourceDistances: [], sourceLength: 0 };
const FloorMap = dynamic(() => import('./FloorMap'), { ssr: false });
function warmScene(bundle: FloorBundle, language: Language, front: boolean) {
  const { floorData } = bundle;
  void import('./FloorMap').then(({ warmFloorScene }) => warmFloorScene(floorData.floor, publicRoomsFor(floorData.rooms, floorData.building.id), bundle.contents, floorData.mapFeatures, language, front)).catch(() => {});
}
function warmMapDrawing(asset: string) {
  void import('./FloorMap').then(({ preloadFloorTexture }) => preloadFloorTexture(asset)).catch(() => {
    // The active map retries a failed texture request.
  });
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
/** Per quick kind: none on the shown floor, or one is there but no route leads to it. */
/** A press of the map's zoom or turn buttons is a move by the visitor (D-academy-6); FloorMap marks the drags and pinches. */
const markMapMoved = (from: Element) => from.closest('.wayfinding-app')?.setAttribute('data-map-moved', '');
const QUICK_NONE = { 'toilet-men': ['quickNoneMen', 'quickBlockedMen'], 'toilet-women': ['quickNoneWomen', 'quickBlockedWomen'], 'prayer-men': ['quickNonePrayerMen', 'quickBlockedPrayerMen'], 'prayer-women': ['quickNonePrayerWomen', 'quickBlockedPrayerWomen'] } as const;
type DirectoryRoom = Pick<Room, 'id' | 'code' | 'buildingId' | 'floorId' | 'name' | 'category' | 'centroid' | 'doorNodeId' | 'aliases' | 'public' | 'navigationPartial' | 'navigationNote' | 'geometryStatus' | 'contentRef'>;
type FloorDirectory = { floor: Floor; rooms: DirectoryRoom[]; kiosks: FloorData['kiosks']; navigationDefaults: FloorData['navigationDefaults']; revision: string };
const copy = { en: { brand: 'NAID', wayfinding: 'CAMPUS WAYFINDING', welcome: 'Where would you like to go?', explore: 'Explore the ground floor', all: 'All spaces', spaces: 'spaces', browse: 'Browse', navigate: 'Navigate', floorNote: 'One floor. Every destination.', selectedDetails: 'DESTINATION DETAILS', resetKiosk: 'Reset to kiosk', plan: 'Plan your visit', sourcePreview: 'Drawing detail', category: 'Filter by category' }, ar: { brand: 'الأكاديمية', wayfinding: 'دليل التنقل في الحرم', welcome: 'إلى أين تريد الذهاب؟', explore: 'استكشف الطابق الأرضي', all: 'جميع المساحات', spaces: 'مساحات', browse: 'استكشاف', navigate: 'التنقل', floorNote: 'طابق واحد. جميع الوجهات.', selectedDetails: 'تفاصيل الوجهة', resetKiosk: 'العودة إلى الكشك', plan: 'خطط لزيارتك', sourcePreview: 'تفصيل من الرسم', category: 'تصفية حسب الفئة' } };

/** The places whose name or code matches, then those of a lab group the words name. */
function withGroupNamed(places: Room[], query: string, language: Language): Room[] {
  const hits = searchRooms(places, query, language); const ids = new Set(hits.map(room => room.id));
  return [...hits, ...placesInGroupNamed(places, query).filter(room => !ids.has(room.id))];
}

export function WayfindingApp({ floorData, graph, contents, floorBundle, initialGraphLoaded = true, floorDirectories, initialRevision, floorBundles: suppliedFloorBundles, routeGraph: suppliedRouteGraph, floorOptions, audioService, configuredKioskId, settings = DEFAULT_SETTINGS }: { floorData?: FloorData; graph?: NavigationGraph; contents?: RoomContent[]; floorBundle?: FloorBundle; initialGraphLoaded?: boolean; floorDirectories?: FloorDirectory[]; initialRevision?: string; floorBundles?: FloorBundle[]; routeGraph?: NavigationGraph; floorOptions?: Floor[]; audioService?: TTSService; configuredKioskId?: string; settings?: KioskSettings }) {
  const router = useRouter();
  // Memoised: a fresh object per render would recreate `directories` and re-run its revision-reset effect forever.
  const initialBundle = useMemo(() => floorBundle ?? suppliedFloorBundles?.[0] ?? (floorData && graph && contents ? { floorData, graph, contents } : null), [floorBundle, suppliedFloorBundles, floorData, graph, contents]);
  if (!initialBundle) throw new Error('WayfindingApp requires a floor bundle');
  const directories = useMemo(() => floorDirectories ?? (suppliedFloorBundles ?? [initialBundle]).map(bundle => ({
    floor: bundle.floorData.floor,
    rooms: bundle.floorData.rooms,
    kiosks: bundle.floorData.kiosks,
    navigationDefaults: bundle.floorData.navigationDefaults,
    revision: '',
  })), [floorDirectories, suppliedFloorBundles, initialBundle]);
  const availableFloors = floorOptions ?? directories.map(directory => directory.floor);
  const defaultOriginDirectory = directories.find(directory => directory.floor.id === 'GF') ?? directories[0];
  const [language, setLanguage] = useState<Language>('en');
  const [readyDrawing, setReadyDrawing] = useState<string | null>(null);
  const [buildingId] = useState(initialBundle.floorData.building.id); const [floorId, setFloorId] = useState(initialBundle.floorData.floor.id);
  const [revisionOverrides, setRevisionOverrides] = useState<Map<string, string>>(() => new Map());
  const [bundles, setBundles] = useState<FloorBundle[]>(() => suppliedFloorBundles ?? [initialBundle]);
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
  const floorUrl = (id: string) => {
    const revision = floorRevision(id);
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
  useEffect(() => { setRevisionOverrides(new Map()); }, [directories]);
  // Once the first map frame is up, fetch the floors' data into memory (not into state, so routing sees the same floors as before)
  // and build each floor's route smoother in idle slices. A later tap then finds both ready.
  useEffect(() => {
    if (!readyDrawing) return;
    const ids = [floorId, ...directories.map(directory => directory.floor.id).filter(id => id !== floorId)];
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
        if (bundle && id !== floorIdRef.current) warmScene(bundle, languageRef.current, false);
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
  const [originFloorId, setOriginFloorId] = useState(() => directories.find(directory => directory.kiosks.some(item => item.id === configuredKioskId))?.floor.id ?? defaultOriginDirectory.floor.id);
  const [selectedId, setSelectedId] = useState<string | null>(null); const [customStartId, setCustomStartId] = useState<string | null>(null); const [destinationId, setDestinationId] = useState<string | null>(null);
  // A route is computed and played only while armed: choosing a destination or Go here arms it, changing the start (or clearing the route) disarms it, so the visitor presses Go for the new route.
  const [routeArmed, setRouteArmed] = useState(false);
  const [selectedTransitionId, setSelectedTransitionId] = useState<string | null>(null);
  const [signLanguageRoomId, setSignLanguageRoomId] = useState<string | null>(null);
  const [query, setQuery] = useState(''); const [category, setCategory] = useState('all'); /* a category or sub-category id of the tree (lib/place-categories.ts) */ const [mode, setMode] = useState<'browse' | 'navigate'>('navigate');
  const [journeyStarted, setJourneyStarted] = useState(false);
  const [playbackPhase, setPlaybackPhase] = useState<PlaybackPhase>('idle'); const [playbackProgress, setPlaybackProgress] = useState(0); const [followCamera, setFollowCamera] = useState(true); const [followView, setFollowView] = useState(true); const [cardExpanded, setCardExpanded] = useState(false);
  const [playbackRouteKey, setPlaybackRouteKey] = useState('');
  /** Counts every Go here: asking again for the route already shown must restart it exactly like a new route (the key alone does not change then). */
  const [routeRequest, setRouteRequest] = useState(0);
  // Floor-change notice (D049): shown once per floor change per playback; playback is paused while it shows (noticePaused) and resumes when it ends.
  // Said when a quick press leads off the floor that was shown. It belongs to that route: the next choice, End and Reset drop it.
  const [quickAsk, setQuickAsk] = useState<{ kind: QuickKind; shown: string; blocked: boolean; keyboard: boolean; choices: { id: string; floorId: string; to: 'go' | 'you' | 'floor' }[] } | null>(null);
  const [floorNotice, setFloorNotice] = useState<{ floorId: string } | null>(null); const noticePaused = useRef(false); const noticeShown = useRef(new Set<string>());
  const playbackTimer = useRef<number | null>(null); const playbackStartedAt = useRef(0);
  // Per-frame playback state lives in refs: the map reads it in its render loop, so React renders only at coarse points.
  const liveProgress = useRef(0); const liveReveal = useRef(0) as MutableRefObject<number> & { key?: number }; const livePartIndex = useRef(-1);
  const playbackPartsRef = useRef<RoutePlaybackPart[]>(EMPTY_PARTS); 
  // Scrubber: dragging pauses playback, writes the same refs the frame loop writes, and resumes from where it was released.
  const [scrubbing, setScrubbing] = useState(false);
  const scrubbingRef = useRef(false); const scrubWasPlaying = useRef(false); const scrubberHandle = useRef<ScrubberHandle | null>(null);
  const phaseRef = useRef<PlaybackPhase>('idle'); const durationRef = useRef(0); const floorIdRef = useRef(''); const renderCount = useRef(0); renderCount.current += 1;
  const muted = useA11y(setting => setting.voiceMuted); const setMuted = useCallback((next: boolean | ((current: boolean) => boolean)) => a11yStore.set({ voiceMuted: typeof next === 'function' ? next(a11yStore.get().voiceMuted) : next }), []);
  const captionsOn = useA11y(setting => setting.captions); const motionReduced = useA11y(setting => setting.reducedMotion); const speechRate = useA11y(setting => SPEECH_RATES[setting.speechRate]);
  const [audioSupported, setAudioSupported] = useState(true); const [accessibleOnly, setAccessibleOnly] = useState(false); const [zoom, setZoom] = useState(1); const [zoomNudge, setZoomNudge] = useState({ n: 0, factor: 1 }); const [reset, setReset] = useState(0); const [turn, setTurn] = useState(0); const [flatMap, setFlatMap] = useState(false); const [kioskResets, setKioskResets] = useState(0); const [kbDriven, setKbDriven] = useState(false); const [kbReset, setKbReset] = useState(false);
  const [directoryCollapsed, setDirectoryCollapsed] = useState(true); const [followPopupClosed, setFollowPopupClosed] = useState(false);
  const audio = useRef<TTSService | null>(null); const c = copy[language];
  // Card speech (F2/F4): the store holds playing/stopped and the spoken char index for the highlight. Rewind, Play and tap-to-seek on the card go through
  // cardControls, which keeps the existing rule that card speech never runs over route narration (phase 'playing') or after the journey started.
  const cardSpeech = useMemo(() => createCardSpeech(() => audio.current), []);
  const cardGuard = useRef({ journeyStarted: false }); cardGuard.current.journeyStarted = journeyStarted;
  const routeVoice = useMemo(() => createRouteVoice(() => audio.current), []);
  const [voiceMissing, setVoiceMissing] = useState(false); const voiceActiveRef = useRef(true);
  const cardControls = useMemo<CardSpeechController>(() => ({ ...cardSpeech, speak: (text, lang, startAt) => { if (phaseRef.current !== 'playing' && !cardGuard.current.journeyStarted) { audio.current?.setMuted(a11yStore.get().voiceMuted); /* Listen unmutes and speaks in the same tap */ cardSpeech.speak(text, lang, startAt); } } }), [cardSpeech]);
  const [captionIndex, setCaptionIndex] = useState(0); const captionIndexRef = useRef(0); const voicedIndexRef = useRef(-1); const [captionOnward, setCaptionOnward] = useState(false); const onwardRef = useRef(false); const arrivalCue = useRef<(() => void) | null>(null);
  const hold = useRef<{ cue: number; since: number; still: boolean }>({ cue: -2, since: 0, still: false });
  const stepsRef = useRef<RouteStep[]>(EMPTY_STEPS); const planRef = useRef(planSteps(EMPTY_STEPS, EMPTY_PARTS, 'en', false)); const languageRef = useRef<Language>('en'); const voiceOnRef = useRef(true);
  const currentBundle = bundles.find(bundle => bundle.floorData.floor.id === floorId) ?? initialBundle;
  const originDirectory = directories.find(directory => directory.floor.id === originFloorId) ?? defaultOriginDirectory;
  const activeFloor = currentBundle.floorData;
  const activeGraph = currentBundle.graph;
  const activeContents = currentBundle.contents;
  const allRooms = useMemo(() => directories.flatMap(directory => directory.rooms).filter(room => room.public && room.buildingId === buildingId), [directories, buildingId]);
  const floorLabelFor = useCallback((id: string) => id, []);
  const floorName = (id: string) => directories.find(directory => directory.floor.id === id)?.floor.name[language] ?? id;
  const allContents = useMemo(() => bundles.flatMap(bundle => bundle.contents), [bundles]);
  const rooms = useMemo(() => publicRoomsFor(activeFloor.rooms, buildingId), [activeFloor.rooms, buildingId]);
  const selected = rooms.find(room => room.id === selectedId) ?? null;
  const rawSelectedContent = selected ? allContents.find(item => item.id === selected.contentRef) : null;
  const selectedContent = rawSelectedContent && isPlaceholderVideo(rawSelectedContent) ? { ...rawSelectedContent, signLanguageVideo: undefined } : rawSelectedContent;
  const signLanguageRoom = signLanguageRoomId ? rooms.find(room => room.id === signLanguageRoomId) ?? null : null;
  const rawSignLanguageContent = signLanguageRoom ? allContents.find(item => item.id === signLanguageRoom.contentRef) : null;
  const signLanguageContent = rawSignLanguageContent && !isPlaceholderVideo(rawSignLanguageContent) ? rawSignLanguageContent : null;
  // What the card says aloud: name, code, the full description and the notes under More, built by the same function the card renders its highlighted words from.
  const speechText = useMemo(() => selected ? buildCardSpeech(selected, rawSelectedContent, language).text : '', [selected, rawSelectedContent, language]);
  // D061: lists offer only destinations (no corridors, stairs, lobbies, storage, IT and service rooms); the map, `rooms` and `allRooms` keep every block.
  const listedFloorRooms = useMemo(() => listedRooms(rooms), [rooms]);
  const listedAllRooms = useMemo(() => listedRooms(allRooms), [allRooms]);
  // Low reach's list and stepper: the shown floor's places, or what a search finds on every floor, narrowed to the chosen category or sub-category.
  const results = useMemo(() => {
    const places = query.trim() ? withGroupNamed(listedAllRooms as Room[], query, language) : listedFloorRooms;
    if (category === 'all') return places;
    const node = categoryTree(places).flatMap(item => [item, ...item.children ?? []]).find(item => item.id === category);
    return node ? node.places : [];
  }, [listedFloorRooms, listedAllRooms, query, language, category]);
  const kiosk = originDirectory.kiosks.find(item => item.buildingId === buildingId && item.floorId === originFloorId && (configuredKioskId ? item.id === configuredKioskId : originDirectory.kiosks.length === 1));
  const kioskNode = kiosk?.status === 'confirmed' ? kiosk.nodeId : null;
  const originRooms = originDirectory.rooms;
  const defaultStartRoom = originRooms.find(room => room.id === originDirectory.navigationDefaults?.startRoomId) ?? null;
  const startRoom = customStartId ? allRooms.find(room => room.id === customStartId) ?? null : kioskNode ? null : defaultStartRoom;
  const startNode = customStartId ? startRoom?.doorNodeId ?? null : kioskNode ?? defaultStartRoom?.doorNodeId ?? null;
  const defaultStartLabel = kioskNode ? t(language, 'kiosk') : defaultStartRoom ? `${roomName(defaultStartRoom, language)} (${t(language, 'defaultStart')})` : t(language, 'chooseStart');
  const destinationRoom = allRooms.find(room => room.id === destinationId) ?? null;
  // A start or destination chosen by tapping a hidden block (stairs, storage...) must still show in its select.
  const startOptions = useMemo(() => withSelectedRoom(allRooms, customStartId), [allRooms, customStartId]);
  const destinationOptions = useMemo(() => withSelectedRoom(allRooms, destinationId), [allRooms, destinationId]);
  const destinationNode = destinationRoom?.doorNodeId ?? null;
  const partialRoute = Boolean(startRoom?.navigationPartial || destinationRoom?.navigationPartial);
  const startFloorId = startRoom?.floorId ?? originFloorId;
  const crossFloor = !!destinationRoom && startFloorId !== destinationRoom.floorId;
  const liftPair = reviewedLiftPair(startFloorId, destinationRoom?.floorId ?? '');
  const routeGraph = useMemo(() => {
    if (suppliedRouteGraph) return suppliedRouteGraph;
    const routeBundles = liftPair
      ? bundles.filter(bundle => [startFloorId, destinationRoom?.floorId].includes(bundle.floorData.floor.id))
      : bundles;
    return routeBundles.length > 1 ? multiFloorNavigation(routeBundles) : undefined;
  }, [suppliedRouteGraph, bundles, liftPair, startFloorId, destinationRoom?.floorId]);
  const startGraph = bundles.find(bundle => bundle.floorData.floor.id === startFloorId)?.graph;
  const routingGraph = (crossFloor ? routeGraph : startGraph) ?? currentBundle.graph;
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
  const transitionGraphs = useMemo(() => {
    if (!routeGraph) return new Map<string, NavigationGraph>();
    const ids = routeGraph.edges.filter(edge => edge.id.startsWith('vertical-')).map(edge => edge.id.slice('vertical-'.length));
    return new Map([...ids].map(transitionId => [transitionId, routeGraphForTransition(routeGraph, transitionId)]));
  }, [routeGraph]);
  const transitionChoices = useMemo(() => {
    if (!crossFloor || !routeGraph || !destinationRoom || !graphIsCurrent(startFloorId) || !graphIsCurrent(destinationRoom.floorId)) return [];
    const options = verticalTransitionOptions(routeGraph, startFloorId, destinationRoom.floorId, liftPair);
    return options
      .map(option => ({ ...option, available: findRouteCached(
        transitionGraphs.get(option.transitionId) ?? routeGraph, startNode, destinationNode,
        { accessibleOnly, unsafeGeometry: startFloorId !== '02' && destinationRoom.floorId !== '02' },
      ).status === 'ok' }))
      .sort((left, right) => Number(left.type === 'elevator') - Number(right.type === 'elevator'));
  }, [crossFloor, routeGraph, transitionGraphs, destinationRoom, startFloorId, startNode, destinationNode, accessibleOnly, loadedGraphFloorIds, directories, liftPair]);
  useEffect(() => {
    if (!crossFloor || !destinationRoom) return;
    const destinationAsset = directories.find(directory => directory.floor.id === destinationRoom.floorId)?.floor.mapAsset;
    if (!destinationAsset) return;
    warmMapDrawing(destinationAsset);
    const destinationBundle = bundles.find(bundle => bundle.floorData.floor.id === destinationRoom.floorId);
    if (destinationBundle && graphIsCurrent(destinationRoom.floorId)) warmScene(destinationBundle, language, true);
  }, [crossFloor, destinationRoom, directories, bundles]);
  // While the transition dialog is open, route and smooth each available option in idle slices, so choosing one only reads the cache.
  useEffect(() => {
    if (!crossFloor || !destinationRoom || selectedTransitionId || !transitionChoices.some(option => option.available)) return;
    const unsafeGeometry = startFloorId !== '02' && destinationRoom.floorId !== '02';
    for (const option of transitionChoices) {
      if (!option.available) continue;
      const graph = transitionGraphs.get(option.transitionId);
      if (!graph) continue;
      let parts: RoutePlaybackPart[] | null = null; let index = 0;
      enqueueIdle({ key: `presmooth:${option.transitionId}`, step: () => {
        const okRoute = findRouteCached(graph, startNode, destinationNode, { accessibleOnly, unsafeGeometry });
        if (okRoute.status !== 'ok') return true;
        parts ??= routePlaybackPlan(graph, okRoute);
        const part = parts[index++];
        const bundle = part && bundles.find(item => item.floorData.floor.id === part.floorId);
        if (part && bundle) smoothFor(bundle.graph, part, okRoute);
        return index >= parts.length;
      } });
    }
    return () => cancelIdle('presmooth:');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transitionChoices, transitionGraphs, bundles, selectedTransitionId]);
  // Speculative route preparation (lib/route-prep.ts, D031): a selected room that is not yet the destination is routed from the current start in
  // idle slices (route, smoothed parts, warm destination floor), so "Go here" finds it in the same caches. Nothing visible changes and hover never gets here.
  useEffect(() => {
    const room = selectedId && selectedId !== destinationId ? allRooms.find(item => item.id === selectedId) : undefined;
    if (!room || !room.doorNodeId || !startNode) return;
    const missing = [startFloorId, room.floorId].filter(id => !graphIsCurrent(id));
    if (missing.length) { for (const id of missing) void ensureFloorBundle(id).catch(() => {}); return; }
    if (room.floorId !== startFloorId) {
      const asset = directories.find(directory => directory.floor.id === room.floorId)?.floor.mapAsset;
      if (asset) warmMapDrawing(asset);
      const destinationBundle = bundles.find(bundle => bundle.floorData.floor.id === room.floorId);
      if (destinationBundle) warmScene(destinationBundle, language, true);
    }
    const input = { bundles, suppliedRouteGraph, startFloorId, startNode, destinationFloorId: room.floorId, destinationNode: room.doorNodeId, accessibleOnly };
    // Same work on this thread, in idle slices: used when there is no worker (tests, a failed worker, a supplied route graph).
    const onThisThread = () => { const steps = speculationSteps(input); enqueueIdle({ key: 'speculate', step: () => steps.next().done === true }); };
    let cancelWorker: (() => void) | null = null;
    // A short delay first, so tapping through several rooms prepares only the one that stays selected; leaving or changing drops the work.
    const timer = setTimeout(() => {
      cancelWorker = suppliedRouteGraph ? null : speculateInWorker({ bundles, startFloorId, startNode, destinationFloorId: room.floorId, destinationNode: room.doorNodeId!, accessibleOnly, floorUrl }, onThisThread);
      if (!cancelWorker) onThisThread();
    }, 250);
    return () => { clearTimeout(timer); cancelIdle('speculate'); cancelWorker?.(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, destinationId, startNode, startFloorId, accessibleOnly, bundles, loadedGraphFloorIds, allRooms, suppliedRouteGraph]);
  // Opening the room directory means a room card is next: read the floor's source drawing now (the card's thumbnail), not at the tap (D032).
  // The wheelchair card (a11y/cards-model.ts): between floors the shortest mapped lift, without asking. 'no-lift' keeps no floor link at all, so the escalator is never used instead.
  const liftOnly = useLiftOnly();
  const shortestWay = (type: 'elevator' | 'escalator') => {
    const length = (option: typeof transitionChoices[number]) => !option.available ? Infinity : findRouteCached(transitionGraphs.get(option.transitionId)!, startNode, destinationNode, { accessibleOnly, unsafeGeometry: startFloorId !== '02' && destinationRoom?.floorId !== '02' }).distance;
    return transitionChoices.filter(option => option.type === type).sort((left, right) => length(left) - length(right))[0]?.transitionId;
  };
  const liftId = useMemo(() => {
    if (!liftOnly || !crossFloor) return null;
    return shortestWay('elevator') ?? 'no-lift';
  }, [liftOnly, crossFloor, transitionChoices]); // eslint-disable-line react-hooks/exhaustive-deps
  // The lift counts as the visitor's choice, so switching the card off later does not ask in the middle of the route.
  useEffect(() => { if (routeArmed && liftId && liftId !== 'no-lift') setSelectedTransitionId(liftId); }, [routeArmed, liftId]);
  const showTransitionChoice = routeArmed && crossFloor && !liftOnly && transitionChoices.some(option => option.available) && !selectedTransitionId;
  const selectedRoutingGraph = useMemo(() => {
    if (!crossFloor) return routingGraph;
    if (liftId) return routeGraphForTransition(routeGraph ?? routingGraph, liftId);
    if (liftPair) return transitionGraphs.get(liftPair) ?? routeGraphForTransition(routingGraph, liftPair);
    return (selectedTransitionId && transitionGraphs.get(selectedTransitionId)) || routingGraph;
  }, [routingGraph, transitionGraphs, crossFloor, selectedTransitionId, liftPair, liftId]);
  const foundRoute = useMemo(() => routeArmed && destinationId && graphIsCurrent(startFloorId)
    && (!crossFloor || (!!routeGraph && graphIsCurrent(destinationRoom!.floorId))) && !showTransitionChoice && !!selectedRoutingGraph
    ? findRouteCached(selectedRoutingGraph, startNode, destinationNode, {
      accessibleOnly, unsafeGeometry: startFloorId !== '02' && destinationRoom?.floorId !== '02',
    })
    : null,
  [selectedRoutingGraph, startNode, destinationNode, accessibleOnly, destinationId, routeArmed, crossFloor, routeGraph, showTransitionChoice, loadedGraphFloorIds, loadedGraphRevisions.current, startFloorId, destinationRoom?.floorId, directories]);
  const route = useMemo(() => liftId && foundRoute && foundRoute.status !== 'ok' ? { ...foundRoute, reason: NO_LIFT_ROUTE } : foundRoute, [liftId, foundRoute]);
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
  const landings = useMemo(() => new Map(bundles.flatMap(bundle => [...landingNames({ nodes: bundle.graph.nodes, features: bundle.floorData.mapFeatures ?? EMPTY_FEATURES })])), [bundles]);
  const destinationName = useMemo(() => destinationRoom ? { en: roomName(destinationRoom, 'en'), ar: roomName(destinationRoom, 'ar') } : undefined, [destinationRoom]);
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
    const unsafeGeometry = startFloorId !== '02' && destinationRoom.floorId !== '02';
    for (const option of transitionChoices) {
      if (!option.available) continue;
      const graph = transitionGraphs.get(option.transitionId);
      if (!graph) continue;
      const route = findRouteCached(graph, startNode, destinationNode, { accessibleOnly, unsafeGeometry });
      if (route.status !== 'ok') continue;
      const steps = prepareChoiceSteps({ graph, route, partialRoute, destinationNote: !!destinationRoom.navigationNote, destinationName, namesSource: directories, floorName: floorNameLocalized, landings, language, voiceActive, speechRate, rideFor });
      enqueueIdle({ key: `choice:${option.transitionId}`, step: () => steps.next().done === true });
    }
    return () => cancelIdle('choice:');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transitionChoices, transitionGraphs, selectedTransitionId, partialRoute, directories, landings, floorNameLocalized, language, voiceActive, speechRate, rideFor]);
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
  const frameRoute = activePart?.kind === 'transition' ? activePart.framePoints : floorRoute;
  // Smooth every loaded part when the route is set, so a floor change during playback does not stall on smoothing.
  // Keyed on the route result (the transition dialog and the chosen route share one object, see findRouteCached) and the part's points,
  // so smoothing done while the dialog is open is found again when the visitor chooses.
  const smoothFor = useCallback((graph: NavigationGraph, part: RoutePlaybackPart, okRoute: RouteResult | null): VisualRoute => {
    if (okRoute) return smoothPartCached(graph, part, okRoute);
    return routeSmootherFor(graph, part.floorId)(part.points, { protectedPoints: EMPTY_POINTS });
  }, []);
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
  // A screen in the hand has no Low reach (D-academy-6).
  const inHand = useHandheld();
  const lowReach = useA11y(setting => setting.lowReach) && !inHand;
  const followViewOn = followView && !reducedMotion && !lowReach;
  // The route screen: while a route is shown on the main screen, the route card stands at the bottom instead of the quick places.
  const routeScreen = !lowReach && routeArmed && !!destinationId && !showTransitionChoice;
  const wholeMap = !followViewOn;
  const placeSheet = useNarrowSheet() && !routeScreen && !lowReach;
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
  // A card the visitor paused does not start again by itself when only the language changes: it waits for Play. The cleanup, which stops the voice,
  // remembers whose pause that was; while that card stays silent, further switches keep it so.
  const quietCard = useRef<{ id: string; language: Language } | null>(null);
  useEffect(() => {
    const before = quietCard.current; quietCard.current = null; const id = selected?.id;
    const quiet = !!before && before.id === id && before.language !== language;
    if (speechText && !journeyStarted && !showTransitionChoice) { if (!quiet) cardSpeech.speak(speechText, language); } else if (!journeyStarted) cardSpeech.stop();
    return () => {
      const voice = cardSpeech.getState();
      // Still silent: nothing was spoken since the switch, so the store is not about this text.
      quietCard.current = id && (voice.state === 'paused' || quiet && voice.text !== speechText) ? { id, language } : null;
      cardSpeech.stop();
    };
  }, [speechText, language, journeyStarted, cardSpeech, selected?.id]);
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
    const completeImmediately = (reducedMotion || baseDurationMs === 0);
    setPlaybackRouteKey(routeKey); playbackStartedAt.current = performance.now(); liveProgress.current = completeImmediately ? 1 : 0; setPlaybackProgress(completeImmediately ? 1 : 0); scrubberHandle.current?.set(liveProgress.current); setJourneyStarted(true); setFollowCamera(!completeImmediately);
    syncCaption(liveProgress.current, false); voicedIndexRef.current = completeImmediately ? captionIndexRef.current : -1;
    setPlaybackPhase(completeImmediately ? 'complete' : 'playing');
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
  /** The notice said aloud, exactly its title and hint, once the cue before it has ended. */
  const floorSentence = useRef<(() => void) | null>(null);
  function sayFloorNotice(id: string) {
    floorSentence.current = routeVoice.whenFree(() => {
      const spoken = languageRef.current; const name = floorNameLocalized(id)?.[spoken];
      if (name && voiceOnRef.current && voiceActiveRef.current) routeVoice.speak(`${t(spoken, 'floorNoticeGoing')} ${name}. ${t(spoken, 'floorNoticeHint')}.`, spoken);
    });
  }
  /** The visitor ended the notice: the route goes on without waiting for the rest of it. */
  const dropFloorSentence = useCallback(() => { floorSentence.current?.(); floorSentence.current = null; routeVoice.stopSentence(); }, [routeVoice]);
  const continueAfterNotice = useCallback((byVisitor: boolean) => { if (byVisitor) dropFloorSentence(); if (!noticePaused.current) return; noticePaused.current = false; if (phaseRef.current === 'paused' && !scrubbingRef.current) setPlaybackPhase('playing'); }, [dropFloorSentence]);
  useEffect(() => { document.documentElement.lang = language; document.documentElement.dir = getDirection(language); }, [language]);
  function selectRoom(id: string) { if (showTransitionChoice && id !== destinationId) closeTransitionChoice(); quickPress.current += 1; setQuickAsk(null); setSelectedId(id); setSignLanguageRoomId(null); setCardExpanded(true); }
  function stopPlayback() { routeVoice.stop(); routeVoice.forget(); dropArrival(); noticePaused.current = false; setFloorNotice(null); if (playbackTimer.current !== null) window.cancelAnimationFrame(playbackTimer.current); playbackTimer.current = null; setPlaybackPhase('stopped'); liveProgress.current = 0; setPlaybackProgress(0); setFollowCamera(false); scrubberHandle.current?.set(0); }
  async function changeFloor(nextFloorId: string) {
    const drawing = directories.find(directory => directory.floor.id === nextFloorId)?.floor.mapAsset;
    if (drawing) warmMapDrawing(drawing);
    if (!graphIsCurrent(nextFloorId)) {
      try {
        floorComing.current = nextFloorId;
        await ensureFloorBundle(nextFloorId);
      } catch (error) {
        if (floorComing.current === nextFloorId) { floorComing.current = null; quickWaiting.current = null; }
        setBundleLoadError(error instanceof Error ? error.message : String(error));
        return;
      }
    }
    setBundleLoadError(null); floorComing.current = null;
    if (quickWaiting.current?.press !== quickPress.current) quickWaiting.current = null; // the visitor did something else since
    quickPress.current += 1; setQuickAsk(null);
    stopPlayback(); setFloorId(nextFloorId);
    // The visitor's explicit start (customStartId) survives a floor change: only the start controls or Reset clear it.
    setDestinationId(null); setRouteArmed(false); setSelectedTransitionId(null); setSelectedId(null); setJourneyStarted(false); setPlaybackPhase('idle');
    const params = new URLSearchParams(window.location.search); params.set('floor', nextFloorId);
    window.history.pushState(null, '', `${window.location.pathname}?${params.toString()}`);
  }
  /** The map's + and - buttons: the overview zoom (0.6 to 3 of the default view; the map also stops at its touch limit) and one step of the Follow view camera (D053). */
  function zoomBy(factor: number) { setZoom(value => Math.min(3, Math.max(.6, value * factor))); setZoomNudge(previous => ({ n: previous.n + 1, factor })); }
  function endRoute() { stopPlayback(); audio.current?.stop(); setDestinationId(null); setRouteArmed(false); setSelectedTransitionId(null); setSelectedId(null); setSignLanguageRoomId(null); setJourneyStarted(false); setPlaybackPhase('idle'); setZoom(1); setReset(value => value + 1); }
  // Ending with the keyboard or a screen reader takes the focus to the search field once the card is gone.
  const toSearch = useRef(false);
  function endShownRoute(press: { detail: number }) { toSearch.current = press.detail === 0; endRoute(); }
  // A route on the screen closes the panel: the card at the bottom says everything about it.
  useEffect(() => { if (routeScreen) setDirectoryCollapsed(true); }, [routeScreen, routeRequest, destinationId]);
  useEffect(() => { if (!routeScreen && toSearch.current) { toSearch.current = false; document.querySelector<HTMLElement>('[data-testid="search-open"]')?.focus({ preventScroll: true }); } }, [routeScreen]);
  // The places' thumbnails are pieces of their floor's drawing: the panel loads the floors it lists.
  useEffect(() => { if (!directoryCollapsed) for (const option of availableFloors) void ensureFloorBundle(option.id).catch(() => {}); }, [directoryCollapsed]); // eslint-disable-line react-hooks/exhaustive-deps
  const searching = query.trim() !== '';
  const found = useMemo(() => searching ? withGroupNamed(listedAllRooms as Room[], query, language) : [], [searching, listedAllRooms, query, language]);
  /** A place chosen in the panel: its floor is shown (that ends any route, as the floor buttons do) and its card opens. */
  async function openResult(id: string) {
    const room = allRooms.find(item => item.id === id);
    setDirectoryCollapsed(true);
    if (room && room.floorId !== floorIdRef.current) await changeFloor(room.floorId);
    selectRoom(id);
  }
  // Quick places: one press routes to the nearest of its kind. A later press, a chosen place or a reset drops an earlier press that is still loading.
  const quickAvailable = useMemo(() => new Set(QUICK_KINDS.filter(kind => quickRooms(listedAllRooms, kind).length)), [listedAllRooms]);
  const quickPress = useRef(0);
  // A quick press made while a chosen floor is still loading waits for it, then acts on that floor; otherwise the arriving floor would drop the press.
  const floorComing = useRef<string | null>(null); const quickWaiting = useRef<{ kind: QuickKind; keyboard: boolean; press: number } | null>(null);
  useEffect(() => { const waiting = quickWaiting.current; quickWaiting.current = null; if (waiting) void goToNearest(waiting.kind, waiting.keyboard); }, [floorId]); // eslint-disable-line react-hooks/exhaustive-deps
  async function goToNearest(kind: QuickKind, keyboard: boolean) {
    if (floorComing.current && floorComing.current !== floorId) { quickWaiting.current = { kind, keyboard, press: ++quickPress.current }; return; }
    const press = ++quickPress.current;
    const places = quickRooms(listedAllRooms, kind);
    const shownFloorId = floorIdRef.current; // the floor on the screen at the moment of the press
    setQuickAsk(null);
    if (!places.length) return;
    let loaded: FloorBundle[];
    try { loaded = await Promise.all([...new Set([startFloorId, shownFloorId, ...places.map(place => place.floorId)])].map(ensureFloorBundle)); }
    catch (error) { setBundleLoadError(error instanceof Error ? error.message : String(error)); return; }
    if (press !== quickPress.current) return;
    const near = nearestPlaces({ bundles: loaded, suppliedRouteGraph, startFloorId, shownFloorId, startNode, places, accessibleOnly });
    // With no way to any of them, the route to one (shown floor first) still opens, so the card says why there is none.
    if (!near) goToRoom((places.find(place => place.floorId === shownFloorId) ?? places.find(place => place.floorId === startFloorId) ?? places[0]).id);
    else if (near.shown.floorId === shownFloorId) goToRoom(near.shown.id);
    else { // The shown floor has none to reach: ask before any route starts (D-academy-3).
      const { visitor, shown } = near;
      setSelectedId(null); setSignLanguageRoomId(null);
      setQuickAsk({ kind, shown: shownFloorId, blocked: places.some(place => place.floorId === shownFloorId), keyboard,
        choices: visitor.id === shown.id ? [{ id: shown.id, floorId: shown.floorId, to: 'go' }] : [{ id: visitor.id, floorId: visitor.floorId, to: 'you' }, { id: shown.id, floorId: shown.floorId, to: 'floor' }] });
    }
  }
  // Closing the question without choosing gives the focus back to the button that was pressed, once the four buttons are back.
  const quickReturn = useRef<QuickKind | null>(null);
  const closeQuickAsk = useCallback((toButton: boolean) => { setQuickAsk(current => { if (current && toButton) quickReturn.current = current.kind; return null; }); }, []);
  useEffect(() => {
    if (quickAsk) {
      const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') closeQuickAsk(true); };
      document.addEventListener('keydown', onKey);
      return () => document.removeEventListener('keydown', onKey);
    }
    const kind = quickReturn.current; quickReturn.current = null;
    // The narrow bar has one button per pair, the wide row one per kind: only the layout on screen can take the focus.
    if (kind) for (const selector of [`[data-kinds~="${kind}"]`, `[data-testid="quick-${kind}"]`]) document.querySelectorAll<HTMLElement>(selector).forEach(button => button.focus({ preventScroll: true }));
  }, [quickAsk, closeQuickAsk]);
  useEffect(() => { quickPress.current += 1; setQuickAsk(null); }, [accessibleOnly, lowReach]);
  const floorLabel = (id: string) => floorNameLocalized(id)?.[language] ?? id;
  const quickQuestion = quickAsk && {
    sentence: t(language, QUICK_NONE[quickAsk.kind][quickAsk.blocked ? 1 : 0]).replace('{floor}', floorLabel(quickAsk.shown)), keyboard: quickAsk.keyboard,
    choices: quickAsk.choices.map(choice => ({ id: choice.id, label: t(language, choice.to === 'go' ? 'quickAskGo' : choice.to === 'you' ? 'quickAskYou' : 'quickAskFloor').replace('{shown}', floorLabel(quickAsk.shown)).replace('{floor}', floorLabel(choice.floorId)) })),
    onPick: goToRoom, onClose: (press: { detail: number }) => closeQuickAsk(press.detail === 0),
  };
  function resetKiosk(press?: { detail: number }) { setKbReset(press?.detail === 0); quickPress.current += 1; setQuickAsk(null); setDirectoryCollapsed(true); setMode('navigate'); stopPlayback(); setOriginFloorId(defaultOriginDirectory.floor.id); void ensureFloorBundle(defaultOriginDirectory.floor.id).then(() => setFloorId(defaultOriginDirectory.floor.id)).catch(error => setBundleLoadError(String(error))); setCustomStartId(null); setDestinationId(null); setRouteArmed(false); setSelectedTransitionId(null); setSelectedId(null); setSignLanguageRoomId(null); setQuery(''); setCategory('all'); setJourneyStarted(false); setFollowView(true); setZoom(1); setReset(value => value + 1); setKioskResets(value => value + 1); setKbDriven(false); audio.current?.stop(); }
  function goToRoom(id: string) { quickPress.current += 1; setQuickAsk(null); setKbDriven(false); stopPlayback(); setRouteRequest(count => count + 1); setSelectedTransitionId(null); setDestinationId(id); setRouteArmed(true); setSelectedId(id); // A cross-floor route asks lift or escalator first; the panel swap behind it follows in its own render so the question is not held up by it (D038).
    if (allRooms.find(room => room.id === id)?.floorId !== startFloorId) startTransition(() => setMode('navigate')); else setMode('navigate');
    setJourneyStarted(false); setPlaybackPhase('idle'); }
  const closeTransitionChoice = useCallback(() => {
    setSelectedTransitionId(null);
    setDestinationId(null); setRouteArmed(false);
  }, []);
  // The question stands in the place's own card (D167): lift and escalator, lift first; each stands for the shortest of its kind that has a route.
  const floorIndex = (id: string | undefined) => availableFloors.findIndex(option => option.id === id);
  const choice = showTransitionChoice ? {
    options: (['elevator', 'escalator'] as const).map((type): WayOption => {
      const ways = transitionChoices.filter(option => option.type === type);
      return { id: type, available: ways.some(option => option.available), name: ways.length === 1 && language === 'en' ? ways[0].name : '' }; // the data names lifts and escalators in English only
    }),
    down: floorIndex(destinationRoom?.floorId) < floorIndex(startFloorId),
    onChoose: (type: WayOption['id']) => setSelectedTransitionId(shortestWay(type) ?? null), onBack: closeTransitionChoice,
  } : undefined;
  // Asked without a card on screen (a quick place, the planning fields): the place's card opens to ask.
  useEffect(() => { if (showTransitionChoice && destinationRoom) { setSelectedId(destinationRoom.id); setFloorId(destinationRoom.floorId); } }, [showTransitionChoice, routeRequest, destinationId]); // eslint-disable-line react-hooks/exhaustive-deps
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
    const progress = at === 0 || plan.totalMs <= 0 ? 0 : Math.min(1, (plan.announceMs[at] + 0.5) / plan.totalMs);
    beginScrub(); scrubWasPlaying.current = false; seekTo(progress); scrubberHandle.current?.set(progress); endScrub(); setKbDriven(true);
  }, [beginScrub, seekTo, endScrub]);
  const kbSteps = useMemo(() => routeSteps.map(step => step.text[language]), [routeSteps, language]);
  const kbRoute: KbRouteState = !destinationRoom || !routeArmed ? 'none' : showTransitionChoice ? 'choose' : route?.status === 'ok' && routeSteps.length ? 'ready' : route || bundleLoadError ? 'failed' : 'finding';
  const closeSignLanguage = useCallback(() => setSignLanguageRoomId(null), []);

  // Room pop-up (D034): the selected room, or in Follow view the route destination (compact label growing into the card on approach).
  const popupBridge = useState(createPopupBridge)[0];
  // Dev/test only: the pop-up bridge, so browser checks can read where the card went and which blocks it covers (D042).
  useEffect(() => { if (process.env.NODE_ENV !== 'production') (window as unknown as { __popupBridge?: unknown }).__popupBridge = popupBridge; }, [popupBridge]);
  useEffect(() => { setFollowPopupClosed(false); setCardExpanded(false); }, [destinationId, playbackPhase]);
  // D039: while a route is in progress the destination card is a chip (normal view) or the small label (Follow view); it opens in full when the
  // visitor taps the room or the chip, and by itself when the route completes. The card of another room the visitor taps is always whole.
  // D050: the destination block pulses while a route plays, is paused or has arrived, until the route is cleared or another room is selected.
  const destinationPulseId = destinationId && (selectedId === null || selectedId === destinationId) && (playbackPhase === 'playing' || playbackPhase === 'paused' || playbackPhase === 'complete') ? destinationId : null;
  const routeInProgress = playbackPhase === 'playing' || playbackPhase === 'paused' || scrubbing;
  const followRoom = !followPopupClosed && destinationId && ((followViewOn && (playbackPhase === 'playing' || scrubbing)) || playbackPhase === 'complete') ? rooms.find(room => room.id === destinationId) ?? null : null;
  const popupRoom = selected ?? followRoom;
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
  // One view at a time (D167): the place's card while it is open or asking, then the map pad if opened, then the way, then find.
  const lowView: LowReachView = choice || (selected && !(routeArmed && selectedId === destinationId)) ? 'place' : low.moveOpen ? 'move' : routeArmed && destinationId && !showTransitionChoice ? 'way' : 'find';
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
  const popupCardProps = popupRoom ? { room: popupRoom, content: popupContent, floor: activeFloor.floor, language, audioSupported, voiceAllowed: settings.voiceEnabled, onClose: closeCard, choice: popupRoom.id === destinationId ? choice : undefined, onDestination: () => goToRoom(popupRoom.id), onStart: () => { changeStart(popupRoom.id); setMode('navigate'); }, speech: cardControls, onSpeak: () => { if (phaseRef.current !== 'playing') cardSpeech.speak(speechText, language); }, onStop: () => cardSpeech.stop(), onSignLanguage: () => setSignLanguageRoomId(popupRoom.id) } : null;

  // The same card on the main screen and in the Low reach strip.
  const routeCard = destinationRoom && <RouteCard language={language} placeName={roomName(destinationRoom, language)} state={kbRoute === 'ready' ? 'ready' : kbRoute === 'failed' ? 'failed' : 'finding'} reason={route?.reason?.[language] || (route ? undefined : bundleLoadError ?? undefined)}
            steps={routeSteps} index={captionIndex} onward={captionOnward} quiet={kbDriven} captions={settings.captionsEnabled && captionsOn} phase={playbackPhase} reducedMotion={reducedMotion} partial={partialRoute}
            notes={{ distance: route?.status === 'ok' && route.distanceUnit === 'meter' ? `${Math.round(route.distance)} ${t(language, 'meters')}` : t(language, 'routeOnPlan'), drawing: selectedRoutingGraph?.routingPolicy === 'drawing-based', start: startRoom?.navigationNote?.[language], destination: destinationRoom.navigationNote?.[language], floorChange: routeInstructions.some(instruction => ['stairs', 'elevator', 'escalator'].includes(instruction.type)) ? transitionInstruction?.text[language] ?? floorName(destinationRoom.floorId) : undefined }}
            wholeMap={wholeMap} wholeMapAction={lowReach} onWholeMap={() => { if (!lowReach) setFollowView(value => !value); else { setFollowCamera(false); setZoom(1); setReset(value => value + 1); } }} onToggle={togglePlayback} onReplay={() => setRouteRequest(count => count + 1)} onEnd={endShownRoute}
            scrubber={playbackParts.length > 0 && playbackPhase !== 'idle' ? <RouteScrubber parts={playbackParts} language={language} rtl={getDirection(language) === 'rtl'} value={playbackProgress} handle={scrubberHandle} floorLabel={floorLabelFor} onScrubStart={beginScrub} onScrub={seekTo} onScrubEnd={endScrub} /> : null} />;
  return <div className="wayfinding-app" dir={getDirection(language)} data-language={language} data-low-reach={lowReach ? '' : undefined} data-floor-notice={floorNotice ? '' : undefined} data-route-screen={routeScreen ? '' : undefined} data-directory-open={directoryCollapsed ? undefined : ''} style={{ '--lr-strip-pct': stripPct } as React.CSSProperties}>
    <KeyboardNav language={language} rooms={listedAllRooms} destination={destinationRoom ? { name: roomName(destinationRoom, language), code: destinationRoom.code } : null} route={kbRoute} steps={kbSteps} stepIndex={captionIndex} playing={playbackPhase === 'playing'} resetToken={kioskResets} resetFocus={kbReset} onChoose={goToRoom} onStep={goToStep} />
    {!routeScreen && <a className="skip-link" href="#directory" onClick={event => { event.preventDefault(); document.querySelector<HTMLElement>('[data-testid="search-open"]')?.click(); }}>{t(language, 'skipToDirectory')}</a>}
    {lowReach && <a className="skip-link" href="#lr-room-search" onClick={event => { event.preventDefault(); if (lowView !== 'find') { if (selectedId) closeCard(); low.setMoveOpen(false); if (destinationId) endRoute(); } requestAnimationFrame(() => document.getElementById('lr-room-search')?.focus()); }}>{t(language, 'skipToDirectory')}</a>}
    {!inHand && <LowReachToggle language={language} />}
    <header className="app-header"><a className="brand" href="#main-content" aria-label={t(language, 'appTitle')}><span className="brand-icon"><img src="/academy-logo.webp" alt="" /></span><span><strong><SignLabel text={c.brand} language={language} /></strong><small><SignLabel text={c.wayfinding} language={language} /></small></span></a>
      <div className="header-actions">
        {!routeScreen && !!(destinationId || selectedTransitionId || selectedId || customStartId || floorId !== defaultOriginDirectory.floor.id) && <button className="reset-kiosk" onClick={resetKiosk} data-testid="reset-kiosk"><RotateCcw size={15} /><SignLabel text={kioskNode ? c.resetKiosk : t(language, 'resetPlanningRoute')} language={language} /></button>}
        <button className="icon-button header-audio" onClick={() => setMuted(!muted)} title={t(language, muted ? 'unmuteAudio' : 'muteAudio')} aria-label={t(language, muted ? 'unmuteAudio' : 'muteAudio')} aria-pressed={muted}>{muted ? <VolumeX size={20} /> : <Volume2 size={20} />}</button>{!lowReach && <LanguageSwitch language={language} onChange={setLanguage} />}</div></header>
    <main id="main-content" className="main-layout">
      {bundleLoadError && <p role="alert" data-testid="bundle-load-error">{bundleLoadError}</p>}
      {routeArmed && destinationId && !route && (!graphIsCurrent(startFloorId) || (crossFloor && (!routeGraph || !graphIsCurrent(destinationRoom?.floorId ?? '')))) && !bundleLoadError && <p role="status" className="sr-only" data-testid="route-data-loading">{t(language, 'loading')}</p>}
      <PlaceSearch language={language} title={c.welcome} open={!directoryCollapsed} onOpen={() => { quickPress.current += 1; setQuickAsk(null); setMode('browse'); setDirectoryCollapsed(false); }} onClose={() => setDirectoryCollapsed(true)}>{close => <PlacePanel language={language} open={!directoryCollapsed} onClose={close} title={c.welcome} building={buildingId}
        tab={mode} onTab={setMode} spacesLabel={c.spaces}
        floors={availableFloors.map(option => ({ id: option.id, name: option.name[language] }))} here={startRoom?.floorId ?? originFloorId} query={query} onQuery={setQuery} startName={startRoom ? roomName(startRoom, language) : defaultStartLabel}
        places={listedAllRooms} found={found} selectedId={selectedId} onChoose={id => { void openResult(id); }}
        content={room => allContents.find(item => item.id === room.contentRef)} floorRooms={id => bundles.find(bundle => bundle.floorData.floor.id === id)?.floorData.rooms ?? []} emptyText={t(language, rooms.length ? 'noResults' : 'noRooms')}
        journey={<div className="navigation-panel"><div className="journey-fields"><label htmlFor="start-room"><span className="start-dot" /><SignLabel text={t(language, 'start')} language={language} /></label><select id="start-room" value={customStartId ?? ''} onChange={event => changeStart(event.target.value || null)} data-testid="start-select"><option value="">{defaultStartLabel}</option>{startOptions.map(room => <option key={room.id} value={room.id}>{roomName(room, language)} — {room.code} · {floorName(room.floorId)}</option>)}</select><label htmlFor="destination-room"><MapPin size={14} /><SignLabel text={t(language, 'destination')} language={language} /></label><select id="destination-room" value={destinationId ?? ''} onChange={event => { const roomId = event.target.value || null; quickPress.current += 1; setQuickAsk(null); setSelectedTransitionId(null); setDestinationId(roomId); setRouteArmed(!!roomId); setSelectedId(roomId); }} data-testid="destination-select"><option value="">{t(language, 'chooseDestination')}</option>{destinationOptions.map(room => <option key={room.id} value={room.id}>{roomName(room, language)} — {room.code} · {floorName(room.floorId)}</option>)}</select>{destinationId && !routeArmed && <button type="button" className="secondary-button route-go" onClick={() => goToRoom(destinationId)} data-testid="route-go"><SignLabel text={t(language, 'goRoute')} language={language} /></button>}</div>{!customStartId && !kioskNode && <p className="inline-note" data-testid="kiosk-status"><Info size={15} />{t(language, defaultStartRoom ? 'planningOriginNote' : 'kioskUnconfigured')}</p>}<label className="checkbox-label"><input type="checkbox" checked={accessibleOnly} onChange={event => setAccessibleOnly(event.target.checked)} /><SignLabel text={t(language, 'accessibleOnly')} language={language} /></label><button className="text-button reset-start" onClick={() => changeStart(null)}><SignLabel text={t(language, kioskNode ? 'clearStart' : 'restoreDefaultStart')} language={language} /></button>{(destinationId || selectedTransitionId) && <button type="button" className="secondary-button clear-route" data-testid="clear-route" onClick={() => { setSelectedTransitionId(null); setDestinationId(null); setRouteArmed(false); }}><RotateCcw size={15} aria-hidden="true" /><SignLabel text={t(language, 'resetRoute')} language={language} /></button>}</div>} />}</PlaceSearch>
      <section className="map-workspace" aria-label={t(language, 'map')}>
        <div className="map-canvas" data-testid="floor-map" data-drawing-ready={readyDrawing === activeFloor.floor.mapAsset}>
          <FloorMap pulseId={destinationPulseId} reducedMotion={reducedMotion} floor={activeFloor.floor} rooms={rooms} contents={activeContents} mapFeatures={activeFloor.mapFeatures} language={language} selectedId={selectedId} onSelect={selectRoom} onDrawingReady={setReadyDrawing} route={floorRoute} frameRoute={frameRoute} visualRoute={visualRoute} reveal={staticReveal} liveReveal={liveReveal} playbackPhase={playbackPhase} followCamera={followCamera && !routeScreen} followView={followViewOn} scrubbing={scrubbing} zoom={zoom} zoomNudge={zoomNudge} reset={reset} turn={turn} onFlat={() => setFlatMap(true)} popupBridge={popupBridge} padBridge={lowReach ? padBridge : undefined} highlightId={lowReach ? low.highlightId : null} keepWhole={placeSheet} />
        </div>
        <div className="map-bottom-row"><div className="route-dock">
          {!lowReach && !routeScreen && <div className="quick-wide"><QuickPlaces language={language} available={quickAvailable} onChoose={(kind, press) => { void goToNearest(kind, press.detail === 0); }} ask={quickQuestion} /></div>}
          {routeScreen && routeCard}
          </div>
          {!lowReach && !(routeScreen && !wholeMap) && <FloorSwitch language={language} floors={availableFloors.map(option => ({ id: option.id, name: option.name[language] }))} floorId={floorId} onChange={changeFloor} />}
        </div>
        {!lowReach && !routeScreen && <div className="quick-phone"><QuickPlaces bar key={`quick-bar-${kioskResets}`} onSpeak={words => { if (settings.voiceEnabled && !muted) audio.current?.speak(words, language); }} language={language} available={quickAvailable} onChoose={(kind, press) => { void goToNearest(kind, press.detail === 0); }} ask={quickQuestion} /></div>}
        {!(routeScreen && !wholeMap) && <div className="map-control-stack" role="group" aria-label={t(language, 'mapControls')}><button onClick={event => { markMapMoved(event.currentTarget); zoomBy(1.2); }} aria-label={t(language, 'zoomIn')}><Plus size={20} /></button><button onClick={event => { markMapMoved(event.currentTarget); zoomBy(1 / 1.2); }} aria-label={t(language, 'zoomOut')}><Minus size={20} /></button>{!flatMap && <button onClick={event => { markMapMoved(event.currentTarget); setTurn(value => value + 1); }} aria-label={t(language, 'turnMap')}><RotateCw size={19} /></button>}<span /><button className="map-reset" onClick={event => { event.currentTarget.closest('.wayfinding-app')?.removeAttribute('data-map-moved'); setZoom(1); setReset(value => value + 1); }} aria-label={t(language, 'resetView')}><LocateFixed size={19} /></button></div>}
        {shownPopupRoom && !lowReach && <RoomPopup bridge={popupBridge} routeScreen={routeScreen} voiceAllowed={settings.voiceEnabled} room={shownPopupRoom} content={shownPopupContent} floor={activeFloor.floor} language={language} audioSupported={audioSupported} voiceMissing={voiceMissing} takeFocus={shownPopupRoom === selected && shownPopupRoom.id !== destinationId} destinationLabel={!choice && followViewOn && shownPopupRoom.id === destinationId && !cardExpanded} minimized={routeInProgress && shownPopupRoom.id === destinationId && !cardExpanded} onExpand={() => setCardExpanded(true)} reducedMotion={reducedMotion} paused={playbackPhase === 'paused'} scrubbing={scrubbing} arrived={routeScreen && playbackPhase === 'complete' && shownPopupRoom.id === destinationId} layoutKey={`${playbackPhase}-${directoryCollapsed}-${routeScreen}-${wholeMap}`} onClose={closeCard} choice={shownPopupRoom.id === destinationId ? choice : undefined} onDestination={() => goToRoom(shownPopupRoom.id)} onStart={() => { changeStart(shownPopupRoom.id); setMode('navigate'); if (routeScreen) setDirectoryCollapsed(false); /* route planning, with its Go button, takes the card's place */ }} speech={cardControls} onSpeak={() => { if (phaseRef.current !== 'playing') cardSpeech.speak(speechText, language); }} onStop={() => cardSpeech.stop()} onSignLanguage={() => setSignLanguageRoomId(shownPopupRoom.id)} />}
        {inHand && <WheelchairButton language={language} />}
        <QuickActions phone={inHand} language={language} onLanguage={setLanguage} zoom={zoom} onMapZoom={setZoom} captionsAllowed={settings.captionsEnabled} voiceAllowed={settings.voiceEnabled} brailleAllowed={settings.brailleEnabled ?? false} signsAllowed={settings.signsEnabled ?? false} audioSupported={audioSupported} dirty={!!destinationId || !!selectedId || !!customStartId || !!quickAsk} busy={playbackPhase === 'playing' || !!floorNotice} onIdleReset={resetKiosk} />
      </section>
    </main>
    <div className="sr-only" aria-live="polite" aria-atomic="true" data-testid="live-status">{selected ? `${t(language, 'selectedRoom')}: ${roomName(selected, language)}, ${selected.code}.` : ''} {route && route.status !== 'ok' ? route.reason?.[language] : ''} {quickQuestion?.sentence} {muted ? t(language, 'audioMuted') : ''} {low.announcement} {floorNotice ? `${t(language, 'floorNoticeGoing')} ${floorName(floorNotice.floorId)}.` : ''}</div>
    {floorNotice && <FloorChangeNotice floorName={floorName(floorNotice.floorId)} language={language} rtl={getDirection(language) === 'rtl'} reducedMotion={reducedMotion} onContinue={continueAfterNotice} busy={routeVoice.pending} onGone={() => setFloorNotice(null)} />}
    {lowReach && <LowReachStrip language={language} view={lowView} selectedId={selectedId} muted={muted} onMute={() => setMuted(value => !value)}
      onStartOver={press => { low.setMoveOpen(false); setQuery(''); setCategory('all'); resetKiosk(press); }}
      onMove={lowView === 'find' || lowView === 'way' ? () => low.setMoveOpen(true) : undefined}
      floors={lowView === 'find' || lowView === 'move' ? <FloorSwitch language={language} floors={availableFloors.map(option => ({ id: option.id, name: option.name[language] }))} floorId={floorId} onChange={changeFloor} /> : null}>
      {lowView === 'find' && <FindPane language={language} lang={<LanguageSwitch language={language} onChange={setLanguage} />} query={query} onQuery={setQuery} category={category} onCategory={setCategory}
        quick={<QuickPlaces key={`quick-lr-${kioskResets}`} language={language} available={quickAvailable} onChoose={(kind, press) => { void goToNearest(kind, press.detail === 0); }} ask={quickQuestion} />}
        places={listedFloorRooms} results={results} floors={availableFloors.map(option => ({ id: option.id, name: option.name[language] }))} floorId={floorId} selectedId={selectedId} highlightId={low.highlightId} onChoose={id => { void openResult(id); }} accessibleOnly={accessibleOnly} onAccessibleOnly={setAccessibleOnly}
        content={room => allContents.find(item => item.id === room.contentRef)} floorRooms={id => bundles.find(bundle => bundle.floorData.floor.id === id)?.floorData.rooms ?? []} />}
      {lowView === 'place' && popupCardProps && <DockedRoomCard {...popupCardProps} headExtra={<LanguageSwitch language={language} onChange={setLanguage} />} takeFocus />}
      {lowView === 'way' && <div className="lr-way"><div className="lr-way-lang"><LanguageSwitch language={language} onChange={setLanguage} /></div>{routeCard}</div>}
      {lowView === 'move' && <><ViewHead language={language} title={t(language, 'lrMove')} hint={t(language, 'lrMoveHelp')} onBack={() => low.setMoveOpen(false)} lang={<LanguageSwitch language={language} onChange={setLanguage} />} />
        <MapPane language={language} bridge={padBridge} reduced={reducedMotion} onHome={() => { setZoom(1); setReset(value => value + 1); }} highlightName={low.highlighted ? `${roomName(low.highlighted, language)} · ${low.highlighted.code}` : null} canStep={steppable.length > 0} stepReason={steppable.length > 0 ? null : t(language, curatedFloorEmpty ? 'lrStepNoCurated' : 'lrNoRoomsToStep')} onPrevious={() => low.step(-1)} onNext={() => low.step(1)} onSelect={low.selectHighlighted} search={query.trim() ? { query: query.trim(), rooms: steppable.length, onClear: () => setQuery('') } : null} /></>}
    </LowReachStrip>}
    {signLanguageRoom && signLanguageContent?.signLanguageVideo?.url && <SignLanguageDialog room={signLanguageRoom} video={signLanguageContent.signLanguageVideo} language={language} onClose={closeSignLanguage} />}
  </div>;
}
