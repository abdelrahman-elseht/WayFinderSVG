'use client';
import { Component, lazy, memo, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { KioskCanvas } from './map-render/KioskCanvas';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsType } from 'three-stdlib';
import type { Floor, Language, MapFeature, Point, Room, RoomContent } from '@wayfinding/map-engine';
import { t } from '@wayfinding/i18n';
import type { PlaybackPhase } from './routePlayback';
import { featureBlock, roomBlock, type MapBlock } from './mapBlocks';
import type { VisualRoute } from '../../../packages/routing/src/visual-route';
import { BorderLine } from './map-render/BorderLine';
import { blocksAreTransparent } from './map-render/followFade';
import { blockGeometryFor, retainBlockGeometry } from './map-render/blockGeometryCache';
import { DoorLeaves } from './map-render/DoorLeaves';
import { RoofNames, type RoofHoverHandle } from './map-render/RoofNames';
import { roofNameBlocks, roofTextOptionsFor, stickerLabelsFor } from './map-render/labelModel';
import { RouteLine, type RouteTip } from './map-render/RouteLine';
// Loaded only when Follow view first plays; off, nothing of it ships or runs.
const FollowCamera = lazy(() => import('./map-render/FollowCamera').then(module => ({ default: module.FollowCamera })));
import { RouteEndpointPin } from './RouteEndpointPin';
import { mapRasterFor } from '../lib/map-raster';
import { useA11y, useMapTheme } from './a11y/a11y-store';
import { inkInvertShader } from './a11y/ink-invert';

import { categoryColors, highContrastMapPalette, mapPalette } from './palette';
export { categoryColors } from './palette';
type Props = { floor: Floor; rooms: Room[]; contents?: RoomContent[]; mapFeatures?: MapFeature[]; language: Language; selectedId: string | null; onSelect: (id: string) => void; onDrawingReady?: (asset: string) => void; route: Point[]; frameRoute?: Point[]; /** Full smoothed route of the active floor part; the map reveals it itself. */ visualRoute?: VisualRoute; /** Reveal 0..1 while not playing. */ reveal?: number; /** Live reveal 0..1 read every frame while playing, so React does not render per frame. */ liveReveal?: MutableRefObject<number>; playbackPhase?: PlaybackPhase; followCamera?: boolean; /** Follow view: chase camera behind the route tip while playing (prototype). */ followView?: boolean; /** The scrubber is being dragged: the map renders every frame and follows the dragged position. */ scrubbing?: boolean; zoom: number; reset: number };
const SCALE = 100;
const MAP_TEXTURE_WIDTH = 2048;
const MAP_TEXTURE_HEIGHT = 1024;
// The map drawing is a transparent ink layer under the room blocks; block roofs are plain colour and sample no texture.
type FloorTextures = { inkTexture: THREE.Texture };
const floorTextureCache = new Map<string, Promise<FloorTextures>>();

function inkTextureFrom(source: THREE.Texture['image'], flipY: boolean): THREE.Texture {
  const texture = new THREE.Texture(source);
  texture.flipY = flipY;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

// Pre-rendered raster (scripts/integration/map-raster.mjs): fetched and decoded off the main thread.
async function loadRasterTexture(url: string): Promise<FloorTextures> {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Map raster unavailable');
  // ImageBitmap uploads ignore UNPACK_FLIP_Y, so flip while decoding and keep texture.flipY off.
  const bitmap = await createImageBitmap(await response.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  return { inkTexture: inkTextureFrom(bitmap, false) };
}

// Fallback: rasterize the source SVG on the main thread (slow on weak CPUs; only used when the raster is missing or undecodable).
function loadSvgTexture(asset: string): Promise<FloorTextures> {
  return new Promise<FloorTextures>((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = MAP_TEXTURE_WIDTH;
      canvas.height = MAP_TEXTURE_HEIGHT;
      const ink = canvas.getContext('2d');
      if (!ink) {
        reject(new Error('Map canvas unavailable'));
        return;
      }
      // Stretch the intrinsic viewBox to texture dimensions; the map plane restores its plan ratio.
      ink.drawImage(image, 0, 0, canvas.width, canvas.height);
      resolve({ inkTexture: inkTextureFrom(canvas, true) });
    };
    image.onerror = () => reject(new Error('Map image unavailable'));
    image.src = asset;
  });
}

function loadFloorTextures(asset: string): Promise<FloorTextures> {
  const cached = floorTextureCache.get(asset);
  if (cached) return cached;
  const raster = mapRasterFor(asset);
  const promise = raster ? loadRasterTexture(raster.url).catch(() => loadSvgTexture(asset)) : loadSvgTexture(asset);
  floorTextureCache.set(asset, promise);
  void promise.catch(() => {
    if (floorTextureCache.get(asset) === promise) floorTextureCache.delete(asset);
  });
  return promise;
}

export function preloadFloorTexture(asset: string): Promise<void> {
  return loadFloorTextures(asset).then(() => undefined);
}

export function useFloorTexture(asset: string) {
  const [loaded, setLoaded] = useState<{ asset: string; textures: FloorTextures }>();
  useEffect(() => {
    let disposed = false;
    loadFloorTextures(asset).then(textures => {
      if (!disposed) setLoaded({ asset, textures });
    }).catch(() => {});
    return () => { disposed = true; };
  }, [asset]);
  return loaded?.asset === asset ? loaded.textures : { inkTexture: null };
}
export function useForcedColors() {
  const [forcedColors, setForcedColors] = useState(false);
  // The visitor's high-contrast mode uses the same palette path as the operating system's forced colours.
  const highContrast = useA11y(settings => settings.contrast === 'high');
  useEffect(() => { const media = window.matchMedia('(forced-colors: active)'); const update = () => setForcedColors(media.matches); update(); media.addEventListener('change', update); return () => media.removeEventListener('change', update); }, []);
  return forcedColors || highContrast;
}
export const CAMERA_OFFSET = new THREE.Vector3(5, 30, 22);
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
export function RouteOverlay({ route, fullRoute = route, center, forcedColors, color, visual, reveal = 1, liveReveal, playing = false, tip }: { route: Point[]; fullRoute?: Point[]; center: Point; forcedColors: boolean; color?: string; visual?: VisualRoute; reveal?: number; liveReveal?: MutableRefObject<number>; playing?: boolean; tip?: RouteTip }) {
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
    {line.points.length >= 2 && <RouteLine visual={line} center={center} forcedColors={forcedColors} color={routeColor} reveal={visual ? reveal : 1} liveReveal={liveReveal} playing={playing} tip={tip} />}
    <RouteEndpointPin role="origin" position={endpointPoints[0]} forcedColors={forcedColors} />
    <RouteEndpointPin role="destination" position={endpointPoints[endpointPoints.length - 1]} forcedColors={forcedColors} />
  </group>;
}
function Scene(props: Props) {
  const { floor, rooms, language, selectedId, onSelect, route, playbackPhase = 'idle', followCamera = false, followView = false, scrubbing = false, zoom, reset } = props;
  const live = playbackPhase === 'playing' || scrubbing;
  const { size, camera, invalidate } = useThree();
  const theme = useMapTheme();
  // Colour theme swaps mutate materials in child effects; one more frame shows them (the loop is on demand).
  useEffect(() => { invalidate(); }, [theme, invalidate]);
  const controls = useRef<OrbitControlsType>(null);
  const followTarget = useRef(new THREE.Vector3());
  const cameraTargetPosition = useRef(new THREE.Vector3());
  const routeTip = useRef<RouteTip>({ x: 0, z: 0, valid: false }).current;
  // Dev/test only: the live route tip (scene units) for browser checks. Ships nothing in production.
  useEffect(() => { if (process.env.NODE_ENV !== 'production') (window as unknown as { __routeTip?: unknown }).__routeTip = { tip: routeTip, camera: () => camera, floorId: floor.id }; }, [routeTip, camera, floor.id]);
  const forcedColors = useForcedColors();
  const center = useMemo<Point>(() => [floor.viewBox[0] + floor.viewBox[2] / 2, floor.viewBox[1] + floor.viewBox[3] / 2], [floor.viewBox]);
  const width = floor.viewBox[2] / SCALE; const depth = floor.viewBox[3] / SCALE;
  const { inkTexture } = useFloorTexture(floor.mapAsset);
  const notifiedDrawing = useRef<string | null>(null);
  useFrame(() => {
    if (inkTexture && props.onDrawingReady && notifiedDrawing.current !== floor.mapAsset) {
      notifiedDrawing.current = floor.mapAsset;
      props.onDrawingReady(floor.mapAsset);
    }
  });
  const selected = rooms.find(room => room.id === selectedId);
  const contentById = useMemo(() => new Map((props.contents ?? []).map(item => [item.id, item])), [props.contents]);
  const blocks = useMemo(() => rooms.map(room => roomBlock(room, contentById.get(room.contentRef))).filter((block): block is MapBlock => block !== null), [rooms, contentById]);
  const stickers = useMemo(() => stickerLabelsFor(props.contents), [props.contents]);
  const roofHover = useRef<RoofHoverHandle>({ set: () => {} });
  const onRoofHover = useCallback((id: string | null) => roofHover.current.set(id), []);
  // Room names lie flat on the roof of every block that has a footprint (corridors excluded by map-label-policy).
  const roofOptions = useMemo(() => roofTextOptionsFor(props.contents), [props.contents]);
  const roofBlocks = useMemo(() => roofNameBlocks(blocks, rooms, stickers, language, roofOptions), [blocks, rooms, stickers, language, roofOptions]);
  const refPx = Math.min(size.width / (width * 1.13), size.height / (depth * 1.26));
  const equipment = useMemo(() => (props.mapFeatures ?? []).map(featureBlock), [props.mapFeatures]);
  const liftLobby = floor.id === '02' ? rooms.find(room => room.code === 'S-04') : undefined;
  const liftLobbyId = liftLobby?.id;
  const selectLift = useCallback(() => { if (liftLobbyId) onSelect(liftLobbyId); }, [liftLobbyId, onSelect]);
  const framePoints = props.frameRoute ?? route;
  const routeFrame = useMemo(() => {
    if (!framePoints.length) return null;
    const xs = framePoints.map(point => (point[0] - center[0]) / SCALE); const zs = framePoints.map(point => (point[1] - center[1]) / SCALE);
    const x = (Math.min(...xs) + Math.max(...xs)) / 2; const z = (Math.min(...zs) + Math.max(...zs)) / 2;
    const right = new THREE.Vector3(CAMERA_OFFSET.z, 0, -CAMERA_OFFSET.x).normalize();
    const up = new THREE.Vector3().crossVectors(CAMERA_OFFSET.clone().normalize(), right).normalize();
    const projected = framePoints.map(([px, py]) => new THREE.Vector3((px - center[0]) / SCALE - x, 0, (py - center[1]) / SCALE - z));
    const horizontal = projected.map(point => point.dot(right)); const vertical = projected.map(point => point.dot(up));
    return { x, z, width: Math.max(...horizontal.map(Math.abs)) * 2 + 4, height: Math.max(...vertical.map(Math.abs)) * 2 + 4 };
  }, [framePoints, center]);
  useLayoutEffect(() => {
    const orthographic = camera as THREE.OrthographicCamera;
    orthographic.zoom = Math.min(size.width / (routeFrame?.width ?? width * 1.13), size.height / (routeFrame?.height ?? depth * 1.26)) * zoom;
    orthographic.updateProjectionMatrix();
  }, [camera, size.width, size.height, width, depth, zoom, routeFrame]);
  useLayoutEffect(() => {
    const x = routeFrame ? routeFrame.x : selected ? (selected.centroid[0] - center[0]) / SCALE : 0;
    const z = routeFrame ? routeFrame.z : selected ? (selected.centroid[1] - center[1]) / SCALE : 0;
    controls.current?.target.set(x, 0, z); camera.position.copy(CAMERA_OFFSET).add(new THREE.Vector3(x, 0, z)); camera.lookAt(x, 0, z); controls.current?.update();
  }, [selectedId, camera, center, routeFrame]);
  useEffect(() => { controls.current?.target.set(0, 0, 0); camera.position.copy(CAMERA_OFFSET); camera.lookAt(0, 0, 0); controls.current?.update(); }, [reset, camera]);
  useFrame(() => {
    // The tip is the end of the revealed route, written by RouteLine every frame while playing.
    if (!live || !followCamera || followView || !routeTip.valid) return;
    followTarget.current.set(routeTip.x, 0, routeTip.z);
    controls.current?.target.lerp(followTarget.current, .18);
    cameraTargetPosition.current.copy(CAMERA_OFFSET).add(followTarget.current);
    camera.position.lerp(cameraTargetPosition.current, .18);
    camera.lookAt(controls.current?.target ?? followTarget.current);
  });
  // Follow view camera exists only while playing with it on, and until it has eased back to the overview.
  const followActive = followView && live && !!props.liveReveal;
  const followActiveRef = useRef(false); followActiveRef.current = followActive;
  // Fetch the chase camera chunk when the toggle is turned on (not before), so the first playback does not wait for it.
  useEffect(() => { if (followView) void import('./map-render/FollowCamera'); }, [followView]);
  const [followMounted, setFollowMounted] = useState(false);
  useEffect(() => { if (followActive) setFollowMounted(true); }, [followActive]);
  const settleFollow = useCallback(() => { if (!followActiveRef.current) setFollowMounted(false); }, []);
  return <>
    <ambientLight intensity={1.4} /><directionalLight position={[-12, 24, -8]} intensity={1.7} />
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -.02, 0]}><planeGeometry args={[width, depth]} /><meshBasicMaterial key={`${inkTexture?.uuid ?? 'loading'}${theme.inkInvert ? '-light' : ''}`} map={inkTexture} transparent opacity={inkTexture ? 1 : 0} depthWrite={false} toneMapped={false} {...inkInvertShader(theme.inkInvert)} /></mesh>
    {blocks.map(block => <BlockShape key={block.id} block={block} center={center} selected={block.id === selectedId} onSelectBlock={onSelect} onHover={onRoofHover} forcedColors={forcedColors} />)}
    {equipment.map(block => <BlockShape key={block.id} block={block} center={center}
      selected={!!liftLobby && liftLobby.id === selectedId}
      onSelect={liftLobby ? selectLift : undefined}
      forcedColors={forcedColors} />)}
    <DoorLeaves rooms={rooms} features={props.mapFeatures} center={center} forcedColors={forcedColors} selectedId={selectedId} onSelect={onSelect} />
    <RouteOverlay route={props.visualRoute?.points ?? route} fullRoute={route} visual={props.visualRoute} reveal={props.reveal ?? 1} liveReveal={props.liveReveal} playing={live} tip={routeTip} center={center} forcedColors={forcedColors} color={floor.id === '02' ? theme.palette.secondFloorRoute : undefined} />
    <RoofNames blocks={roofBlocks} floorId={floor.id} language={language} center={center} selectedId={selectedId} forcedColors={forcedColors} refPx={refPx} hover={roofHover} />
    {followMounted && props.liveReveal && <Suspense fallback={null}><FollowCamera active={followActive} visual={props.visualRoute} liveReveal={props.liveReveal} tip={routeTip} center={center} blocks={blocks} floorId={floor.id} onSettled={settleFollow} /></Suspense>}
    <OrbitControls ref={controls} enabled={!followMounted} enableRotate={false} enableDamping={false} minZoom={8} maxZoom={160} mouseButtons={{ LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN }} touches={{ ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_PAN }} />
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
  useEffect(() => { try { const canvas = document.createElement('canvas'); const gl = canvas.getContext('webgl2'); setSupported(Boolean(gl)); gl?.getExtension('WEBGL_lose_context')?.loseContext(); } catch { setSupported(false); } }, []);
  const showFallback = () => props.onDrawingReady?.(props.floor.mapAsset);
  useEffect(() => {
    if (supported === false) props.onDrawingReady?.(props.floor.mapAsset);
  }, [supported, props.onDrawingReady, props.floor.mapAsset]);
  const fallback = <div className="map-fallback"><img src={props.floor.mapAsset} alt={t(props.language, 'sourceDrawing')} /><p>{t(props.language, 'mapKeyboardHelp')}</p></div>;
  if (supported === false) return fallback;
  if (supported === null) return null;
  const frameloop = props.playbackPhase === 'playing' || props.scrubbing ? 'always' : 'demand';
  return <MapBoundary fallback={fallback} onFallback={showFallback}><KioskCanvas frameloop={frameloop} orthographic camera={{ position: [5, 30, 22], zoom: 25, near: .1, far: 150 }} gl={{ antialias: true, alpha: true }} dpr={[1, 1.25]} aria-label={t(props.language, 'map')}><Suspense fallback={null}><Scene {...props} onSelect={select} /></Suspense></KioskCanvas></MapBoundary>;
}
