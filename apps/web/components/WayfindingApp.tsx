'use client';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, ArrowUpRight, Building2, Check, ChevronDown, Compass, Headphones, Info, Layers, LocateFixed, MapPin, Minus, Navigation, Plus, RotateCcw, Search, Square, Volume2, VolumeX, X } from 'lucide-react';
import type { Floor, FloorBundle, FloorData, Language, NavigationGraph, Point, RouteResult, Room, RoomCategory, RoomContent } from '@wayfinding/map-engine';
import { searchRooms } from '@wayfinding/search';
import { getDirection, t } from '@wayfinding/i18n';
import { createBrowserTTS, type TTSService } from '@wayfinding/audio';
import { findRoute } from '@wayfinding/routing';
import { createRouteSmoother, routeProtectedPoints, type VisualRoute } from '../../../packages/routing/src/visual-route';
import { playbackPlanDuration, playbackPlanPosition, routePlaybackPlan, type PlaybackPhase, type RoutePlaybackPart } from './routePlayback';
import { SignLanguageDialog } from './SignLanguageDialog';
import { isPlaceholderVideo } from './RoomContentPresentation';
import { DestinationDetails } from './DestinationDetails';
import { TransitionChoiceDialog, type TransitionChoice } from './TransitionChoiceDialog';
import { RouteScrubber, type ScrubberHandle } from './RouteScrubber';
import { RouteCaptions } from './RouteCaptions';
import { buildRouteSteps, planSteps, stepIndexAt, stretchParts, type RouteStep } from '../lib/route-steps';
import type { KioskSettings } from '../lib/kiosk-settings-store';
import { multiFloorNavigation, reviewedLiftPair, routeGraphForTransition } from '../lib/multi-floor-navigation';
import { QuickActions } from './a11y/QuickActions';
import { KeyboardNav, type KbRouteState } from './a11y/KeyboardNav';
import { a11yStore, useA11y } from './a11y/a11y-store';
import { AltText, DestinationAlt } from './a11y/AltText';
import { SPEECH_RATES } from './a11y/settings-model';
// Stable empties keep the memo chains below from recomputing on every render.
const DEFAULT_SETTINGS: KioskSettings = { captionsEnabled: true, voiceEnabled: true };
const EMPTY_POINTS: Point[] = [];
const EMPTY_PARTS: RoutePlaybackPart[] = [];
const EMPTY_STEPS: RouteStep[] = [];
const EMPTY_VISUAL: VisualRoute = { points: EMPTY_POINTS, sourceDistances: [], sourceLength: 0 };
const FloorMap = dynamic(() => import('./FloorMap'), { ssr: false });
function warmMapDrawing(asset: string) {
  void import('./FloorMap').then(({ preloadFloorTexture }) => preloadFloorTexture(asset)).catch(() => {
    // The active map retries a failed texture request.
  });
}
/** Dev and test only: records every speak/stop with a timestamp on window.__ttsLog. Production builds drop it. */
function withDevLog(service: TTSService): TTSService {
  if (process.env.NODE_ENV === 'production' || typeof window === 'undefined') return service;
  const log: { at: number; op: string; text?: string; language?: string; muted?: boolean }[] = [];
  (window as unknown as { __ttsLog?: unknown }).__ttsLog = log;
  let muted = false;
  return {
    isSupported: () => service.isSupported(),
    setMuted: value => { muted = value; log.push({ at: performance.now(), op: value ? 'mute' : 'unmute' }); service.setMuted(value); },
    setRate: rate => { log.push({ at: performance.now(), op: `rate:${rate}` }); service.setRate?.(rate); },
    stop: () => { log.push({ at: performance.now(), op: 'stop' }); service.stop(); },
    speak: (text, language) => { log.push({ at: performance.now(), op: 'speak', text, language, muted }); service.speak(text, language); },
  };
}
type DirectoryRoom = Pick<Room, 'id' | 'code' | 'buildingId' | 'floorId' | 'name' | 'category' | 'centroid' | 'doorNodeId' | 'aliases' | 'public' | 'navigationPartial' | 'navigationNote' | 'geometryStatus' | 'contentRef'>;
type FloorDirectory = { floor: Floor; rooms: DirectoryRoom[]; kiosks: FloorData['kiosks']; navigationDefaults: FloorData['navigationDefaults']; revision: string };
const categoryKeys: Record<RoomCategory, string> = { classroom: 'categoryClassroom', office: 'categoryOffice', laboratory: 'categoryLaboratory', service: 'categoryService', restroom: 'categoryRestroom', circulation: 'categoryCirculation', other: 'categoryOther' };
const copy = { en: { brand: 'NAID', wayfinding: 'CAMPUS WAYFINDING', welcome: 'Where would you like to go?', explore: 'Explore the ground floor', all: 'All spaces', spaces: 'spaces', browse: 'Browse', navigate: 'Navigate', floorNote: 'One floor. Every destination.', overview: 'Floor overview', directoryHelp: 'Find a room in the directory or select its marker on the map.', source: 'Source-based floor plan', marker: 'Room marker', selected: 'Selected', selectedDetails: 'DESTINATION DETAILS', mapReview: 'Outlines under review', resetKiosk: 'Reset to kiosk', plan: 'Plan your visit', roomCount: 'rooms on this floor', sourcePreview: 'Drawing detail', noKiosk: 'Kiosk position not configured', footer: 'B03 / GROUND FLOOR', category: 'Filter by category' }, ar: { brand: 'الأكاديمية', wayfinding: 'دليل التنقل في الحرم', welcome: 'إلى أين تريد الذهاب؟', explore: 'استكشف الطابق الأرضي', all: 'جميع المساحات', spaces: 'مساحات', browse: 'استكشاف', navigate: 'التنقل', floorNote: 'طابق واحد. جميع الوجهات.', overview: 'نظرة على الطابق', directoryHelp: 'ابحث في الدليل أو اختر علامة الغرفة على الخريطة.', source: 'خريطة مستندة إلى المصدر', marker: 'علامة الغرفة', selected: 'محدد', selectedDetails: 'تفاصيل الوجهة', mapReview: 'الحدود قيد المراجعة', resetKiosk: 'العودة إلى الكشك', plan: 'خطط لزيارتك', roomCount: 'غرفة في هذا الطابق', sourcePreview: 'تفصيل من الرسم', noKiosk: 'لم يتم تحديد موقع الكشك', footer: 'B03 / الطابق الأرضي', category: 'تصفية حسب الفئة' } };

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
  const bundleRequests = useRef(new Map<string, Promise<FloorBundle>>());
  const [bundleLoadError, setBundleLoadError] = useState<string | null>(null);
  const ensureFloorBundle = useCallback((requestedFloorId: string): Promise<FloorBundle> => {
    const loaded = bundles.find(bundle => bundle.floorData.floor.id === requestedFloorId);
    if (loaded && graphIsCurrent(requestedFloorId)) return Promise.resolve(loaded);
    const pending = bundleRequests.current.get(requestedFloorId);
    if (pending) return pending;
    const directory = directories.find(item => item.floor.id === requestedFloorId);
    if (!directory) return Promise.reject(new Error(`Unknown floor ${requestedFloorId}`));
    const revision = floorRevision(requestedFloorId);
    const url = revision
      ? `/api/navigation/${requestedFloorId}?revision=${encodeURIComponent(revision)}`
      : `/api/navigation/${requestedFloorId}`;
    const request = fetch(url).then(async response => {
      if (!response.ok && response.status !== 409) throw new Error(`Could not load floor ${requestedFloorId}`);
      const payload = await response.json() as { revision?: string; bundle?: FloorBundle };
      const nextBundle = payload.bundle;
      if (typeof payload.revision !== 'string' || !nextBundle
        || nextBundle.floorData.floor.id !== requestedFloorId
        || nextBundle.floorData.building.id !== buildingId
        || !Array.isArray(nextBundle.graph.nodes) || !Array.isArray(nextBundle.graph.edges)
        || !Array.isArray(nextBundle.contents)) throw new Error(`Invalid floor bundle ${requestedFloorId}`);
      if (response.status === 409) {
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
  const [selectedTransitionId, setSelectedTransitionId] = useState<string | null>(null);
  const [signLanguageRoomId, setSignLanguageRoomId] = useState<string | null>(null);
  const [query, setQuery] = useState(''); const [category, setCategory] = useState<RoomCategory | 'all'>('all'); const [mode, setMode] = useState<'browse' | 'navigate'>('navigate');
  const [journeyStarted, setJourneyStarted] = useState(false);
  const [playbackPhase, setPlaybackPhase] = useState<PlaybackPhase>('idle'); const [playbackProgress, setPlaybackProgress] = useState(0); const [followCamera, setFollowCamera] = useState(true); const [followView, setFollowView] = useState(false);
  const [playbackRouteKey, setPlaybackRouteKey] = useState('');
  const playbackTimer = useRef<number | null>(null); const playbackStartedAt = useRef(0);
  // Per-frame playback state lives in refs: the map reads it in its render loop, so React renders only at coarse points.
  const liveProgress = useRef(0); const liveReveal = useRef(0); const livePartIndex = useRef(-1);
  const playbackPartsRef = useRef<RoutePlaybackPart[]>(EMPTY_PARTS); const progressBar = useRef<HTMLProgressElement | null>(null);
  // Scrubber: dragging pauses playback, writes the same refs the frame loop writes, and resumes from where it was released.
  const [scrubbing, setScrubbing] = useState(false);
  const scrubbingRef = useRef(false); const scrubWasPlaying = useRef(false); const scrubberHandle = useRef<ScrubberHandle | null>(null);
  const phaseRef = useRef<PlaybackPhase>('idle'); const durationRef = useRef(0); const floorIdRef = useRef(''); const renderCount = useRef(0); renderCount.current += 1;
  const muted = useA11y(setting => setting.voiceMuted); const setMuted = useCallback((next: boolean | ((current: boolean) => boolean)) => a11yStore.set({ voiceMuted: typeof next === 'function' ? next(a11yStore.get().voiceMuted) : next }), []);
  const captionsOn = useA11y(setting => setting.captions); const motionReduced = useA11y(setting => setting.reducedMotion); const speechRate = useA11y(setting => SPEECH_RATES[setting.speechRate]);
  const [audioSupported, setAudioSupported] = useState(true); const [accessibleOnly, setAccessibleOnly] = useState(false); const [zoom, setZoom] = useState(1); const [reset, setReset] = useState(0); const [kioskResets, setKioskResets] = useState(0); const [kbDriven, setKbDriven] = useState(false);
  const [directoryCollapsed, setDirectoryCollapsed] = useState(false); const [detailsCollapsed, setDetailsCollapsed] = useState(false);
  const audio = useRef<TTSService | null>(null); const c = copy[language];
  const [captionIndex, setCaptionIndex] = useState(0); const captionIndexRef = useRef(0); const voicedIndexRef = useRef(-1);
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
  const rooms = useMemo(() => activeFloor.rooms.filter(room => room.public && room.buildingId === buildingId), [activeFloor.rooms, buildingId]);
  const selected = rooms.find(room => room.id === selectedId) ?? null;
  const rawSelectedContent = selected ? allContents.find(item => item.id === selected.contentRef) : null;
  const selectedContent = rawSelectedContent && isPlaceholderVideo(rawSelectedContent) ? { ...rawSelectedContent, signLanguageVideo: undefined } : rawSelectedContent;
  const signLanguageRoom = signLanguageRoomId ? rooms.find(room => room.id === signLanguageRoomId) ?? null : null;
  const rawSignLanguageContent = signLanguageRoom ? allContents.find(item => item.id === signLanguageRoom.contentRef) : null;
  const signLanguageContent = rawSignLanguageContent && !isPlaceholderVideo(rawSignLanguageContent) ? rawSignLanguageContent : null;
  const description = selectedContent?.description[language] || t(language, 'descriptionUnavailable');
  const speechText = selected ? `${selected.name[language]}. ${selected.code}. ${description}` : '';
  const results = useMemo(() => searchRooms(rooms, query, language).filter(room => category === 'all' || category === room.category), [rooms, query, language, category]);
  const categories = useMemo(() => [...new Set(rooms.map(room => room.category))], [rooms]);
  const kiosk = originDirectory.kiosks.find(item => item.buildingId === buildingId && item.floorId === originFloorId && (configuredKioskId ? item.id === configuredKioskId : originDirectory.kiosks.length === 1));
  const kioskNode = kiosk?.status === 'confirmed' ? kiosk.nodeId : null;
  const originRooms = originDirectory.rooms;
  const defaultStartRoom = originRooms.find(room => room.id === originDirectory.navigationDefaults?.startRoomId) ?? null;
  const startRoom = customStartId ? allRooms.find(room => room.id === customStartId) ?? null : kioskNode ? null : defaultStartRoom;
  const startNode = customStartId ? startRoom?.doorNodeId ?? null : kioskNode ?? defaultStartRoom?.doorNodeId ?? null;
  const defaultStartLabel = kioskNode ? t(language, 'kiosk') : defaultStartRoom ? `${defaultStartRoom.name[language]} (${t(language, 'defaultStart')})` : t(language, 'chooseStart');
  const destinationRoom = allRooms.find(room => room.id === destinationId) ?? null;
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
    const nodes = new Map(routeGraph.nodes.map(node => [node.id, node]));
    const options = new Map<string, TransitionChoice>();
    for (const edge of routeGraph.edges) {
      if (!edge.id.startsWith('vertical-') || (edge.pathType !== 'elevator' && edge.pathType !== 'escalator')) continue;
      const from = nodes.get(edge.from);
      const to = nodes.get(edge.to);
      if (!from || !to || from.floorId === to.floorId
        || ![from.floorId, to.floorId].includes(startFloorId)
        || ![from.floorId, to.floorId].includes(destinationRoom.floorId)) continue;
      const transitionId = edge.id.slice('vertical-'.length);
      if (liftPair && transitionId !== liftPair) continue;
      if (!transitionId || options.has(transitionId)) continue;
      const landing = to.floorId === '02' ? to : from;
      options.set(transitionId, { transitionId, type: edge.pathType, name: landing.transitionName ?? to.transitionName ?? '', available: false });
    }
    return [...options.values()]
      .map(option => ({ ...option, available: findRoute(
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
  }, [crossFloor, destinationRoom, directories]);
  const showTransitionChoice = crossFloor && transitionChoices.some(option => option.available) && !selectedTransitionId;
  const selectedRoutingGraph = useMemo(() => {
    if (!crossFloor) return routingGraph;
    if (liftPair) return transitionGraphs.get(liftPair) ?? routeGraphForTransition(routingGraph, liftPair);
    return (selectedTransitionId && transitionGraphs.get(selectedTransitionId)) || routingGraph;
  }, [routingGraph, transitionGraphs, crossFloor, selectedTransitionId, liftPair]);
  const route = useMemo(() => destinationId && graphIsCurrent(startFloorId)
    && (!crossFloor || (!!routeGraph && graphIsCurrent(destinationRoom!.floorId))) && !showTransitionChoice && !!selectedRoutingGraph
    ? findRoute(selectedRoutingGraph, startNode, destinationNode, {
      accessibleOnly, unsafeGeometry: startFloorId !== '02' && destinationRoom?.floorId !== '02',
    })
    : null,
  [selectedRoutingGraph, startNode, destinationNode, accessibleOnly, destinationId, crossFloor, routeGraph, showTransitionChoice, loadedGraphFloorIds, loadedGraphRevisions.current, startFloorId, destinationRoom?.floorId, directories]);
  const basePlaybackParts = useMemo(() => route?.status === 'ok' && selectedRoutingGraph ? routePlaybackPlan(selectedRoutingGraph, route) : EMPTY_PARTS, [selectedRoutingGraph, route]);
  const baseDurationMs = useMemo(() => playbackPlanDuration(basePlaybackParts), [basePlaybackParts]);
  // One simplified step list feeds the directions panel, the captions and the voice (D026).
  const routeSteps = useMemo(() => route?.status === 'ok' && selectedRoutingGraph
    ? buildRouteSteps({ graph: selectedRoutingGraph, route, parts: basePlaybackParts, partialRoute, destinationNote: !!destinationRoom?.navigationNote,
      floorName: id => directories.find(directory => directory.floor.id === id)?.floor.name })
    : EMPTY_STEPS, [route, selectedRoutingGraph, basePlaybackParts, partialRoute, destinationRoom?.navigationNote, directories]);
  // With voice on and unmuted the arrow slows by at most 25% where voice cues need room; otherwise the pace is exactly the base pace.
  const voiceActive = settings.voiceEnabled && !muted && audioSupported;
  const stepPlan = useMemo(() => planSteps(routeSteps, basePlaybackParts, language, voiceActive, undefined, speechRate), [routeSteps, basePlaybackParts, language, voiceActive, speechRate]);
  const playbackParts = useMemo(() => stretchParts(basePlaybackParts, stepPlan), [basePlaybackParts, stepPlan]);
  playbackPartsRef.current = playbackParts;
  const playbackDurationMs = useMemo(() => playbackPlanDuration(playbackParts), [playbackParts]);
  durationRef.current = playbackDurationMs; phaseRef.current = playbackPhase; floorIdRef.current = floorId;
  const playbackPosition = useMemo(() => playbackPlanPosition(playbackParts, playbackProgress), [playbackParts, playbackProgress]);
  const activePart = playbackPosition?.part;
  const floorRoute = activePart?.floorId === floorId ? activePart.points : EMPTY_POINTS;
  const frameRoute = activePart?.kind === 'transition' ? activePart.framePoints : floorRoute;
  // Smooth every loaded part when the route is set, so a floor change during playback does not stall on smoothing.
  const smoothCache = useRef(new WeakMap<Point[], { graph: NavigationGraph; route: RouteResult; visual: VisualRoute }>());
  const smootherCache = useRef(new WeakMap<NavigationGraph, ReturnType<typeof createRouteSmoother>>());
  const smoothFor = useCallback((graph: NavigationGraph, part: RoutePlaybackPart, okRoute: RouteResult | null): VisualRoute => {
    const hit = smoothCache.current.get(part.points);
    if (hit && hit.graph === graph && hit.route === okRoute) return hit.visual;
    let smoother = smootherCache.current.get(graph);
    if (!smoother) { smoother = createRouteSmoother(graph, { preservePolyline: part.floorId === '02' }); smootherCache.current.set(graph, smoother); }
    const visual = smoother(part.points, { protectedPoints: okRoute?.status === 'ok' ? routeProtectedPoints(graph, okRoute) : EMPTY_POINTS });
    if (okRoute) smoothCache.current.set(part.points, { graph, route: okRoute, visual });
    return visual;
  }, []);
  const smoothedParts = useMemo(() => playbackParts.map(part => {
    const bundle = bundles.find(item => item.floorData.floor.id === part.floorId);
    return bundle && route?.status === 'ok' ? smoothFor(bundle.graph, part, route) : null;
  }), [playbackParts, bundles, route, smoothFor]);
  const visualRoute = useMemo(() => {
    const index = activePart && activePart.floorId === floorId ? playbackParts.indexOf(activePart) : -1;
    if (index >= 0 && smoothedParts[index]) return smoothedParts[index];
    if (!floorRoute.length) return EMPTY_VISUAL;
    return createRouteSmoother(activeGraph, { preservePolyline: floorId === '02' })(floorRoute, { protectedPoints: route?.status === 'ok' ? routeProtectedPoints(activeGraph, route) : EMPTY_POINTS });
  }, [activePart, floorId, playbackParts, smoothedParts, activeGraph, floorRoute, route]);
  const routeInstructions = route?.status === 'ok' ? route.instructions : [];
  const routeKey = route?.status === 'ok' ? `${route.nodeIds.join(';')}|${route.edgeIds.join(';')}` : '';
  stepsRef.current = routeSteps; planRef.current = stepPlan; languageRef.current = language; voiceOnRef.current = settings.voiceEnabled;
  /** Caption index follows the playback refs; React hears only when the step changes. Voice only on a forward change during playback. */
  const syncCaption = useCallback((progress: number, speak: boolean) => {
    const schedule = planRef.current;
    const index = Math.max(0, stepIndexAt(schedule, progress));
    if (index !== captionIndexRef.current) { captionIndexRef.current = index; setCaptionIndex(index); }
    if (!speak) { voicedIndexRef.current = progress <= 0 ? -1 : index; return; }
    if (index > voicedIndexRef.current) {
      voicedIndexRef.current = index;
      const step = stepsRef.current[index];
      if (voiceOnRef.current && step && schedule.spoken[index]) audio.current?.speak(schedule.cue[index], languageRef.current);
    }
  }, []);
  const reducedMotion = motionReduced || (typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  // Follow view (chase camera) is opt-in; ?follow=1 turns it on for testing. Reduced motion never uses it.
  useEffect(() => { if (new URLSearchParams(window.location.search).get('follow') === '1') setFollowView(true); }, []);
  const followViewOn = followView && !reducedMotion;
  // Reveal of the active part while paused/complete/idle; during playback the map reads liveReveal instead.
  const staticReveal = (reducedMotion && playbackPhase !== 'paused') || (playbackPhase === 'complete' && playbackRouteKey === routeKey) ? 1
    : playbackRouteKey === routeKey ? playbackPosition?.partProgress ?? 0 : 0;
  const transitionInstruction = activePart?.kind === 'transition' ? routeInstructions.find(instruction =>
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
  useEffect(() => { audio.current?.setMuted(muted); }, [muted]);
  useEffect(() => { audio.current?.setRate?.(speechRate); }, [speechRate, audioSupported]);
  useEffect(() => { if (speechText && !journeyStarted) audio.current?.speak(speechText, language); else if (!journeyStarted) audio.current?.stop(); return () => audio.current?.stop(); }, [speechText, language, journeyStarted]);
  useEffect(() => {
    if (playbackPhase !== 'playing' || !playbackDurationMs || reducedMotion) return;
    // Resume from the current progress at the same pace (a pause or a scrub never restarts the route).
    playbackStartedAt.current = performance.now() - liveProgress.current * playbackDurationMs;
    const startPosition = playbackPlanPosition(playbackPartsRef.current, liveProgress.current);
    liveReveal.current = startPosition?.partProgress ?? 0;
    livePartIndex.current = startPosition ? playbackPartsRef.current.indexOf(startPosition.part) : -1;
    const tick = () => {
      if (scrubbingRef.current) { playbackTimer.current = window.requestAnimationFrame(tick); return; }
      const next = Math.min(1, Math.max(0, (performance.now() - playbackStartedAt.current) / playbackDurationMs));
      liveProgress.current = next;
      const position = playbackPlanPosition(playbackPartsRef.current, liveProgress.current);
      liveReveal.current = position?.partProgress ?? 0;
      if (progressBar.current) progressBar.current.value = liveProgress.current;
      syncCaption(next, true);
      if (next >= 1) { liveProgress.current = 1; liveReveal.current = 1; scrubberHandle.current?.set(1); setPlaybackProgress(1); setPlaybackPhase('complete'); return; }
      const partIndex = position ? playbackPartsRef.current.indexOf(position.part) : -1;
      // React learns the progress only when the active part changes (floor switch / transition), not per frame.
      if (partIndex !== livePartIndex.current) { livePartIndex.current = partIndex; setPlaybackProgress(liveProgress.current); }
      playbackTimer.current = window.requestAnimationFrame(tick);
    };
    scrubberHandle.current?.run(liveProgress.current, (1 - liveProgress.current) * playbackDurationMs);
    playbackTimer.current = window.requestAnimationFrame(tick);
    return () => { if (playbackTimer.current !== null) window.cancelAnimationFrame(playbackTimer.current); playbackTimer.current = null; scrubberHandle.current?.set(liveProgress.current); };
  }, [playbackPhase, playbackDurationMs, routeKey, reducedMotion, syncCaption]);
  useEffect(() => {
    if (route?.status !== 'ok' || !playbackParts.length) {
      if (playbackTimer.current !== null) window.cancelAnimationFrame(playbackTimer.current);
      playbackTimer.current = null;
      setPlaybackRouteKey(''); setPlaybackPhase('idle'); liveProgress.current = 0; setPlaybackProgress(0); setJourneyStarted(false); return;
    }
    // A new valid route always cancels the prior animation and starts from zero.
    const completeImmediately = reducedMotion || baseDurationMs === 0;
    setPlaybackRouteKey(routeKey); playbackStartedAt.current = performance.now(); liveProgress.current = completeImmediately ? 1 : 0; setPlaybackProgress(completeImmediately ? 1 : 0); if (progressBar.current) progressBar.current.value = liveProgress.current; scrubberHandle.current?.set(liveProgress.current); setJourneyStarted(true); setFollowCamera(!completeImmediately);
    syncCaption(liveProgress.current, false); voicedIndexRef.current = completeImmediately ? captionIndexRef.current : -1;
    setPlaybackPhase(completeImmediately ? 'complete' : 'playing');
  }, [routeKey, route?.status, basePlaybackParts.length, baseDurationMs, reducedMotion, syncCaption]);
  // Not playing (paused, stopped, complete, a new language or plan): the caption follows the parked progress and nothing is spoken.
  useEffect(() => {
    if (playbackPhase === 'playing') return;
    syncCaption(liveProgress.current, false);
  }, [routeSteps, stepPlan, playbackPhase, playbackProgress, syncCaption]);
  useLayoutEffect(() => {
    const nextFloor = playbackPosition?.part.floorId;
    if (!nextFloor || nextFloor === floorId || !['playing', 'paused', 'complete'].includes(playbackPhase)) return;
    setFloorId(nextFloor);
    const params = new URLSearchParams(window.location.search);
    params.set('floor', nextFloor);
    window.history.replaceState(null, '', `${window.location.pathname}?${params.toString()}`);
  }, [playbackPosition?.part.floorId, floorId, playbackPhase]);
  useEffect(() => { document.documentElement.lang = language; document.documentElement.dir = getDirection(language); }, [language]);
  function selectRoom(id: string) { setSelectedId(id); setSignLanguageRoomId(null); }
  function stopPlayback() { if (playbackTimer.current !== null) window.cancelAnimationFrame(playbackTimer.current); playbackTimer.current = null; setPlaybackPhase('stopped'); liveProgress.current = 0; setPlaybackProgress(0); setFollowCamera(false); if (progressBar.current) progressBar.current.value = 0; scrubberHandle.current?.set(0); }
  async function changeFloor(nextFloorId: string) {
    const drawing = directories.find(directory => directory.floor.id === nextFloorId)?.floor.mapAsset;
    if (drawing) warmMapDrawing(drawing);
    if (!graphIsCurrent(nextFloorId)) {
      try {
        await ensureFloorBundle(nextFloorId);
      } catch (error) {
        setBundleLoadError(error instanceof Error ? error.message : String(error));
        return;
      }
    }
    setBundleLoadError(null);
    stopPlayback(); setFloorId(nextFloorId);
    setCustomStartId(null); setDestinationId(null); setSelectedTransitionId(null); setSelectedId(null); setJourneyStarted(false); setPlaybackPhase('idle');
    const params = new URLSearchParams(window.location.search); params.set('floor', nextFloorId);
    window.history.pushState(null, '', `${window.location.pathname}?${params.toString()}`);
  }
  function resetKiosk() { stopPlayback(); setOriginFloorId(defaultOriginDirectory.floor.id); void ensureFloorBundle(defaultOriginDirectory.floor.id).then(() => setFloorId(defaultOriginDirectory.floor.id)).catch(error => setBundleLoadError(String(error))); setCustomStartId(null); setDestinationId(null); setSelectedTransitionId(null); setSelectedId(null); setSignLanguageRoomId(null); setQuery(''); setCategory('all'); setJourneyStarted(false); setZoom(1); setReset(value => value + 1); setKioskResets(value => value + 1); setKbDriven(false); audio.current?.stop(); }
  function goToRoom(id: string) { setKbDriven(false); stopPlayback(); setSelectedTransitionId(null); setDestinationId(id); setSelectedId(id); setMode('navigate'); setJourneyStarted(false); setPlaybackPhase('idle'); }
  function togglePlayback() {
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
    if (progressBar.current) progressBar.current.value = progress;
    const position = playbackPlanPosition(playbackPartsRef.current, progress);
    liveReveal.current = position?.partProgress ?? 0;
    const partIndex = position ? playbackPartsRef.current.indexOf(position.part) : -1;
    if (partIndex !== livePartIndex.current) { livePartIndex.current = partIndex; setPlaybackProgress(progress); }
    syncCaption(progress, false);
  }, [syncCaption]);
  const beginScrub = useCallback(() => {
    if (!scrubbingRef.current) {
      scrubWasPlaying.current = phaseRef.current === 'playing';
      scrubbingRef.current = true;
      const position = playbackPlanPosition(playbackPartsRef.current, liveProgress.current);
      livePartIndex.current = position ? playbackPartsRef.current.indexOf(position.part) : -1;
    }
    setScrubbing(true); setFollowCamera(true); setJourneyStarted(true); setPlaybackPhase('paused');
  }, []);
  const endScrub = useCallback(() => {
    const progress = liveProgress.current;
    scrubbingRef.current = false; setScrubbing(false); setPlaybackProgress(progress);
    if (progress >= 1) { liveReveal.current = 1; setPlaybackPhase('complete'); return; }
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
  const kbRoute: KbRouteState = !destinationRoom ? 'none' : showTransitionChoice ? 'choose' : route?.status === 'ok' && routeSteps.length ? 'ready' : route || bundleLoadError ? 'failed' : 'finding';
  const closeSignLanguage = useCallback(() => setSignLanguageRoomId(null), []);
  const closeTransitionChoice = useCallback(() => {
    setSelectedTransitionId(null);
    setDestinationId(null);
  }, []);
  const chooseTransition = useCallback((transitionId: string) => setSelectedTransitionId(transitionId), []);

  return <div className="wayfinding-app" dir={getDirection(language)} data-language={language}>
    <KeyboardNav language={language} rooms={allRooms} destination={destinationRoom ? { name: destinationRoom.name[language], code: destinationRoom.code } : null} route={kbRoute} steps={kbSteps} stepIndex={captionIndex} playing={playbackPhase === 'playing'} resetToken={kioskResets} onChoose={goToRoom} onStep={goToStep} />
    <a className="skip-link" href="#directory">{t(language, 'skipToDirectory')}</a>
    <header className="app-header"><a className="brand" href="#directory" aria-label={t(language, 'appTitle')}><span className="brand-icon"><img src="/academy-logo.webp" alt="" /></span><span><strong>{c.brand}</strong><small>{c.wayfinding}</small></span></a><div className="header-divider" /><div className="building-heading"><span>{t(language, 'building')} <b dir="ltr">{buildingId}</b></span><small>{activeFloor.floor.name[language]}</small></div><div className="header-actions"><span className="campus-tag"><span />{c.source}</span><button className="language-button" onClick={() => setLanguage(language === 'en' ? 'ar' : 'en')} aria-label={t(language, language === 'en' ? 'switchToArabic' : 'switchToEnglish')} data-testid="language-toggle"><span className={language === 'en' ? 'active' : ''}>EN</span><span className="language-divider" /><span lang="ar" className={language === 'ar' ? 'active' : ''}>العربية</span></button><button className="icon-button header-audio" onClick={() => setMuted(!muted)} title={t(language, muted ? 'unmuteAudio' : 'muteAudio')} aria-label={t(language, muted ? 'unmuteAudio' : 'muteAudio')} aria-pressed={muted}>{muted ? <VolumeX size={20} /> : <Volume2 size={20} />}</button></div></header>
    <main id="main-content" className={`main-layout ${directoryCollapsed ? 'directory-collapsed' : ''}`}>
      {bundleLoadError && <p role="alert" data-testid="bundle-load-error">{bundleLoadError}</p>}
      {destinationId && !route && (!graphIsCurrent(startFloorId) || (crossFloor && (!routeGraph || !graphIsCurrent(destinationRoom?.floorId ?? '')))) && !bundleLoadError && <p role="status" data-testid="route-data-loading">{t(language, 'loading')}</p>}
      <div className={`directory-shell ${directoryCollapsed ? 'is-collapsed' : ''}`}>
      <button type="button" className="panel-collapse-control directory-toggle" aria-expanded={!directoryCollapsed} aria-controls="directory" aria-label={directoryCollapsed ? (language === 'ar' ? 'إظهار الدليل' : 'Expand directory') : (language === 'ar' ? 'إخفاء الدليل' : 'Collapse directory')} title={directoryCollapsed ? 'Expand directory / إظهار الدليل' : 'Collapse directory / إخفاء الدليل'} onClick={() => setDirectoryCollapsed(value => !value)}><ChevronDown size={18} /></button>
      <aside id="directory" className="directory-panel" aria-label={t(language, 'directory')}>
        <div className="directory-intro"><p className="eyebrow">{t(language, 'building')} <span dir="ltr">{buildingId}</span> <span className="eyebrow-dot">·</span> {activeFloor.floor.name[language]}</p><h1>{c.welcome}</h1><p>{c.floorNote}</p></div>
        <div className="mode-tabs" role="group" aria-label={c.plan}><button className={mode === 'browse' ? 'active' : ''} aria-pressed={mode === 'browse'} onClick={() => setMode('browse')}><Layers size={16} />{c.browse}</button><button className={mode === 'navigate' ? 'active' : ''} aria-pressed={mode === 'navigate'} onClick={() => setMode('navigate')}><Navigation size={16} />{c.navigate}</button></div>
        {mode === 'browse' ? <><div className="search-box"><Search size={19} /><label className="sr-only" htmlFor="room-search">{t(language, 'search')}</label><input id="room-search" type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder={t(language, 'searchPlaceholder')} autoComplete="off" />{query && <button aria-label={t(language, 'clearSearch')} onClick={() => setQuery('')}><X size={16} /></button>}</div><div className="category-row"><label className="sr-only" htmlFor="category-filter">{c.category}</label><select id="category-filter" value={category} onChange={event => setCategory(event.target.value as RoomCategory | 'all')}><option value="all">{c.all}</option>{categories.map(item => <option key={item} value={item}>{t(language, categoryKeys[item])}</option>)}</select><span>{results.length} {c.spaces}</span></div><div className="room-directory" aria-label={t(language, 'searchResults')} data-testid="room-directory">{results.map(room => <button key={room.id} data-room-id={room.id} className={`directory-room ${selectedId === room.id ? 'active' : ''}`} aria-pressed={selectedId === room.id} onClick={() => selectRoom(room.id)}><span className={`room-symbol ${room.category}`}><MapPin size={18} strokeWidth={1.7} /></span><span className="room-text"><strong>{room.name[language]}</strong><small><bdi>{room.code}</bdi><span> · </span>{t(language, categoryKeys[room.category])}</small></span>{selectedId === room.id ? <Check size={17} /> : <ArrowUpRight size={17} className="room-arrow" />}</button>)}{!results.length && <p className="empty-search">{t(language, rooms.length ? 'noResults' : 'noRooms')}</p>}</div></> : <div className="navigation-panel"><div className="journey-fields"><label htmlFor="start-room"><span className="start-dot" />{t(language, 'start')}</label><select id="start-room" value={customStartId ?? ''} onChange={event => { setSelectedTransitionId(null); setCustomStartId(event.target.value || null); }} data-testid="start-select"><option value="">{defaultStartLabel}</option>{allRooms.map(room => <option key={room.id} value={room.id}>{room.name[language]} — {room.code} · {floorName(room.floorId)}</option>)}</select><label htmlFor="destination-room"><MapPin size={14} />{t(language, 'destination')}</label><select id="destination-room" value={destinationId ?? ''} onChange={event => { const roomId = event.target.value || null; setSelectedTransitionId(null); setDestinationId(roomId); setSelectedId(roomId); }} data-testid="destination-select"><option value="">{t(language, 'chooseDestination')}</option>{allRooms.map(room => <option key={room.id} value={room.id}>{room.name[language]} — {room.code} · {floorName(room.floorId)}</option>)}</select></div>{!customStartId && !kioskNode && <p className="inline-note" data-testid="kiosk-status"><Info size={15} />{t(language, defaultStartRoom ? 'planningOriginNote' : 'kioskUnconfigured')}</p>}<label className="checkbox-label"><input type="checkbox" checked={accessibleOnly} onChange={event => setAccessibleOnly(event.target.checked)} />{t(language, 'accessibleOnly')}</label><button className="text-button reset-start" onClick={() => { setSelectedTransitionId(null); setCustomStartId(null); }}>{t(language, kioskNode ? 'clearStart' : 'restoreDefaultStart')}</button>{route && <div className={`route-result ${route.status}`} role="status" data-testid="route-status">{route.status === 'ok' ? <><h3>{t(language, partialRoute ? 'partialRoute' : 'directions')}</h3>{destinationRoom && <DestinationAlt name={destinationRoom.name[language]} language={language} />}{partialRoute && <p className="route-partial-notice" data-testid="partial-route-note">{t(language, 'partialRouteNote')}</p>}<strong>{route.distanceUnit === 'meter' ? `${Math.round(route.distance)} ${t(language, 'meters')}` : t(language, 'routeOnPlan')}</strong>{routingGraph.routingPolicy === 'drawing-based' && <p>{t(language, 'drawingRouteNote')}</p>}{startRoom?.navigationNote && <p className="route-endpoint-note">{t(language, 'start')}: {startRoom.navigationNote[language]}</p>}{destinationRoom?.navigationNote && <p className="route-endpoint-note" data-testid="arrival-note">{destinationRoom.navigationNote[language]}</p>}{route.instructions.some(instruction => ['stairs', 'elevator', 'escalator'].includes(instruction.type)) && <p className="route-endpoint-note" data-testid="floor-transition-status">{transitionInstruction?.text[language] ?? floorName(destinationRoom?.floorId ?? "")}</p>}<ol data-testid="route-steps" aria-hidden="true">{routeSteps.map((step, index) => <li key={`${step.nodeId}-${step.kind}-${index}`} aria-current={playbackPhase !== 'idle' && index === captionIndex ? 'step' : undefined}><AltText text={step.text[language]} language={language} /></li>)}</ol><div className="playback-controls" role="group"><button className="secondary-button" onClick={togglePlayback} disabled={playbackPhase === 'complete'} data-testid="playback-toggle">{playbackPhase === 'playing' ? t(language, 'playbackPause') : t(language, 'playbackStart')}</button><button className="secondary-button" onClick={stopPlayback} disabled={playbackPhase === 'idle' || playbackPhase === 'stopped'} data-testid="playback-stop">{t(language, 'playbackStop')}</button><button className="text-button" onClick={() => { stopPlayback(); setPlaybackPhase('ready'); setJourneyStarted(false); }} data-testid="playback-reset">{t(language, 'playbackReset')}</button><button className="secondary-button" onClick={() => setFollowView(value => !value)} aria-pressed={followViewOn} disabled={reducedMotion} aria-describedby={reducedMotion ? 'follow-view-note' : undefined} data-testid="follow-view-toggle">{language === 'ar' ? 'عرض المتابعة' : 'Follow view'}</button>{reducedMotion && <small id="follow-view-note">{language === 'ar' ? 'غير متاح مع تقليل الحركة' : 'Unavailable with reduced motion'}</small>}{settings.voiceEnabled && <button className="secondary-button" onClick={() => setMuted(value => !value)} aria-pressed={muted} data-testid="voice-mute-toggle">{muted ? <VolumeX size={18} /> : <Volume2 size={18} />}{t(language, 'muteAudio')}</button>}<progress ref={progressBar} className="playback-progress" value={playbackProgress} max="1" /></div></> : <><span className="route-status-icon"><Navigation size={19} /></span><h3>{t(language, 'routeNotFound')}</h3><p>{route.reason?.[language] || t(language, 'noConnectingRoute')}</p></>}</div>}<button className="secondary-button clear-route" onClick={() => { setSelectedTransitionId(null); setDestinationId(null); }} title={t(language, 'resetRoute')} aria-label={t(language, 'resetRoute')}><RotateCcw size={15} /></button></div>}
        <div className="directory-footer"><span className="footer-icon"><Info size={16} /></span><p>{t(language, 'publicDirectoryNotice')}</p></div>
      </aside></div>
      <section className={`map-workspace ${selected && !detailsCollapsed ? 'has-selection' : ''} ${selected ? 'has-room-details' : ''} ${detailsCollapsed ? 'details-collapsed' : ''}`} aria-label={t(language, 'map')}>
        <button type="button" className="panel-collapse-control details-toggle" aria-expanded={!detailsCollapsed} aria-controls="room-details" aria-label={detailsCollapsed ? (language === 'ar' ? 'إظهار التفاصيل' : 'Expand details') : (language === 'ar' ? 'إخفاء التفاصيل' : 'Collapse details')} title={detailsCollapsed ? 'Expand details / إظهار التفاصيل' : 'Collapse details / إخفاء التفاصيل'} onClick={() => setDetailsCollapsed(value => !value)}><ChevronDown size={18} /></button>
        <div className="map-topline"><div><p className="eyebrow">{c.overview}</p><h2>{activeFloor.floor.name[language]}</h2><p>{rooms.length} {c.roomCount} <span>·</span> <bdi>{buildingId}</bdi></p></div><label className="floor-select"><Layers size={18} /><span className="sr-only">{t(language, 'floor')}</span><select aria-label={t(language, 'floor')} value={floorId} onChange={event => changeFloor(event.target.value)} data-testid="floor-select">{availableFloors.map(option => <option key={option.id} value={option.id}>{option.name[language]} · {option.id}</option>)}</select><ChevronDown size={15} /></label></div>
        <div className="map-canvas" data-testid="floor-map" data-drawing-ready={readyDrawing === activeFloor.floor.mapAsset}>
          <FloorMap floor={activeFloor.floor} rooms={rooms} contents={activeContents} mapFeatures={activeFloor.mapFeatures} language={language} selectedId={selectedId} onSelect={selectRoom} onDrawingReady={setReadyDrawing} route={floorRoute} frameRoute={frameRoute} visualRoute={visualRoute} reveal={staticReveal} liveReveal={liveReveal} playbackPhase={playbackPhase} followCamera={followCamera} followView={followViewOn} scrubbing={scrubbing} zoom={zoom} reset={reset} />
        </div>
        {playbackParts.length > 0 && playbackPhase !== 'idle'  && <RouteScrubber parts={playbackParts} language={language} rtl={getDirection(language) === 'rtl'} value={playbackProgress} handle={scrubberHandle} floorLabel={floorLabelFor} onScrubStart={beginScrub} onScrub={seekTo} onScrubEnd={endScrub} />}
        {settings.captionsEnabled && captionsOn && routeSteps.length > 0 && playbackParts.length > 0 && playbackPhase !== 'idle' && <RouteCaptions steps={routeSteps} index={captionIndex} language={language} rtl={getDirection(language) === 'rtl'} quiet={kbDriven} />}
        <div className="map-evidence"><Info size={14} /><span>{c.mapReview}</span></div>
        <div className="map-control-stack" role="group" aria-label={t(language, 'mapControls')}><button onClick={() => setZoom(value => Math.min(3, value * 1.2))} aria-label={t(language, 'zoomIn')}><Plus size={20} /></button><button onClick={() => setZoom(value => Math.max(.6, value / 1.2))} aria-label={t(language, 'zoomOut')}><Minus size={20} /></button><span /><button onClick={() => { setZoom(1); setReset(value => value + 1); }} aria-label={t(language, 'resetView')}><LocateFixed size={19} /></button></div>
        {!selected && <div className="map-welcome"><span><Compass size={24} strokeWidth={1.5} /></span><div><strong>{t(language, 'selectRoom')}</strong><p>{c.directoryHelp}</p></div></div>}
        {selected && <DestinationDetails room={selected} content={selectedContent} floor={activeFloor.floor} language={language} collapsed={detailsCollapsed} audioSupported={audioSupported} onClose={() => { setSelectedId(null); setSignLanguageRoomId(null); }} onDestination={() => goToRoom(selected.id)} onStart={() => { stopPlayback(); setSelectedTransitionId(null); setCustomStartId(selected.id); setMode('navigate'); setJourneyStarted(false); setPlaybackPhase('idle'); }} onSpeak={() => { if (phaseRef.current !== 'playing') audio.current?.speak(speechText, language); }} onStop={() => audio.current?.stop()} onSignLanguage={() => setSignLanguageRoomId(selected.id)} />}
        <QuickActions language={language} zoom={zoom} onMapZoom={setZoom} captionsAllowed={settings.captionsEnabled} voiceAllowed={settings.voiceEnabled} audioSupported={audioSupported} dirty={!!destinationId || !!selectedId || !!customStartId} onIdleReset={resetKiosk} />
        <div className="map-bottom"><div className="map-legend"><span><i className="legend-marker" />{c.marker}</span><span><i className="legend-selected" />{c.selected}</span><span className="legend-pan">{t(language, 'panMap')}</span></div><button className="reset-kiosk" onClick={resetKiosk} data-testid="reset-kiosk"><RotateCcw size={15} />{kioskNode ? c.resetKiosk : t(language, 'resetPlanningRoute')}</button></div>
      </section>
    </main>
    <footer className="app-footer"><span><span className="status-dot" /><bdi>{buildingId} / {activeFloor.floor.name[language]}</bdi></span><span>{kioskNode ? kiosk?.name[language] : c.noKiosk}</span><span><Compass size={13} />{t(language, 'accessibilityUnknown')}</span></footer>
    <div className="sr-only" aria-live="polite" aria-atomic="true" data-testid="live-status">{selected ? `${t(language, 'selectedRoom')}: ${selected.name[language]}, ${selected.code}.` : ''} {route && route.status !== 'ok' ? route.reason?.[language] : ''} {muted ? t(language, 'audioMuted') : ''}</div>
    {signLanguageRoom && signLanguageContent?.signLanguageVideo?.url && <SignLanguageDialog room={signLanguageRoom} video={signLanguageContent.signLanguageVideo} language={language} onClose={closeSignLanguage} />}
    {showTransitionChoice && <TransitionChoiceDialog language={language} options={transitionChoices} startLabel={startRoom?.name[language] ?? defaultStartLabel} destinationFloor={floorName(destinationRoom?.floorId ?? "") ?? destinationRoom?.floorId ?? ''} onChoose={chooseTransition} onClose={closeTransitionChoice} />}
  </div>;
}







