'use client';
// Owns: everything of ONE floor that lives in the scene: the 3D ground (Ground.tsx), the merged block batch (+ forced-colors outlines), the
// door leaves and the roof names. The Scene keeps a layer mounted for every floor it has shown or that was warmed, and only the active one
// is visible, pickable and animated, so a floor switch is a visibility flip instead of a rebuild.
// Does not own: camera, controls, route line, pins, Follow view (../FloorMap.tsx Scene) or the data and idle warm-up (floorWarmup.ts).
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useThree } from '@react-three/fiber';
import type { Language } from '@wayfinding/map-engine';
import { useA11y } from '../a11y/a11y-store';
import { TEXT_SCALES } from '../a11y/settings-model';
import { BlockBatch } from './BlockBatch';
import { BlockOutlines } from './BlockOutlines';
import { DoorLeaves } from './DoorLeaves';
import { Seating } from './Seating';
import { WayfindingKiosk } from './WayfindingKiosk';
import { Columns } from './Columns';
import { VoidRailing } from './VoidRailing';
import { Landmarks } from './Landmarks';
import { RoofNames, type RoofHoverHandle } from './RoofNames';
import { Ground } from './Ground';
import { useWorkingLogos } from './brokenLogos';
import type { FloorLayerInput } from './floorLayers';
import { defaultRefPx, viewBoxExtent } from './roofPlan';
import { buildingFit, equipmentBlocksFor, floorCenter, obstaclesFor, roofBlocksFor, roomBlocksFor } from './sceneModel';

export const FloorLayer = memo(function FloorLayer({ input, frame, active, selectedId, pulseId = null, reducedMotion = false, highlightId = null, forcedColors, onSelect, onDrawingReady, light = false }: {
  /** The free part of the canvas (freeArea.ts): roof text is sized for the view framed in it. */ frame: { width: number; height: number };
  /** Phones: leave out the sofas and the kiosk model (T303). */ light?: boolean;
  input: FloorLayerInput; active: boolean; selectedId: string | null; /** The route destination while a route plays or has arrived (D050): drawn selected and pulsing on its floor, unless another room is selected. */ pulseId?: string | null; reducedMotion?: boolean; /** Low reach room stepping: drawn with the hover colour (D036). */ highlightId?: string | null; forcedColors: boolean;
  /** Stable. Receives the room id a click selected. */
  onSelect: (id: string) => void; onDrawingReady?: (asset: string) => void;
}) {
  const { floor, rooms, contents, mapFeatures, language } = input;
  const { invalidate } = useThree();
  const center = useMemo(() => floorCenter(floor.viewBox), [floor.viewBox]);
  const blocks = useMemo(() => roomBlocksFor(rooms, contents), [rooms, contents]);
  const equipment = useMemo(() => equipmentBlocksFor(mapFeatures), [mapFeatures]);
  const batchBlocks = useMemo(() => [...blocks, ...equipment], [blocks, equipment]);
  const equipmentIds = useMemo(() => new Set(equipment.map(block => block.id)), [equipment]);
  // Equipment is selectable only as the second floor's lift lobby (selecting it selects that room).
  const liftLobbyId = floor.id === '02' ? rooms.find(room => room.code === 'S-04')?.id : undefined;
  const pickTarget = useCallback((blockId: string) => equipmentIds.has(blockId) ? liftLobbyId ?? null : blockId, [equipmentIds, liftLobbyId]);
  const shownId = active ? selectedId ?? pulseId : null;
  const shownPulse = !!shownId && shownId === pulseId;
  const selectedKey = shownId && liftLobbyId && shownId === liftLobbyId ? `${shownId}|lift` : shownId ?? '';
  const selectedIds = useMemo(() => {
    if (!selectedKey) return [];
    return selectedKey.endsWith('|lift') ? [selectedKey.slice(0, -5), ...equipmentIds] : [selectedKey];
  }, [selectedKey, equipmentIds]);
  const roofHover = useRef<RoofHoverHandle>({ set: () => {} });
  const shownHighlight = active && highlightId && !equipmentIds.has(highlightId) ? highlightId : null;
  useEffect(() => { roofHover.current.set(shownHighlight); }, [shownHighlight]);
  const onHover = useCallback((id: string | null) => roofHover.current.set(id && !equipmentIds.has(id) ? id : null), [equipmentIds]);
  // Room names lie flat on the roof of every block that has a footprint (corridors excluded by map-label-policy).
  const obstacles = useMemo(() => obstaclesFor(batchBlocks), [batchBlocks]);
  // D053: the visitor's text size raises the roof name size cap too; each name still only grows as far as its own roof allows.
  const textScale = useA11y(settings => TEXT_SCALES[settings.textSize] ?? 1);
  const roofBlocks = useWorkingLogos(useMemo(() => { const list = roofBlocksFor(blocks, rooms, contents, language as Language); return textScale === 1 ? list : list.map(block => ({ ...block, textScale })); }, [blocks, rooms, contents, language, textScale]));
  const livePx = defaultRefPx(buildingFit(blocks, center) ?? viewBoxExtent(floor.viewBox), frame.width, frame.height);
  // A hidden floor re-plans its roof text only after the framed size has settled (a floor change can resize it several times); the shown floor always uses the live size.
  const [settledPx, setSettledPx] = useState(livePx);
  useEffect(() => { if (active) return; const timer = setTimeout(() => setSettledPx(livePx), 600); return () => clearTimeout(timer); }, [active, livePx]);
  const refPx = active ? livePx : settledPx;

  // The map is "ready" once the shown floor is in a frame (the frame is requested first, so it renders before this runs). Its logos start to load then;
  // a floor mounted hidden is preparation in idle time, so its logos need no frame first.
  const [painted, setPainted] = useState(!active);
  useEffect(() => {
    if (!active) return;
    invalidate();
    const frame = requestAnimationFrame(() => { setPainted(true); onDrawingReady?.(floor.mapAsset); });
    return () => cancelAnimationFrame(frame);
  }, [active, floor.mapAsset, onDrawingReady, invalidate]);
  useEffect(() => { invalidate(); }, [active, invalidate]);

  return <group name={`floor-layer-${floor.id}`} visible={active}>
    <Ground floorId={floor.id} centre={center} forcedColors={forcedColors} light={light} />
    <BlockBatch blocks={batchBlocks} center={center} selectedIds={selectedIds} pulse={shownPulse} reducedMotion={reducedMotion} highlightId={shownHighlight} pickTarget={pickTarget} forcedColors={forcedColors} active={active} onSelect={onSelect} onHover={onHover} />
    {/* Roofs are one plain colour. Outlines exist only in forced-colors mode, where colour alone cannot separate blocks. */}
    {forcedColors && <BlockOutlines blocks={batchBlocks} center={center} selectedIds={selectedIds} />}
    <DoorLeaves rooms={rooms as never} features={mapFeatures as never} center={center} forcedColors={forcedColors} selectedId={shownId} onSelect={onSelect} active={active} />
    {!light && floor.id === 'GF' && <Seating centre={center} ready={active} forcedColors={forcedColors} />}
    {!light && floor.id === 'GF' && <WayfindingKiosk centre={center} ready={active} forcedColors={forcedColors} />}
    <Columns floorId={floor.id} centre={center} ready={active} forcedColors={forcedColors} />
    <VoidRailing floorId={floor.id} centre={center} ready={active} forcedColors={forcedColors} />
    <Landmarks input={input} center={center} blocks={blocks} roofBlocks={roofBlocks} refPx={refPx} forcedColors={forcedColors} liftLobbyId={liftLobbyId} onSelect={onSelect} />
    <RoofNames blocks={roofBlocks} obstacles={obstacles} floorId={floor.id} language={language} center={center} selectedId={shownId} forcedColors={forcedColors} refPx={refPx} hover={roofHover} active={active} logosReady={painted} />
  </group>;
});
