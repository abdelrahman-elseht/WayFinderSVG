'use client';
import { Component, lazy, memo, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type MutableRefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { FlatMap } from './FlatMap';
import { KioskCanvas } from './map-render/KioskCanvas';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsType } from 'three-stdlib';
import type { Floor, Language, MapFeature, Point, Room, RoomContent } from '@wayfinding/map-engine';
import { t } from '@wayfinding/i18n';
import type { PlaybackPhase } from './routePlayback';
import type { MapBlock } from './mapBlocks';
import { buildingFit, floorCenter, roomBlocksFor } from './map-render/sceneModel';
import { defaultRefPx, viewBoxExtent } from './map-render/roofPlan';
import { FloorLayer } from './map-render/FloorLayer';
import { MAX_FLOOR_LAYERS, floorLayersSnapshot, subscribeFloorLayers, type FloorLayerInput } from './map-render/floorLayers';
import { setSceneEnv, warmFloor, warmRoutePrograms } from './map-render/floorWarmup';
import { centreOn, useFreeArea, type Area } from './map-render/freeArea';
import type { VisualRoute } from '../../../packages/routing/src/visual-route';
import { BorderLine } from './map-render/BorderLine';
import { blocksAreTransparent } from './map-render/followFade';
import { blockGeometryFor, retainBlockGeometry } from './map-render/blockGeometryCache';
import { PointMarkers } from './map-render/PointMarkers';
import { ClosureMarks, type ClosureMark } from './map-render/ClosureMarks';
import type { PointPlace } from '../lib/places';
import { RouteLine, type RouteTip } from './map-render/RouteLine';
import { RoomPopupDriver } from './map-render/RoomPopupDriver';
import type { PopupBridge } from './room-popup/popupBridge';
import { PadCamera } from './map-render/PadCamera';
import type { PadBridge } from './map-render/padBridge';
import { MapTurn, azimuthOf, type TurnFraming } from './map-render/MapTurn';
import { DEFAULT_AZIMUTH, POLAR_ANGLE, atDefault, homeView, inHomeView, onlyTurned, type HomeView } from './map-render/mapTurn';
import { MAP_MAX_ZOOM, MAP_MIN_ZOOM } from './map-render/padModel';
// Loaded only when Follow view first plays; off, nothing of it ships or runs.
const FollowCamera = lazy(() => import('./map-render/FollowCamera').then(module => ({ default: module.FollowCamera })));
import { RouteEndpointPin } from './RouteEndpointPin';
import { useA11y, useMapTheme } from './a11y/a11y-store';

import { categoryColors, highContrastMapPalette, mapPalette } from './palette';
export { categoryColors } from './palette';
type Props = { /** D050: the route destination while a route plays or has arrived; its block pulses on its floor. */ pulseId?: string | null; reducedMotion?: boolean; /** A phone (feature 3): no decorative models, and a route shows whole with the walked part greyed. */ light?: boolean; /** The scanned "you are here" point on this floor, pinned while no route shows. */ here?: Point | null; floor: Floor; rooms: Room[]; /** Points without a block on this floor that get a marker (feature 2). */ points?: readonly PointPlace[]; /** Closed areas, lifts and escalators on this floor (feature 7). */ closureMarks?: readonly ClosureMark[]; contents?: RoomContent[]; mapFeatures?: MapFeature[]; language: Language; selectedId: string | null; onSelect: (id: string) => void; onDrawingReady?: (asset: string) => void; route: Point[]; frameRoute?: Point[]; /** Full smoothed route of the active floor part; the map reveals it itself. */ visualRoute?: VisualRoute; /** Reveal 0..1 while not playing. */ reveal?: number; /** Live reveal 0..1 read every frame while playing, so React does not render per frame. */ liveReveal?: MutableRefObject<number>; playbackPhase?: PlaybackPhase; followCamera?: boolean; /** Follow view: chase camera behind the route tip while playing (prototype). */ followView?: boolean; /** The scrubber is being dragged: the map renders every frame and follows the dragged position. */ scrubbing?: boolean; /** Covered by ads: draw nothing (T107). */ asleep?: boolean; /** Below 1 the default view keeps that much more room around the building. */ margin?: number; zoom: number; /** Bumped by each press of the map's + and - buttons, with the step's factor (above 1 zooms in). Follow view uses it to move its own camera, also at the zoom limits. */ zoomNudge?: { n: number; factor: number }; reset: number; /** Room pop-up bridge (D034): the Scene projects the selected block and writes the pop-up's style from the render loop. */ popupBridge?: PopupBridge; /** Low reach (D036): the pad moves the existing camera through this bridge. Absent: no pad code runs. */ padBridge?: PadBridge; /** Low reach room stepping: this room is drawn with the hover colour without being selected. */ highlightId?: string | null; /** Count of presses of the "Turn the map" button (D173). */ turn?: number; /** The flat drawing is shown instead of the 3D map; it cannot turn. */ onFlat?: () => void; /** D176: a picked place does not pull the map off the whole-building view (it is framed above the place sheet). */ keepWhole?: boolean };
const SCALE = 100;
const NO_POINTS: readonly PointPlace[] = [];
/** Builds a floor's block geometry, roof names and ground in idle time and mounts it hidden (see map-render/floorWarmup.ts). `front` = the visitor is heading there. */
export function warmFloorScene(floor: Floor, rooms: Room[], contents: RoomContent[] | undefined, mapFeatures: MapFeature[] | undefined, language: Language, front = false) {
  warmFloor({ floor, rooms, contents, mapFeatures, language }, front);
}

export function useForcedColors() {
  const [forcedColors, setForcedColors] = useState(false);
  // The visitor's high-contrast mode uses the same palette path as the operating system's forced colours.
  const highContrast = useA11y(settings => settings.contrast === 'high');
  useEffect(() => { const media = window.matchMedia('(forced-colors: active)'); const update = () => setForcedColors(media.matches); update(); media.addEventListener('change', update); return () => media.removeEventListener('change', update); }, []);
  return forcedColors || highContrast;
}
export const CAMERA_OFFSET = new THREE.Vector3(5, 30, 22);
/** The map cannot be zoomed out past this share of the whole-building view (D041, D053). The - button reaches the same limit, so touch and buttons stop at one place. */
export const MIN_ZOOM_OF_FIT = .6;
/** Follow view zoom: the chase camera's distance is multiplied by this factor, kept in these limits (D053). Above 1 is farther. */
export const FOLLOW_ZOOM_LIMITS = [.5, 5] as const;
const clampFollowZoom = (value: number) => Math.min(FOLLOW_ZOOM_LIMITS[1], Math.max(FOLLOW_ZOOM_LIMITS[0], value));
/** Stable: a new camera object per render makes fiber re-apply zoom and position (a hidden reset) on every configure. */
/** CAMERA_OFFSET turned about the vertical axis: the same tilt and distance from another side (D173). */
const offsetAt = (azimuth: number) => new THREE.Vector3(Math.sin(azimuth), 0, Math.cos(azimuth)).multiplyScalar(Math.hypot(CAMERA_OFFSET.x, CAMERA_OFFSET.z)).setY(CAMERA_OFFSET.y);
const CAMERA_PROPS = { position: [5, 30, 22] as [number, number, number], zoom: 25, near: .1, far: 150 };
/** Two touches closer than this (CSS px) are one finger plus a ghost contact, not a pinch. */
const PINCH_MIN_GAP = 64;
export const BlockShape = memo(function BlockShape({ block, center, selected = false, onSelect, onSelectBlock, onHover, forcedColors }: { block: MapBlock; center: Point; selected?: boolean; onSelect?: () => void; /** Stable alternative to onSelect: receives the block id, so parents need no per-block closure. */ onSelectBlock?: (id: string) => void; /** Reports roof hover so roof names can switch ink; stable across renders. */ onHover?: (id: string | null) => void; forcedColors: boolean }) {
  const [hovered, setHovered] = useState(false);
  const theme = useMapTheme();
  const material = useRef<THREE.MeshStandardMaterial>(null);
  const targetColor = useMemo(() => new THREE.Color(forcedColors ? selected ? highContrastMapPalette.selection : hovered ? highContrastMapPalette.hover : highContrastMapPalette.room : selected ? theme.palette.selection : hovered ? theme.palette.hover : theme.color(block.color ?? categoryColors[block.category])), [forcedColors, selected, hovered, block.category, block.color, theme]);
  useEffect(() => { material.current?.color.copy(targetColor); }, [targetColor]);
  // Geometry is cached by content, so a floor switch or remount does not rebuild it.
  const built = useMemo(() => blockGeometryFor(block, center), [block, center]);
  useEffect(() => retainBlockGeometry(built), [built]);
  const select = onSelect ?? (onSelectBlock ? () => onSelectBlock(block.id) : undefined);
  return <group>
    <mesh name={block.id} userData={{ mapBlock: true, height: block.height }} geometry={built.extrude} rotation={[-Math.PI / 2, 0, 0]} position={[0, .02, 0]} onClick={select ? event => { event.stopPropagation(); select(); } : undefined} onPointerOver={select ? event => { event.stopPropagation(); setHovered(true); onHover?.(block.id); } : undefined} onPointerOut={() => { setHovered(false); onHover?.(null); }}>
      <meshStandardMaterial attach="material-0" ref={material} color={targetColor} roughness={.95} transparent={blocksAreTransparent()} />
      <meshStandardMaterial attach="material-1" color={forcedColors ? highContrastMapPalette.roomSide : selected ? theme.palette.selectionSide : theme.color(block.color ?? categoryColors[block.category])} roughness={1} transparent={blocksAreTransparent()} />
    </mesh>
    {/* Roofs are one plain colour. Outlines exist only in forced-colors mode, where colour alone cannot separate blocks. */}
    {forcedColors && <BorderLine geometry={built.outline} color={selected ? highContrastMapPalette.selectionOutline : highContrastMapPalette.outline} lineWidth={selected ? 2.4 : 1.5} />}
    {forcedColors && block.geometryStatus !== 'confirmed' && <BorderLine geometry={built.outline} color={highContrastMapPalette.candidate} lineWidth={.8} dashed />}
  </group>;
});
// Builds cumulative distances so a plain polyline can drive RouteLine (static routes, tests).
function staticVisualRoute(points: Point[]): VisualRoute {
  const sourceDistances = [0];
  for (let index = 1; index < points.length; index += 1) sourceDistances.push(sourceDistances[index - 1] + Math.hypot(points[index][0] - points[index - 1][0], points[index][1] - points[index - 1][1]));
  return { points, sourceDistances, sourceLength: sourceDistances[sourceDistances.length - 1] ?? 0 };
}
export function RouteOverlay({ route, fullRoute = route, center, forcedColors, color, visual, reveal = 1, liveReveal, playing = false, tip, whole = false }: { /** Phones: the whole line shows, and `reveal` greys what lies behind. */ whole?: boolean; route: Point[]; fullRoute?: Point[]; center: Point; forcedColors: boolean; color?: string; visual?: VisualRoute; reveal?: number; liveReveal?: MutableRefObject<number>; playing?: boolean; tip?: RouteTip }) {
  const theme = useMapTheme();
  const routeColor = color ?? theme.palette.route;
  const endpointPoints = useMemo(() => fullRoute.map(([x, y]) => [(x - center[0]) / SCALE, .095, (y - center[1]) / SCALE] as [number, number, number]), [fullRoute, center]);
  const staticVisual = useMemo(() => visual ? null : staticVisualRoute(route), [visual, route]);
  const line = visual ?? staticVisual!;
  if (!endpointPoints.length) return null;
  if (endpointPoints.length === 1) return <RouteEndpointPin role="origin" position={endpointPoints[0]} forcedColors={forcedColors} />;
  return <group renderOrder={20}>
    {/* Route widths are screen-space pixels so zooming the orthographic camera
        does not make the underlay/core grow or disappear. */}
    {whole && line.points.length >= 2 && <RouteLine visual={line} center={center} forcedColors={forcedColors} color={routeColor} reveal={1} playing={false} role="ahead" />}
    {line.points.length >= 2 && <RouteLine role={whole ? 'walked' : 'route'} visual={line} center={center} forcedColors={forcedColors} color={routeColor} reveal={visual ? reveal : 1} liveReveal={liveReveal} playing={playing} tip={tip} />}
    <RouteEndpointPin role="origin" position={endpointPoints[0]} forcedColors={forcedColors} />
    <RouteEndpointPin role="destination" position={endpointPoints[endpointPoints.length - 1]} forcedColors={forcedColors} />
  </group>;
}
/** One finger pans. A second contact only becomes a pinch when it lands far enough from the first; kiosk touch frames report ghost contacts that used to zoom the map out mid-pan. */
function PinchGuard({ controls }: { controls: MutableRefObject<OrbitControlsType | null> }) {
  const element = useThree(state => state.gl.domElement);
  useEffect(() => {
    const host = element.parentElement ?? element; const points = new Map<number, [number, number]>();
    const apply = () => { const c = controls.current; if (!c) return; const list = [...points.values()]; const far = list.length < 2 || Math.hypot(list[0][0] - list[1][0], list[0][1] - list[1][1]) >= PINCH_MIN_GAP; c.touches.TWO = far ? THREE.TOUCH.DOLLY_PAN : (-1 as THREE.TOUCH); };
    const down = (event: PointerEvent) => { if (event.pointerType !== 'touch') return; points.set(event.pointerId, [event.clientX, event.clientY]); apply(); };
    const up = (event: PointerEvent) => { points.delete(event.pointerId); apply(); };
    host.addEventListener('pointerdown', down, true); window.addEventListener('pointerup', up, true); window.addEventListener('pointercancel', up, true);
    return () => { host.removeEventListener('pointerdown', down, true); window.removeEventListener('pointerup', up, true); window.removeEventListener('pointercancel', up, true); };
  }, [element, controls]);
  return null;
}
/**
 * D053: while Follow view draws (playing, paused, or a released scrubber) OrbitControls are off, so the wheel and a two-finger pinch zoom the
 * chase camera instead: they change `scale`, the multiplier of its distance. A second touch closer than PINCH_MIN_GAP is a ghost contact, as in PinchGuard.
 */
function FollowZoomInput({ enabled, scale, onChange }: { enabled: boolean; scale: MutableRefObject<number>; onChange: () => void }) {
  const element = useThree(state => state.gl.domElement);
  useEffect(() => {
    if (!enabled) return;
    const host = element.parentElement ?? element; const points = new Map<number, [number, number]>();
    let pinch: { gap: number; scale: number } | null = null;
    const gap = () => { const list = [...points.values()]; return list.length < 2 ? 0 : Math.hypot(list[0][0] - list[1][0], list[0][1] - list[1][1]); };
    const set = (value: number) => { const next = clampFollowZoom(value); if (next === scale.current) return; scale.current = next; onChange(); };
    const wheel = (event: WheelEvent) => { event.preventDefault(); set(scale.current * Math.pow(1.0015, Math.max(-200, Math.min(200, event.deltaY)))); };
    const down = (event: PointerEvent) => { if (event.pointerType !== 'touch') return; points.set(event.pointerId, [event.clientX, event.clientY]); const g = gap(); pinch = points.size === 2 && g >= PINCH_MIN_GAP ? { gap: g, scale: scale.current } : null; };
    const move = (event: PointerEvent) => { if (!points.has(event.pointerId)) return; points.set(event.pointerId, [event.clientX, event.clientY]); const g = gap(); if (pinch && g > 0) set(pinch.scale * pinch.gap / g); };
    const up = (event: PointerEvent) => { points.delete(event.pointerId); pinch = null; };
    host.addEventListener('wheel', wheel, { passive: false }); host.addEventListener('pointerdown', down, true); window.addEventListener('pointermove', move, true); window.addEventListener('pointerup', up, true); window.addEventListener('pointercancel', up, true);
    return () => { host.removeEventListener('wheel', wheel); host.removeEventListener('pointerdown', down, true); window.removeEventListener('pointermove', move, true); window.removeEventListener('pointerup', up, true); window.removeEventListener('pointercancel', up, true); };
  }, [element, enabled, scale, onChange]);
  return null;
}
function Scene(props: Props & { free: Area | null }) {
  const { floor, rooms, language, selectedId, onSelect, route, playbackPhase = 'idle', followCamera = false, followView = false, scrubbing = false, zoom, reset } = props;
  const live = playbackPhase === 'playing' || scrubbing;
  const { size, camera, invalidate, gl } = useThree();
  // Everything is framed and sized in the free part of the canvas (map-render/freeArea.ts); without one it is the whole canvas.
  const area = useMemo<Area>(() => props.free ?? { left: 0, top: 0, width: size.width, height: size.height }, [props.free, size.width, size.height]);
  useLayoutEffect(() => { centreOn(camera as THREE.OrthographicCamera, area, size.width, size.height); invalidate(); }, [camera, area, size.width, size.height, invalidate]);
  const theme = useMapTheme();
  // Colour theme swaps write colours in child effects; one more frame shows them (the loop is on demand).
  useEffect(() => { invalidate(); }, [theme, invalidate]);
  const controls = useRef<OrbitControlsType>(null);
  const followTarget = useRef(new THREE.Vector3());
  const cameraTargetPosition = useRef(new THREE.Vector3());
  const routeTip = useRef<RouteTip>({ x: 0, z: 0, valid: false }).current;
  // Dev/test only: the live route tip (scene units) for browser checks. Ships nothing in production.
  useEffect(() => { if (process.env.NODE_ENV !== 'production') (window as unknown as { __routeTip?: unknown }).__routeTip = { tip: routeTip, camera: () => camera, floorId: floor.id }; }, [routeTip, camera, floor.id]);
  const forcedColors = useForcedColors();
  const center = useMemo<Point>(() => floorCenter(floor.viewBox), [floor.viewBox]);
  const width = floor.viewBox[2] / SCALE; const depth = floor.viewBox[3] / SCALE;
  // Idle warm-up needs the renderer and the canvas size the Scene lays out for.
  useEffect(() => { setSceneEnv({ width: area.width, height: area.height, gl }); return () => setSceneEnv(null); }, [gl, area.width, area.height]);
  useEffect(() => { warmRoutePrograms({ width: size.width, height: size.height, gl }); }, [gl, size.width, size.height]);
  // Floor layers: the shown floor, every floor shown before and every floor the idle warm-up prepared stay mounted; only the shown one is visible.
  const warmed = useSyncExternalStore(subscribeFloorLayers, floorLayersSnapshot, floorLayersSnapshot);
  const layerInput = useMemo<FloorLayerInput>(() => ({ floor, rooms, contents: props.contents, mapFeatures: props.mapFeatures, language }), [floor, rooms, props.contents, props.mapFeatures, language]);
  const known = useRef(new Map<string, FloorLayerInput>());
  const layers = useMemo(() => {
    const map = known.current;
    map.delete(layerInput.floor.id); map.set(layerInput.floor.id, layerInput); // latest input of the shown floor, most recent last
    for (const item of warmed) if (!map.has(item.floor.id)) map.set(item.floor.id, item);
    for (const id of [...map.keys()]) { if (map.size <= MAX_FLOOR_LAYERS) break; if (id !== layerInput.floor.id) map.delete(id); }
    return [...map.values()].sort((a, b) => a.floor.id < b.floor.id ? -1 : 1); // stable order keeps React from moving layers
  }, [layerInput, warmed]);
  const points = props.points ?? NO_POINTS;
  const popupPlaces = useMemo(() => points.length ? [...rooms, ...points] : rooms, [rooms, points]);
  const selected = popupPlaces.find(place => place.id === selectedId);
  const blocks = useMemo(() => roomBlocksFor(rooms, props.contents), [rooms, props.contents]);
  // Dev/test only: camera state and the on-screen box of the building's roofs, for browser checks. Ships nothing in production.
  useEffect(() => {
    if (process.env.NODE_ENV === 'production') return;
    (window as unknown as { __mapView?: unknown }).__mapView = {
      floorId: floor.id, zoom: () => (camera as THREE.OrthographicCamera).zoom, target: () => { const t = controls.current?.target; return t ? [t.x, t.y, t.z] : null; }, pixelRatio: () => gl.getPixelRatio(), size: () => ({ width: size.width, height: size.height }),
      buildingBox: () => { camera.updateMatrixWorld(); let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; const v = new THREE.Vector3();
        for (const block of blocks) for (const [px, py] of block.polygon) for (const y of [0, block.height]) { v.set((px - center[0]) / SCALE, y, (py - center[1]) / SCALE).project(camera); const sx = (v.x + 1) / 2 * size.width; const sy = (1 - v.y) / 2 * size.height; x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy); }
        return { x0, y0, x1, y1, width: x1 - x0, height: y1 - y0, canvasWidth: size.width, canvasHeight: size.height, fillX: (x1 - x0) / size.width, fillY: (y1 - y0) / size.height }; },
    };
  }, [camera, gl, size, blocks, center, floor.id]);
  const framePoints = props.frameRoute ?? route;
  // The route is fitted to the picture as the visitor has turned it; a reset fits it to the default direction, which the reset effect below restores.
  const framedReset = useRef(reset);
  const routeFrame = useMemo(() => {
    const azimuth = framedReset.current === reset ? azimuthOf(camera, controls.current?.target) : DEFAULT_AZIMUTH;
    framedReset.current = reset;
    if (!framePoints.length) return null;
    const xs = framePoints.map(point => (point[0] - center[0]) / SCALE); const zs = framePoints.map(point => (point[1] - center[1]) / SCALE);
    const x = (Math.min(...xs) + Math.max(...xs)) / 2; const z = (Math.min(...zs) + Math.max(...zs)) / 2;
    const offset = offsetAt(azimuth);
    const right = new THREE.Vector3(offset.z, 0, -offset.x).normalize();
    const up = new THREE.Vector3().crossVectors(offset.normalize(), right).normalize();
    const projected = framePoints.map(([px, py]) => new THREE.Vector3((px - center[0]) / SCALE - x, 0, (py - center[1]) / SCALE - z));
    const horizontal = projected.map(point => point.dot(right)); const vertical = projected.map(point => point.dot(up));
    return { x, z, width: Math.max(...horizontal.map(Math.abs)) * 2 + 4, height: Math.max(...vertical.map(Math.abs)) * 2 + 4 };
  }, [framePoints, center, reset]); // eslint-disable-line react-hooks/exhaustive-deps
  // D041: the default view frames the building tightly (buildingFit); zoom never drops below the whole building (minimum zoom).
  const fit = useMemo(() => buildingFit(blocks, center) ?? { ...viewBoxExtent(floor.viewBox), x: 0, z: 0 }, [blocks, center, floor.viewBox]);
  const fitZoom = defaultRefPx(fit, area.width, area.height) * (props.margin ?? 1);
  const minZoom = Math.max(MAP_MIN_ZOOM, fitZoom * MIN_ZOOM_OF_FIT);
  // D173: the whole-building view from any direction; from the default direction it is exactly `fit` and `fitZoom`.
  const home = useCallback((azimuth: number): HomeView => {
    const view = homeView(blocks, center, viewBoxExtent(floor.viewBox), area, azimuth, props.margin ?? 1);
    return { ...view, zoom: Math.min(MAP_MAX_ZOOM, Math.max(MAP_MIN_ZOOM, view.zoom)) };
  }, [blocks, center, floor.viewBox, area, props.margin]);
  const azimuthNow = () => azimuthOf(camera, controls.current?.target);
  /** The zoom-out limit; a turned whole view may be smaller than the default one, so it goes down with it. */
  const zoomFloor = (azimuth: number) => atDefault(azimuth) ? minZoom : Math.max(MAP_MIN_ZOOM, Math.min(fitZoom, home(azimuth).zoom) * MIN_ZOOM_OF_FIT);
  const baseZoom = routeFrame ? Math.min(area.width / routeFrame.width, area.height / routeFrame.height) : fitZoom;
  const appliedZoom = useRef<{ base: number; zoom: number; frame: unknown; home: typeof home } | null>(null);
  useLayoutEffect(() => {
    const orthographic = camera as THREE.OrthographicCamera;
    const last = appliedZoom.current;
    // Only a new route frame or the zoom buttons set the zoom. A canvas resize alone keeps what the visitor has zoomed to (scaled with the canvas), so a layout change never snaps the map back out.
    // A turned map (D173) goes on from the zoom on screen: it may be the refitted view, or one the turn left as it was.
    const azimuth = framedReset.current === reset ? azimuthNow() : DEFAULT_AZIMUTH;
    const turned = !atDefault(azimuth);
    let next = baseZoom * zoom;
    if (last && last.frame === routeFrame) {
      if (last.zoom === zoom) next = orthographic.zoom * (routeFrame ? baseZoom / last.base : home(azimuth).zoom / last.home(azimuth).zoom);
      else if (turned) next = orthographic.zoom * zoom / last.zoom;
    } else if (turned && !routeFrame) next = home(azimuth).zoom * zoom;
    // The buttons and the touch/wheel controls share one range (D053): a button never puts the camera below the pinch limit, so the next pinch does not jump.
    const least = zoomFloor(azimuth);
    if (controls.current) controls.current.minZoom = least;
    orthographic.zoom = Math.min(MAP_MAX_ZOOM, Math.max(least, next));
    appliedZoom.current = { base: baseZoom, zoom, frame: routeFrame, home };
    orthographic.updateProjectionMatrix();
  }, [camera, baseZoom, zoom, routeFrame, minZoom, home]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const azimuth = azimuthNow(); const whole = atDefault(azimuth) ? fit : home(azimuth);
    const pick = selected && !(props.keepWhole && (camera as THREE.OrthographicCamera).zoom <= home(azimuth).zoom * 1.02) ? selected : null;
    const x = routeFrame ? routeFrame.x : pick ? (pick.centroid[0] - center[0]) / SCALE : whole.x;
    const z = routeFrame ? routeFrame.z : pick ? (pick.centroid[1] - center[1]) / SCALE : whole.z;
    const offset = offsetAt(azimuth);
    controls.current?.target.set(x, 0, z); camera.position.copy(offset).add(new THREE.Vector3(x, 0, z)); camera.lookAt(x, 0, z); controls.current?.update();
  }, [selectedId, camera, center, routeFrame, fit]);
  // D174: whether the visitor has moved, zoomed or turned the map, as an attribute on the app for the "whole map" button: no React state.
  const moveFrom = useRef('');
  const viewKey = () => { const target = controls.current?.target; return target ? [(camera as THREE.OrthographicCamera).zoom, target.x, target.z, azimuthNow()].map(value => value.toFixed(2)).join() : ''; };
  const markMoved = (moved: boolean) => { gl.domElement?.closest('.wayfinding-app')?.toggleAttribute('data-map-moved', moved); };
  const resetSeen = useRef(reset);
  useEffect(() => {
    if (resetSeen.current !== reset) markMoved(false);
    controls.current?.target.set(fit.x, 0, fit.z); camera.position.copy(CAMERA_OFFSET).add(new THREE.Vector3(fit.x, 0, fit.z)); camera.lookAt(fit.x, 0, fit.z);
    // A reset is exactly the default view, also in scale (a turn may have refitted it). Not on mount.
    if (resetSeen.current !== reset && !routeFrame) {
      const orthographic = camera as THREE.OrthographicCamera;
      if (controls.current) controls.current.minZoom = minZoom;
      orthographic.zoom = Math.min(MAP_MAX_ZOOM, Math.max(minZoom, fitZoom * zoom)); orthographic.updateProjectionMatrix(); invalidate();
    }
    resetSeen.current = reset;
    controls.current?.update();
  }, [reset, camera]); // eslint-disable-line react-hooks/exhaustive-deps
  // D173: what the "Turn the map" button asks before it turns and does after each step (map-render/MapTurn.tsx).
  const framing = useRef<TurnFraming | null>(null);
  const held = useRef<HomeView | null>(null); // the whole view a twist or right drag began from
  const wholeNow = () => {
    const target = controls.current?.target; const { zoom: now } = camera as THREE.OrthographicCamera;
    if (!target || routeFrame || selected) return null;
    if (inHomeView(now, target.x, target.z, home(azimuthNow()))) return { x: target.x, z: target.z, zoom: now };
    return held.current && onlyTurned(now, target.x, target.z, held.current, Math.min(area.width, area.height)) ? held.current : null;
  };
  framing.current = {
    isHome: () => !!wholeNow(),
    hold: () => { held.current = wholeNow(); },
    settle: refit => {
      const current = controls.current; if (!current) return;
      const orthographic = camera as THREE.OrthographicCamera; const azimuth = azimuthNow();
      held.current = null;
      if (refit && !routeFrame && !selected) {
        const view = home(azimuth);
        current.target.set(view.x, 0, view.z); camera.position.copy(offsetAt(azimuth)).add(current.target); camera.lookAt(current.target);
        orthographic.zoom = view.zoom; orthographic.updateProjectionMatrix();
      }
      current.minZoom = Math.min(orthographic.zoom, zoomFloor(azimuth));
      current.update();
    },
  };
  useFrame(() => {
    // The tip is the end of the revealed route, written by RouteLine every frame while playing.
    if (!live || !followCamera || followView || !routeTip.valid) return;
    // The visitor just used the Low reach pad: the auto-follow waits a moment instead of pulling the camera straight back.
    if (props.padBridge && performance.now() - props.padBridge.lastUsed < 1500) return;
    followTarget.current.set(routeTip.x, 0, routeTip.z);
    cameraTargetPosition.current.copy(offsetAt(azimuthOf(camera, controls.current?.target))).add(followTarget.current);
    controls.current?.target.lerp(followTarget.current, .18);
    camera.position.lerp(cameraTargetPosition.current, .18);
    camera.lookAt(controls.current?.target ?? followTarget.current);
  });
  // Follow view camera exists only while playing with it on, and until it has eased back to the overview.
  // D041: a paused (or just released scrubber) route keeps the chase camera where it is; only stop, finish or leaving the route ease back to the overview.
  const followActive = followView && (live || playbackPhase === 'paused') && !!props.liveReveal;
  const followActiveRef = useRef(false); followActiveRef.current = followActive;
  // Fetch the chase camera chunk when the toggle is turned on (not before), so the first playback does not wait for it.
  useEffect(() => { if (followView) void import('./map-render/FollowCamera'); }, [followView]);
  const [followMounted, setFollowMounted] = useState(false);
  useEffect(() => { if (followActive) setFollowMounted(true); }, [followActive]);
  const settleFollow = useCallback(() => { if (!followActiveRef.current) setFollowMounted(false); }, []);
  // D053: Follow view zoom. The + and - buttons, the accessibility zoom presets, the wheel and a pinch move the chase camera nearer or farther while it draws.
  const followZoom = useRef(1);
  const followMountedRef = useRef(false); followMountedRef.current = followMounted;
  const nudge = props.zoomNudge;
  const lastFollowInput = useRef<{ zoom: number; nudge: number } | null>(null);
  useEffect(() => {
    const previous = lastFollowInput.current; lastFollowInput.current = { zoom, nudge: nudge?.n ?? 0 };
    if (!previous || !followMountedRef.current) return;
    // A button press moves the chase camera even when the overview zoom is already at its limit; any other zoom change (a preset) moves it by the same ratio.
    const next = nudge && nudge.n !== previous.nudge ? followZoom.current / nudge.factor : zoom !== previous.zoom ? followZoom.current * previous.zoom / zoom : followZoom.current;
    followZoom.current = clampFollowZoom(next); invalidate();
  }, [zoom, nudge, invalidate]);
  useEffect(() => { followZoom.current = 1; invalidate(); }, [reset, invalidate]);
  // Dev/test only: the Follow view zoom factor for browser checks.
  useEffect(() => { if (process.env.NODE_ENV !== 'production') (window as unknown as { __followZoom?: unknown }).__followZoom = () => followZoom.current; }, []);
  return <>
    <ambientLight intensity={1.4} /><directionalLight position={[-12, 24, -8]} intensity={1.7} />
    {layers.map(item => <FloorLayer key={item.floor.id} input={item} frame={area} active={item.floor.id === floor.id} selectedId={selectedId} pulseId={props.pulseId ?? null} reducedMotion={props.reducedMotion ?? false} highlightId={props.highlightId ?? null} forcedColors={forcedColors} onSelect={onSelect} onDrawingReady={props.onDrawingReady} light={props.light} />)}
    {points.length > 0 && <PointMarkers places={points} center={center} selectedId={selectedId} forcedColors={forcedColors} onSelect={onSelect} />}
    {!!props.closureMarks?.length && <ClosureMarks marks={props.closureMarks} center={center} />}
    <RouteOverlay route={props.visualRoute?.points ?? route} fullRoute={route} visual={props.visualRoute} reveal={props.reveal ?? 1} liveReveal={props.liveReveal} playing={live} tip={routeTip} whole={props.light} center={center} forcedColors={forcedColors} />
    {props.here && !route.length && <RouteEndpointPin role="origin" position={[(props.here[0] - center[0]) / SCALE, .095, (props.here[1] - center[1]) / SCALE]} forcedColors={forcedColors} />}
    {props.popupBridge && <RoomPopupDriver bridge={props.popupBridge} rooms={popupPlaces} blocks={blocks} center={center} />}
    {followMounted && props.liveReveal && <Suspense fallback={null}><FollowCamera active={followActive} frame={area} zoomScale={followZoom} visual={props.visualRoute} liveReveal={props.liveReveal} tip={routeTip} center={center} blocks={blocks} floorId={floor.id} popup={props.popupBridge} onSettled={settleFollow} /></Suspense>}
    {props.padBridge && <PadCamera bridge={props.padBridge} controls={controls} center={center} width={width} depth={depth} cameraOffset={CAMERA_OFFSET} disabled={followMounted} />}
    <OrbitControls ref={controls} onStart={() => { moveFrom.current = viewKey(); }} onEnd={() => { if (moveFrom.current && viewKey() !== moveFrom.current) markMoved(true); moveFrom.current = ''; }} enabled={!followMounted} minPolarAngle={POLAR_ANGLE} maxPolarAngle={POLAR_ANGLE} enableDamping={false} minZoom={minZoom} maxZoom={MAP_MAX_ZOOM} mouseButtons={{ LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE }} touches={{ ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_PAN }} />
    <PinchGuard controls={controls} />
    <MapTurn controls={controls} framing={framing} turn={props.turn ?? 0} reset={reset} reducedMotion={props.reducedMotion ?? false} disabled={followMounted} minPinchGap={PINCH_MIN_GAP} />
    <FollowZoomInput enabled={followMounted} scale={followZoom} onChange={invalidate} />
  </>;
}
export class MapBoundary extends Component<{ children: React.ReactNode; fallback: React.ReactNode; onFallback?: () => void }, { error: boolean }> {
  state = { error: false };
  static getDerivedStateFromError() { return { error: true }; }
  componentDidCatch() { this.props.onFallback?.(); }
  render() { return this.state.error ? this.props.fallback : this.props.children; }
}
export default function FloorMap(props: Props) {
  const [supported, setSupported] = useState<boolean | null>(null);
  const onSelectRef = useRef(props.onSelect); onSelectRef.current = props.onSelect;
  const select = useCallback((id: string) => onSelectRef.current(id), []);
  const [freeBox, free] = useFreeArea(props.language);
  useEffect(() => { try { const canvas = document.createElement('canvas'); const gl = canvas.getContext('webgl2'); setSupported(Boolean(gl)); gl?.getExtension('WEBGL_lose_context')?.loseContext(); } catch { setSupported(false); } }, []);
  const showFallback = () => { props.onDrawingReady?.(props.floor.mapAsset); props.onFlat?.(); };
  useEffect(() => {
    if (supported === false) { props.onDrawingReady?.(props.floor.mapAsset); props.onFlat?.(); }
  }, [supported, props.onDrawingReady, props.floor.mapAsset]); // eslint-disable-line react-hooks/exhaustive-deps
  const fallback = <div className="map-fallback"><FlatMap floor={props.floor} rooms={props.rooms} points={props.points} language={props.language} selectedId={props.selectedId} onSelect={select} here={props.here} route={props.route} frameRoute={props.frameRoute} reveal={props.reveal} closureMarks={props.closureMarks} zoom={props.zoom} />{!props.light && <p>{t(props.language, 'mapKeyboardHelp')}</p>}</div>;
  if (supported === false) return fallback;
  if (supported === null) return null;
  // Under the ads the map draws nothing at all; the change back to 'demand' draws one frame by itself (spec 004 T107).
  const frameloop = props.asleep ? 'never' : props.playbackPhase === 'playing' || props.scrubbing ? 'always' : 'demand';
  return <MapBoundary fallback={fallback} onFallback={showFallback}><span ref={freeBox} className="map-free" aria-hidden="true" /><KioskCanvas frameloop={frameloop} orthographic camera={CAMERA_PROPS} gl={{ antialias: true, alpha: true }} dpr={[1, 2]} aria-label={t(props.language, 'map')}><Suspense fallback={null}><Scene {...props} free={free} onSelect={select} /></Suspense></KioskCanvas></MapBoundary>;
}
