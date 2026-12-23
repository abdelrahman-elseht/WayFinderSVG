'use client';
// Owns: the state and editing logic of the map paths editor (drafts, undo, drawing, checking, saving, publishing).
// Does not own: how it looks (NavigationEditor.tsx and the panels beside this file). Tests: tests/unit/navigation-editor-*.test.tsx
import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import type { NavigationGraph, Point, RouteResult } from '@wayfinding/map-engine';
import { findRoute } from '@wayfinding/routing';
import { controls, deleteControls, exportConfig, graphEditPayload, HANDLE_DRAG_THRESHOLD, inside, mergeGraphNodes, mergeSourceLinks, moveGraphNodes, pickHandles, pointSegmentDistance, propagateSourceLinks, rectangleSelection, selectHandle, selectionStats, translateSelection, type AddedGraphEdge, type CoincidenceMember, type Control, type NodeMerges, type NodeMoves, type Report, type Session, type Settings, type Spine } from '../editor-model';
import { anchoredEdgeGeometryEdits, applyEdgeGeometryEdits, applyRoomEntryBindings, authoringEdits, authoringPayload, createCandidateNode, emptyAuthoringEdits, type AuthoringEdits, type NavigableAreaEdit } from '../editor-model';
import { useLeaveGuard } from '../leave-guard';
import { layerDefaults, type Job, type Layer, type Words } from './words';

export type Mode = 'Select' | 'Multi-select' | 'Lasso' | 'Draw corridor' | 'Add source control' | 'Measure clearance' | 'Add junction' | 'Add room entry' | 'Add transition landing' | 'Draw walkable mask' | 'Edit edge bends';
type Frame = { spines: Spine[]; nodeMoves: NodeMoves; deletedNodes: string[]; addedEdges: AddedGraphEdge[]; nodeMerges?: NodeMerges; authoring?: AuthoringEdits; label: string };
const emptyFrame = { spines: [] as Spine[], nodeMoves: {} as NodeMoves, deletedNodes: [] as string[], addedEdges: [] as AddedGraphEdge[], nodeMerges: {} as NodeMerges, authoring: emptyAuthoringEdits(), label: 'Empty draft' } satisfies Frame;
type Gesture = { kind: 'move' | 'box' | 'lasso' | 'pan'; start: Point; current: Point; path: Point[]; selected: Set<string>; nodes: Set<string>; view: number[]; additive: boolean };
const pointsString = (points: Point[]) => points.map(p => p.join(',')).join(' ');
const inSupportedWalkableArea = (point: Point, areas: Point[][]) => areas.some(area => inside(point, area)
  || area.some((vertex, index) => pointSegmentDistance(point, vertex, area[(index + 1) % area.length]) <= 0.01));

export async function api(floorId: 'GF' | '01' | '02', action: string, body: Record<string, unknown>) {
  const response = await fetch('/api/admin/navigation', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Navigation-Editor': '1' }, body: JSON.stringify({ floorId, action, ...body }) });
  const result = await response.json();
  if (!response.ok || result.error) throw new Error(result.error || `Request failed (${response.status})`);
  return result;
}
function sessionFromResponse(data: unknown, floorId: 'GF' | '01' | '02'): Session {
  if (floorId === 'GF') return data as Session;
  const workerSession = data as Partial<Session> & { evidence?: unknown };
  return {
    ...workerSession,
    evidence: Array.isArray(workerSession.evidence) ? workerSession.evidence : (data as { sourceLinks?: Session['evidence'] }).sourceLinks || [],
    runtimeGraph: workerSession.runtimeGraph || workerSession.graph!,
    config: workerSession.config || { reviewedSpineOverrides: [], reviewedConnections: [] },
  } as Session;
}

export type FloorId = 'GF' | '01' | '02';
const words = (en: string, ar: string): Words => [en, ar];

export function usePathsModel(floorId: FloorId) {
  const say = (en: string, ar: string) => setMessage([en, ar]);
  const [session, setSession] = useState<Session | null>(null);
  const [frames, setFrames] = useState<Frame[]>([]), [cursor, setCursor] = useState(0);
  const [selection, setSelection] = useState<Set<string>>(new Set());
  const [nodeSelection, setNodeSelection] = useState<Set<string>>(new Set());
  const lastPick = useRef<{ key: string; client: Point; member: CoincidenceMember } | null>(null);
  const pendingPick = useRef<{ key: string; client: Point; member: CoincidenceMember; candidates: CoincidenceMember[]; repeated: boolean; dragged: boolean } | null>(null);
  const [inspect, setInspect] = useState<string | null>(null);
  const [layers, setLayers] = useState(layerDefaults), [mode, setMode] = useState<Mode>('Select');
  const [job, setJob] = useState<Job | null>(null);
  const [savedKey, setSavedKey] = useState('');
  const [checkedKey, setCheckedKey] = useState('');
  const [view, setView] = useState([650, 500, 3100, 1550]);
  const [gesture, setGesture] = useState<Gesture | null>(null);
  const gestureRef = useRef<Gesture | null>(null), svg = useRef<SVGSVGElement>(null), space = useRef(false);
  const [grid, setGrid] = useState(0), [nudge, setNudge] = useState(1);
  const [dx, setDx] = useState(0), [dy, setDy] = useState(0);
  const [spineFilter, setSpineFilter] = useState(''), [roomFilter, setRoomFilter] = useState(''), [typeFilter, setTypeFilter] = useState('all');
  const [connectionFilter, setConnectionFilter] = useState('all');
  const [settings, setSettings] = useState<Settings>({ minimum: 0, preferred: 5, maximum: 100 });
  const [report, setReport] = useState<Report | null>(null), [live, setLive] = useState<Report | null>(null);
  const [reportKey, setReportKey] = useState(''), [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Words>(['Loading the floor…', 'جارٍ تحميل الدور…']);
  const [compare, setCompare] = useState(true), [split, setSplit] = useState(false);
  const [routeStart, setRouteStart] = useState('B03-GF-G-35'), [routeEnd, setRouteEnd] = useState('B03-GF-G-01');
  const [routes, setRoutes] = useState<{ original: RouteResult; edited: RouteResult; key: string } | null>(null);
  const [accessible, setAccessible] = useState(false), [candidate, setCandidate] = useState('');
  const [savedRouteNotice, setSavedRouteNotice] = useState(false);
  const [showNearbyWalls, setShowNearbyWalls] = useState(true);
  const [connectionStart, setConnectionStart] = useState(''), [connectionEnd, setConnectionEnd] = useState('');
  const [connectionEvidence, setConnectionEvidence] = useState(''), [connectionNote, setConnectionNote] = useState('');
  const [drawPoints, setDrawPoints] = useState<Point[]>([]);
  const [maskPoints, setMaskPoints] = useState<Point[]>([]), [maskOperation, setMaskOperation] = useState<'add' | 'subtract'>('add');
  const [selectedMask, setSelectedMask] = useState('');
  const [editingMaskId, setEditingMaskId] = useState('');
  const [authorSource, setAuthorSource] = useState(''), [authorNote, setAuthorNote] = useState('');
  const [maskError, setMaskError] = useState<Words | null>(null);
  const [reviewFocus, setReviewFocus] = useState<'source' | 'note' | 'name' | null>(null);
  const [focusTransitionSetup, setFocusTransitionSetup] = useState(false);
  const authoringPanel = useRef<HTMLElement>(null), completedMaskPoints = useRef<Point[] | null>(null);
  const sourceOverridePanel = useRef<HTMLDetailsElement>(null), reviewDetails = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (!reviewFocus) return;
    const selector = reviewFocus === 'source' ? '[data-authoring-source]'
      : reviewFocus === 'note' ? 'textarea' : '[data-transition-name]';
    if (reviewFocus === 'source' && sourceOverridePanel.current) sourceOverridePanel.current.open = true;
    if (reviewFocus === 'note' && reviewDetails.current) reviewDetails.current.open = true;
    const field = authoringPanel.current?.querySelector<HTMLElement>(selector);
    field?.scrollIntoView?.({ block: 'nearest', behavior: 'instant' });
    field?.focus();
    setReviewFocus(null);
  }, [reviewFocus]);
  const [entryRoom, setEntryRoom] = useState('');
  const [transitionType, setTransitionType] = useState<'escalator' | 'elevator'>(floorId === '02' ? 'elevator' : 'escalator');
  const [transitionId, setTransitionId] = useState('');
  const [transitionName, setTransitionName] = useState('');
  const [transitionAccessibility, setTransitionAccessibility] = useState<'confirmed' | 'inaccessible' | 'unknown'>('unknown');
  const [transitionRestriction, setTransitionRestriction] = useState<'open' | 'closed' | 'unknown'>('unknown');
  const [transitionDirection, setTransitionDirection] = useState<'up' | 'down' | ''>('');
  const [bendPoints, setBendPoints] = useState<Point[] | null>(null);
  const [bendEdgeId, setBendEdgeId] = useState('');
  const upperFloor = floorId !== 'GF';
  const graphEditing = true;
  const frame = frames[cursor] || emptyFrame;
  const { spines, nodeMoves, deletedNodes, addedEdges } = frame;
  const nodeMerges = frame.nodeMerges || emptyFrame.nodeMerges;
  const authored = frame.authoring || emptyFrame.authoring;
  const unfinishedDrawing = maskPoints.length > 0 || bendPoints !== null;
  const sourceReferences = useMemo(() => session?.authoringSourceReferences || [...new Set(session?.spines.flatMap(spine => spine.sourceReferences) || [])], [session?.authoringSourceReferences, session?.spines]);
  const deletedNodeSet = new Set(deletedNodes);
  const draftKey = JSON.stringify({ spines, nodeMoves, deletedNodes, addedEdges, nodeMerges, authored, settings });
  const sourceChanged = session ? JSON.stringify(spines) !== JSON.stringify(session.spines) : false;
  const changed = sourceChanged || Object.keys(nodeMoves).length > 0 || deletedNodes.length > 0 || addedEdges.length > 0 || Object.keys(nodeMerges).length > 0 || Object.values(authored).some(value => Object.keys(value).length > 0);
  const editable = layers[1].visible && !layers[1].locked && layers[1].selectable;
  const editableIds = new Set(controls(spines).filter(c => editable).map(c => c.id));
  const delta: Point = gesture?.kind === 'move' ? [gesture.current[0] - gesture.start[0], gesture.current[1] - gesture.start[1]] : [0, 0];
  const rawEvidence = session?.evidence;
  // View/inspector changes and live drags must not rebuild the committed graph.
  const { baseGraph, currentGraph } = useMemo(() => {
    // Keep draft IDs and coordinates anchored to the loaded session, even after reconstruction.
    const baseGraph = session ? { ...session.graph, nodes: [...session.graph.nodes, ...authored.addedNodes] } : undefined;
    const positionedGraph = baseGraph && session ? moveGraphNodes(propagateSourceLinks(baseGraph, session.spines, spines, rawEvidence || []), nodeMoves) : baseGraph;
    return { baseGraph, currentGraph: positionedGraph ? mergeGraphNodes(positionedGraph, nodeMerges, false).graph : positionedGraph };
  }, [session, authored.addedNodes, spines, rawEvidence, nodeMoves, nodeMerges]);
  const movement = useMemo(() => gesture?.kind === 'move'
    ? translateSelection(spines, currentGraph, nodeMoves, gesture.selected, gesture.nodes, [gesture.current[0] - gesture.start[0], gesture.current[1] - gesture.start[1]], grid)
    : { spines, nodeMoves }, [spines, currentGraph, nodeMoves, gesture, grid]);
  const preview = movement.spines;
  const selected = controls(preview).filter(c => selection.has(c.id));
  const stats = selectionStats(selected);
  const { propagatedMoves, unmergedGraph, graph, evidence } = useMemo(() => {
    const deletedNodeSet = new Set(deletedNodes);
    const sourceGraph = baseGraph && session ? propagateSourceLinks(baseGraph, session.spines, preview, rawEvidence || []) : baseGraph;
    const propagatedMoves = baseGraph && sourceGraph ? Object.fromEntries(sourceGraph.nodes.filter(node => baseGraph.nodes.find(original => original.id === node.id)?.point.some((value, index) => value !== node.point[index])).map(node => [node.id, node.point])) : {};
    const movedGraph = sourceGraph ? moveGraphNodes(sourceGraph, { ...propagatedMoves, ...movement.nodeMoves }) : undefined;
    const unmergedGraph = movedGraph ? {
      ...movedGraph,
      nodes: movedGraph.nodes.filter(n => !deletedNodeSet.has(n.id)),
      edges: [
        ...movedGraph.edges.filter(e => !deletedNodeSet.has(e.from) && !deletedNodeSet.has(e.to)),
        ...addedEdges.flatMap(edge => {
          const from = movedGraph.nodes.find(n => n.id === edge.from), to = movedGraph.nodes.find(n => n.id === edge.to);
          return from && to && !deletedNodeSet.has(from.id) && !deletedNodeSet.has(to.id)
            ? [{ ...edge, geometry: [from.point, to.point], distance: Math.hypot(to.point[0] - from.point[0], to.point[1] - from.point[1]) }]
            : [];
        }),
      ],
    } : undefined;
    const merged = unmergedGraph ? mergeGraphNodes(unmergedGraph, Object.fromEntries(Object.entries(nodeMerges).filter(([from, to]) => !deletedNodeSet.has(from) && !deletedNodeSet.has(to))), false) : undefined;
    const graph = merged ? applyEdgeGeometryEdits(merged.graph, anchoredEdgeGeometryEdits(merged.graph, authored.edgeGeometryEdits)) : undefined;
    const evidence = merged ? mergeSourceLinks(rawEvidence || [], merged.edgeIds) : rawEvidence;
    return { propagatedMoves, unmergedGraph, graph, evidence };
  }, [baseGraph, session, preview, rawEvidence, movement.nodeMoves, deletedNodes, addedEdges, nodeMerges, authored.edgeGeometryEdits]);
  const draftFloor = session ? applyRoomEntryBindings(session.floor, authored.roomEntryBindings) : undefined;
  const pendingNodeIds = new Set(authored.addedNodes.map(node => node.id));
  const transitionOptions = session?.transitionCandidates?.filter(candidate => candidate.type === transitionType) ?? [];
  const selectedTransition = transitionOptions.find(candidate => candidate.transitionId === transitionId);
  const isGraphCurrent = !changed || (reportKey === draftKey && !!report?.graph);
  const edge = graph?.edges.find(e => e.id === inspect), node = graph?.nodes.find(n => n.id === inspect);
  const edgeEvidence = evidence?.find(e => e.edgeId === inspect);
  const visibleControls = controls(preview).filter(c => (!spineFilter || c.spine === spineFilter) && (typeFilter === 'all' || typeFilter === 'control') && (!roomFilter || evidence?.some(e => e.sourceSpineIds.includes(preview.find(s => s.id === c.spine)!.index) && graph?.edges.some(g => g.id === e.edgeId && [g.from, g.to].some(id => graph.nodes.find(n => n.id === id)?.roomId === roomFilter)))));
  const selectedIds = new Set(visibleControls.filter(control => selection.has(control.id) && editableIds.has(control.id)).map(control => control.id));
  const filteredNodes = graph?.nodes.filter(n => (!roomFilter || n.roomId === roomFilter)
    && (!spineFilter || evidence?.some(item => item.sourceSpineIds.includes(spines.find(s => s.id === spineFilter)!.index) && graph.edges.some(edge => edge.id === item.edgeId && (edge.from === n.id || edge.to === n.id))))
    && (typeFilter === 'all' || typeFilter === 'graph' || typeFilter === 'room' && !!n.roomId || typeFilter === 'junction' && n.type === 'junction' && !n.roomId || typeFilter === 'candidate-entry' && n.type === 'entrance' && (pendingNodeIds.has(n.id) || 'adminReview' in n) || typeFilter === 'transition' && (n.type === 'escalator' || n.type === 'elevator'))
    && (connectionFilter === 'all' || graph.edges.some(e => e.from === n.id || e.to === n.id) === (connectionFilter === 'connected')));
  const visibleHandles = [
    ...(layers[1].visible ? visibleControls.map(c => ({ id: c.id, kind: 'source' as const, point: c.point })) : []),
    ...(filteredNodes || []).filter(n => (n.roomId ? layers[0].visible : layers[2].visible)).map(n => ({ id: n.id, kind: 'graph' as const, point: n.point })),
  ];
  const editableNodeIds = new Set((filteredNodes || []).filter(node => {
    const layer = node.roomId ? layers[0] : layers[2];
    return layer.visible && layer.selectable && !layer.locked && !deletedNodeSet.has(node.id);
  }).map(node => node.id));
  const selectedNodeIds = new Set([...nodeSelection].filter(id => editableNodeIds.has(id)));
  const pickableHandles = visibleHandles.map(handle => ({ ...handle, visible: true, locked: false,
    selectable: (handle.kind === 'source' ? editableIds : editableNodeIds).has(handle.id) }));

  useEffect(() => {
    const controller = new AbortController();
    setSession(null); setFrames([]); setCursor(0); setSelection(new Set()); setNodeSelection(new Set());
    setInspect(null); setReport(null); setLive(null); setReportKey(''); setRoutes(null);
    setCandidate(''); setSavedRouteNotice(false); setJob(null); setSavedKey(''); setCheckedKey(''); setDrawPoints([]); setMaskPoints([]); setSelectedMask(''); setAuthorSource(''); setAuthorNote(''); setBendPoints(null); setBendEdgeId(''); setMode('Select'); lastPick.current = null; pendingPick.current = null;
    say('Loading the floor…', 'جارٍ تحميل الدور…');
    fetch(`/api/admin/navigation?floorId=${floorId}`, { signal: controller.signal }).then(async response => { const data = await response.json(); if (!response.ok) throw new Error(data.error); return sessionFromResponse(data, floorId); }).then(data => {
      if (controller.signal.aborted) return;
      const floorDrawingReference = data.floor.floor.mapAsset.replace(/^\//, '');
      setSession(data); setFrames([{ spines: data.spines, nodeMoves: {}, deletedNodes: [], addedEdges: [], label: 'As opened¦كما فُتح' }]); setView(data.floor.floor.viewBox);
      setAuthorSource(data.authoringSourceReferences?.includes(floorDrawingReference) ? floorDrawingReference : '');
      setRouteStart(data.floor.rooms[0]?.id || '');
      setRouteEnd(data.floor.rooms[1]?.id || data.floor.rooms[0]?.id || '');
      setEntryRoom(data.floor.rooms[0]?.id || '');
      say('Ready. Press a path or a point on the map, or choose a job.', 'جاهز. اضغط على مسار أو نقطة في الخريطة، أو اختر مهمة.');
    }).catch(error => { if (!controller.signal.aborted) say(String(error), String(error)); });
    return () => controller.abort();
  }, [floorId]);

  const unsaved = changed && draftKey !== savedKey || unfinishedDrawing;
  useLeaveGuard(unsaved);
  function commit(next: Spine[], label: string, nextNodeMoves = nodeMoves, nextDeletedNodes = deletedNodes, nextAddedEdges = addedEdges, nextNodeMerges = nodeMerges, nextAuthoring = authored) {
    if (busy || JSON.stringify(next) === JSON.stringify(spines) && JSON.stringify(nextNodeMoves) === JSON.stringify(nodeMoves) && JSON.stringify(nextDeletedNodes) === JSON.stringify(deletedNodes) && JSON.stringify(nextAddedEdges) === JSON.stringify(addedEdges) && JSON.stringify(nextNodeMerges) === JSON.stringify(nodeMerges) && JSON.stringify(nextAuthoring) === JSON.stringify(authored)) return;
    setFrames([...frames.slice(0, cursor + 1), { spines: next, nodeMoves: nextNodeMoves, deletedNodes: nextDeletedNodes, addedEdges: nextAddedEdges, nodeMerges: nextNodeMerges, authoring: nextAuthoring, label }]); setCursor(cursor + 1);
  }
  function commitAuthoring(next: AuthoringEdits, label: string) { commit(spines, label, nodeMoves, deletedNodes, addedEdges, nodeMerges, next); }
  function move(x: number, y: number) {
    const next = translateSelection(spines, currentGraph, nodeMoves, selectedIds, selectedNodeIds, [x, y], grid);
    commit(next.spines, `Moved ${selectedIds.size + selectedNodeIds.size} (${x}, ${y})¦تحريك ${selectedIds.size + selectedNodeIds.size} (${x}, ${y})`, next.nodeMoves);
  }
  const moveSelectedNodes = move;
  function remove() {
    if (busy) return;
    const endpoints = controls(spines).filter(c => selectedIds.has(c.id) && (c.index === 0 || c.index === spines.find(s => s.id === c.spine)!.coordinates.length - 1));
    const removedIds = new Set([...selectedNodeIds, ...Object.keys(nodeMerges).filter(id => selectedNodeIds.has(nodeMerges[id]))]);
    const nextDeleted = graphEditing ? [...new Set([...deletedNodes, ...removedIds])] : deletedNodes;
    const nextAddedEdges = addedEdges.filter(edge => !nextDeleted.includes(edge.from) && !nextDeleted.includes(edge.to));
    const removedEdgeIds = new Set(graph?.edges.filter(edge => removedIds.has(edge.from) || removedIds.has(edge.to)).map(edge => edge.id));
    const nextAuthoring = { ...authored,
      addedNodes: authored.addedNodes.filter(node => !removedIds.has(node.id)),
      roomEntryBindings: authored.roomEntryBindings.filter(binding => !removedIds.has(binding.nodeId)),
      edgeGeometryEdits: Object.fromEntries(Object.entries(authored.edgeGeometryEdits).filter(([id]) => !removedEdgeIds.has(id))),
    };
    const parts = [selectedIds.size ? `${selectedIds.size} source controls` : '', selectedNodeIds.size ? `${selectedNodeIds.size} graph nodes` : ''].filter(Boolean);
    const pendingIds = new Set(authored.addedNodes.map(node => node.id));
    commit(deleteControls(spines, selectedIds), `Removed ${selectedIds.size + selectedNodeIds.size}¦حذف ${selectedIds.size + selectedNodeIds.size}`, Object.fromEntries(Object.entries(nodeMoves).filter(([id]) => !pendingIds.has(id) || !removedIds.has(id))), nextDeleted.filter(id => !pendingIds.has(id)), nextAddedEdges, Object.fromEntries(Object.entries(nodeMerges).filter(([id, to]) => !removedIds.has(id) && !removedIds.has(to))), nextAuthoring);
    setSelection(new Set()); setNodeSelection(new Set()); setInspect(null);
    if (endpoints.length) say(`Source endpoints retained: ${endpoints.map(c => c.id).join(', ')}. The ends of a line can move but cannot be removed; only the other chosen handles and points were removed.`, `بقيت أطراف الخط: ${endpoints.map(c => c.id).join(', ')}. يمكن تحريك الأطراف ولا يمكن حذفها؛ حُذفت المقابض والنقاط الأخرى المختارة فقط.`);
  }
  function cancelDrawing() { setMaskPoints([]); setMaskError(null); setEditingMaskId(''); setBendPoints(null); setBendEdgeId(''); setMode('Select'); }
  function chooseTool(tool: Mode) {
    if (unfinishedDrawing) { say('Finish or cancel the drawing first.', 'أنهِ الرسم أو ألغِه أولًا.'); return; }
    cancelDrawing(); setMode(tool);
    if (tool === 'Draw walkable mask') setLayers(current => current.map((layer, index) => index === 6 ? { ...layer, visible: true } : layer));
    if (tool === 'Add transition landing') setLayers(current => current.map((layer, index) => index === 6 ? { ...layer, visible: true } : layer));
  }
  function undo() { if (!busy) { cancelDrawing(); setCursor(Math.max(0, cursor - 1)); setSelection(new Set()); setNodeSelection(new Set()); setInspect(null); } }
  function redo() { if (!busy) { cancelDrawing(); setCursor(Math.min(frames.length - 1, cursor + 1)); setSelection(new Set()); setNodeSelection(new Set()); setInspect(null); } }
  function selectAll() { setSelection(new Set(visibleControls.filter(c => editableIds.has(c.id)).map(c => c.id))); setNodeSelection(new Set(editableNodeIds)); setInspect(null); }
  function chooseHandle(member: CoincidenceMember, additive = false, replace?: CoincidenceMember) {
    if (busy || !(member.kind === 'source' ? editableIds : editableNodeIds).has(member.id)) return;
    const next = selectHandle(selectedIds, selectedNodeIds, member, additive, replace);
    setSelection(next.sources); setNodeSelection(next.nodes); setInspect(member.kind === 'graph' ? member.id : null);
    const on = (member.kind === 'source' ? next.sources : next.nodes).has(member.id);
    say(`${member.kind === 'source' ? 'Line handle' : 'Point'} ${on ? 'chosen' : 'no longer chosen'}. Drag it or use the arrow keys. Press again to reach a point underneath; Shift or Ctrl adds more.`, `${member.kind === 'source' ? 'مقبض الخط' : 'النقطة'} ${on ? 'مختارة' : 'لم تعد مختارة'}. اسحبها أو استخدم مفاتيح الأسهم. اضغط مرة أخرى للوصول إلى نقطة تحتها؛ Shift أو Ctrl لإضافة المزيد.`);
    return next;
  }
  function beginHandleGesture(event: ReactPointerEvent<SVGElement>, id: string, kind: 'source' | 'graph', point: Point) {
    if (!(kind === 'source' ? editableIds : editableNodeIds).has(id)) return;
    const additive = event.shiftKey || event.ctrlKey || event.metaKey || mode === 'Multi-select';
    const result = chooseHandle({ id, kind, point }, additive);
    if (!result) return;
    const { sources, nodes } = result;
    if (additive) return;
    const next: Gesture = { kind: 'move', start: point, current: point, path: [point], selected: sources, nodes, view, additive };
    gestureRef.current = next; setGesture(next);
    svg.current?.setPointerCapture(event.pointerId);
  }
  function handleKey(event: ReactKeyboardEvent<SVGCircleElement>, member: CoincidenceMember) {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault(); event.stopPropagation();
    lastPick.current = null;
    chooseHandle(member, event.shiftKey || event.ctrlKey || event.metaKey || mode === 'Multi-select');
  }
  async function run(action: 'reconstruct' | 'preview' | 'draft' | 'save' | 'candidate') {
    if (!session || busy) return;
    if (bendPoints !== null) { say('Finish or cancel the drawing before checking or saving.', 'أنهِ الرسم أو ألغِه قبل الفحص أو الحفظ.'); return; }
    const requestAuthoring = mode === 'Draw walkable mask' || maskPoints.length ? finishMask() : authored;
    if (!requestAuthoring) return;
    const requestKey = JSON.stringify({ spines, nodeMoves, deletedNodes, addedEdges, nodeMerges, authored: requestAuthoring, settings });
    setBusy(true); if (action === 'preview') say('Checking the change…', 'جارٍ فحص التغيير…'); else if (action === 'draft') say('Saving for later…', 'جارٍ الحفظ…'); else say('Publishing and checking…', 'جارٍ النشر والفحص…');
    try {
      const mergeMoves = Object.fromEntries(Object.entries(nodeMerges).flatMap(([id, target]) => {
        const point = graph?.nodes.find(node => node.id === target)?.point;
        return point ? [[id, point]] : [];
      }));
      const pendingIds = new Set(requestAuthoring.addedNodes.map(node => node.id));
      const existingMoves = Object.fromEntries(Object.entries({ ...nodeMoves, ...mergeMoves }).filter(([id]) => !pendingIds.has(id)));
      const response = await api(floorId, action, { revision: session.revision, spines, ...graphEditPayload(existingMoves, Object.fromEntries(Object.entries(propagatedMoves).filter(([id]) => !pendingIds.has(id)))), deletedNodes, addedEdges, nodeMerges, ...authoringPayload(requestAuthoring, nodeMoves), edgeGeometryEdits: unmergedGraph ? anchoredEdgeGeometryEdits(unmergedGraph, requestAuthoring.edgeGeometryEdits) : requestAuthoring.edgeGeometryEdits, settings });
      const result: Report = {
        ...response,
        valid: response.valid ?? !!response.saved,
        diagnostics: (response.diagnostics || []).map((diagnostic: Partial<Report['diagnostics'][number]> & { kind?: string; count?: number }) => ({
          ...diagnostic,
          id: diagnostic.id || diagnostic.kind || `floor-${floorId}-preview`,
          changed: diagnostic.changed ?? (diagnostic.count || 0) > 0,
          state: diagnostic.state || 'unchecked',
          wallClearance: diagnostic.wallClearance ?? null,
          walkableBoundaryClearance: diagnostic.walkableBoundaryClearance ?? null,
          nearbyWallIndices: diagnostic.nearbyWallIndices || [],
          tests: diagnostic.tests || null,
        })),
        changes: response.changes || [],
        errors: response.errors || [],
      };
      setReport(result); setReportKey(requestKey);
      if (action !== 'draft') { setLive(result); setCheckedKey(requestKey); }
      const rejected = result.diagnostics.filter(d => d.changed && d.tests && !d.tests.safe).map(d => d.id);
      const failures = (result.errors?.[0] as { validationFailures?: string[] } | undefined)?.validationFailures;
      const lost = result.lostRoomPairs?.length || 0;
      const detail = (ar: boolean) => [
        rejected.length ? `${ar ? 'ملاحظات على الخطوط' : 'Lines with findings'}: ${rejected.join(', ')}` : '',
        result.unattachedSupportedRooms?.length ? `${ar ? 'غرف فقدت طريقها' : 'Rooms that lost their way in'}: ${result.unattachedSupportedRooms.join(', ')}` : '',
        result.requiredRouteFailures?.length ? `${ar ? 'طرق مطلوبة انقطعت' : 'Required routes broken'}: ${result.requiredRouteFailures.map(pair => pair.join(' ↔ ')).join(', ')}` : '',
        failures?.length ? `${ar ? 'ملاحظات على المسارات' : 'Findings on the paths'}: ${failures.join(', ')}` : '',
      ].filter(Boolean).join('. ');
      if (action === 'draft' && (result.candidate || result.saved)) setSavedKey(requestKey);
      if (result.saved) say(`Published. Visitors now use these paths on floor ${floorId}. Checks are shown for information only. A backup was made.`, `تم النشر. يستخدم الزوار الآن هذه المسارات في الدور ${floorId}. الفحوص للعلم فقط. حُفظت نسخة احتياطية.`);
      else if (action === 'draft' && result.candidate) say(`Saved for later as ${result.candidate}. Nothing was checked, and visitors see no change.`, `حُفظ لوقت لاحق باسم ${result.candidate}. لم يُفحص شيء، ولا يرى الزوار أي تغيير.`);
      else if (action === 'preview' && result.previewError) say(`The check stopped at a safety check: ${result.previewError} Your line stays on the map. The saved draft is unchanged; change it again or open a saved draft.`, `توقف الفحص عند فحص أمان: ${result.previewError} يبقى خطك على الخريطة. المسودة المحفوظة لم تتغير؛ عدّل مرة أخرى أو افتح مسودة محفوظة.`);
      else if (action === 'preview') say(`Checked. Nothing is saved or published; checks are for information only. ${detail(false) || 'Try a walk between two rooms.'}`, `تم الفحص. لم يُحفظ أو يُنشر شيء؛ الفحوص للعلم فقط. ${detail(true) || 'جرّب المشي بين غرفتين.'}`);
      else if (result.valid) say('Paths rebuilt; read the report.', 'أُعيد بناء المسارات؛ اقرأ التقرير.');
      else say(`Rebuilt with findings; you can still look at the changed paths. ${detail(false) || 'Read the report.'}${lost ? ` ${lost} other room connections changed; see the report.` : ''}`, `أُعيد البناء مع ملاحظات؛ يمكنك مراجعة المسارات المعدلة. ${detail(true) || 'اقرأ التقرير.'}${lost ? ` تغيّر ${lost} من الاتصالات الأخرى بين الغرف؛ راجع التقرير.` : ''}`);
      if (result.candidate) setSession(s => s ? { ...s, candidates: [...new Set([...s.candidates, result.candidate!])] } : s);
      if (result.saved && result.graph && result.revision) {
        if (typeof BroadcastChannel !== 'undefined') {
          const channel = new BroadcastChannel('wayfinding-navigation-publication');
          channel.postMessage({ floorId });
          channel.close();
        }
        // The saved graph already contains the complete authored overlay.
        setFrames([{ spines, nodeMoves: {}, deletedNodes: [], addedEdges: [], nodeMerges: {}, authoring: emptyAuthoringEdits(), label: 'As published¦كما نُشر' }]);
        setCursor(0);
        setSelection(new Set());
        setNodeSelection(new Set());
        setSession(s => s ? { ...s, revision: result.revision!, spines, floor: result.floor || draftFloor || s.floor, graph: result.graph!, runtimeGraph: result.runtimeGraph || result.graph!, evidence: response.sourceLinks || result.report?.edgeEvidence || evidence || s.evidence, config: response.config || exportConfig(s, spines) } : s);
        cancelDrawing(); setSelectedMask(''); setInspect(null);
        setSavedRouteNotice(true);
      }
      return result;
    } catch (error) { say(String(error), String(error)); }
    finally { setBusy(false); }
  }
  async function testRoute(editedGraph?: NavigationGraph) {
    if (!session) return;
    const rebuilt = editedGraph || (reportKey === draftKey ? report?.graph : undefined) || graph;
    if (!rebuilt) return;
    const routeFloor = reportKey === draftKey && report?.floor ? report.floor : draftFloor || session.floor;
    const start = routeFloor.rooms.find(r => r.id === routeStart)?.doorNodeId || null;
    const end = routeFloor.rooms.find(r => r.id === routeEnd)?.doorNodeId || null;
    // Both the displayed overlay and worker preview already include aliases.
    // Applying them twice references nodes that no longer exist after a merge.
    const simulationGraph = rebuilt;
    setRoutes({
      original: findRoute(session.runtimeGraph, session.floor.rooms.find(r => r.id === routeStart)?.doorNodeId || null, session.floor.rooms.find(r => r.id === routeEnd)?.doorNodeId || null, { accessibleOnly: accessible }),
      edited: findRoute({ ...simulationGraph, walls: [], navigableAreas: [] }, start, end, { accessibleOnly: accessible }),
      key: draftKey,
    });
  }
  async function saveReview() {
    // Source edits and graph moves/deletions share the immediate save action.
    await run('save');
  }
  function mergeSelectedNodes() {
    if (!graph || selectedNodeIds.size < 2 || busy) return;
    const [survivor, ...removed] = [...selectedNodeIds].sort();
    const aliases = Object.fromEntries(removed.map(id => [id, survivor]));
    try {
      mergeGraphNodes(graph, aliases, true, new Set(session?.mergeProtectedNodeIds || []));
      const combined = { ...nodeMerges, ...aliases };
      for (const id of Object.keys(combined)) while (combined[combined[id]]) combined[id] = combined[combined[id]];
      commit(spines, `Merged ${selectedNodeIds.size} points¦دمج ${selectedNodeIds.size} نقاط`, nodeMoves, deletedNodes, addedEdges, combined);
      setSelection(new Set()); setNodeSelection(new Set([survivor])); setInspect(survivor);
      say('Points merged. Their paths and drawing sources are kept. Undo separates them again.', 'تم دمج النقاط مع الاحتفاظ بمساراتها ومصادرها. التراجع يفصلها مرة أخرى.');
    } catch (error) { say(String(error instanceof Error ? error.message : error), String(error instanceof Error ? error.message : error)); }
  }
  function connectSelectedNodes() {
    if (!graph || selectedNodeIds.size !== 2 || busy) return;
    const [from, to] = [...selectedNodeIds].sort();
    if (graph.edges.some(edge => edge.from === from && edge.to === to || edge.from === to && edge.to === from)
      || addedEdges.some(edge => edge.from === from && edge.to === to || edge.from === to && edge.to === from)) {
      say('These points are already joined.', 'هاتان النقطتان متصلتان بالفعل.');
      return;
    }
    const a = graph.nodes.find(n => n.id === from), b = graph.nodes.find(n => n.id === to);
    if (!a || !b || a.floorId !== floorId || b.floorId !== floorId || from === to) {
      say('Choose two different points on this floor.', 'اختر نقطتين مختلفتين في هذا الدور.');
      return;
    }
    const distance = Math.hypot(b.point[0] - a.point[0], b.point[1] - a.point[1]);
    if (!Number.isFinite(distance) || distance <= 0) {
      say('Two points in the same spot cannot be joined.', 'لا يمكن وصل نقطتين في المكان نفسه.');
      return;
    }
    const edge: AddedGraphEdge = {
      id: `B03-${floorId}-admin-${crypto.randomUUID().replaceAll('-', '')}`,
      from, to, floorId, pathType: 'corridor', distance, distanceUnit: 'map-unit',
      accessibility: 'unknown', restriction: 'unknown', status: 'candidate',
      bidirectional: true, geometry: [a.point, b.point],
    };
    commit(spines, 'Joined two points¦وصل نقطتين', nodeMoves, deletedNodes, [...addedEdges, edge]);
    setNodeSelection(new Set());
    setSelection(new Set());
    setMode('Select');
    setInspect(edge.id);
    say('New path added. It is saved only if its straight line is inside the area people can walk in and does not touch a wall. Accessibility remains unknown.', 'أُضيف مسار جديد. لن يُحفظ إلا إذا كان خطه المستقيم داخل منطقة المشي ولا يلمس جدارًا. إمكانية الوصول غير مؤكدة.');
  }
  function reviewReady(defaultNote?: string) {
    if (!sourceReferences.includes(authorSource)) {
      setReviewFocus('source');
      say('Choose the drawing or source evidence for this change.', 'اختر الرسم أو المصدر الذي يدعم هذا التغيير.');
      return null;
    }
    if (!authorNote.trim() || authorNote.trim().length > 2000) {
      if (!authorNote.trim() && defaultNote) return defaultNote;
      setReviewFocus('note');
      say('Write a short review note for this change.', 'اكتب ملاحظة مراجعة قصيرة لهذا التغيير.');
      return null;
    }
    return authorNote.trim();
  }
  function beginTransitionPlacement() {
    if (!sourceReferences.includes(authorSource) && !reviewReady()) return;
    if (!selectedTransition && !transitionName.trim()) {
      setReviewFocus('name');
      say('Name this escalator or lift before placing it.', 'سمِّ السلم المتحرك أو المصعد قبل وضعه.');
      return;
    }
    if (transitionType === 'escalator' && !transitionDirection && !selectedTransition) {
      say('Choose whether this escalator goes up or down before placing it.', 'اختر هل السلم صاعد أم نازل قبل وضعه.');
      return;
    }
    if (!authorNote.trim()) {
      setAuthorNote('Position selected in the admin editor; physical access and step-free suitability are unverified.');
    }
    chooseTool('Add transition landing');
  }
  function createNode(point: Point) {
    if (mode === 'Add transition landing' && !inSupportedWalkableArea(point, graph?.navigableAreas ?? [])) {
      say('Place it inside the green area people can walk in. Do not draw a new area to make this one bigger.', 'ضعه داخل منطقة المشي الخضراء. لا ترسم منطقة جديدة لتوسيعها.');
      return;
    }
    const note = reviewReady(mode === 'Add junction' ? 'Candidate junction placed on the selected floor drawing.' : undefined);
    if (!note || !point.every(Number.isFinite)) return;
    if (mode === 'Add transition landing' && !selectedTransition && !transitionName.trim()) {
      setReviewFocus('name');
      say('Name this escalator or lift before placing it.', 'سمِّ السلم المتحرك أو المصعد قبل وضعه.');
      return;
    }
    const roomId = mode === 'Add room entry' ? entryRoom : undefined;
    if (mode === 'Add room entry' && !session?.floor.rooms.some(room => room.id === roomId)) { say('Choose the room for this entrance first.', 'اختر غرفة هذا المدخل أولًا.'); return; }
    const created = mode === 'Add transition landing'
      ? {
          ...createCandidateNode(floorId, point, 'junction', undefined, authorSource, note),
          type: transitionType,
          transitionId: selectedTransition?.transitionId || `B03-transition-${crypto.randomUUID().replaceAll('-', '')}`,
          transitionName: selectedTransition?.transitionName || transitionName.trim(),
          transitionAccessibility: selectedTransition?.transitionAccessibility || transitionAccessibility,
          transitionRestriction: selectedTransition?.transitionRestriction || transitionRestriction,
          ...(transitionType === 'escalator' && transitionDirection ? { transitionDirection } : {}),
        }
      : createCandidateNode(floorId, point, roomId ? 'entrance' : 'junction', roomId, authorSource, note);
    const binding = roomId ? { roomId, nodeId: created.id, sourceReference: authorSource, note } : null;
    commitAuthoring({ ...authored, addedNodes: [...authored.addedNodes, created], roomEntryBindings: binding ? [...authored.roomEntryBindings.filter(item => item.roomId !== roomId), binding] : authored.roomEntryBindings }, roomId ? 'Added a room entrance¦إضافة مدخل غرفة' : 'Added a point¦إضافة نقطة');
    setTypeFilter('graph'); setRoomFilter(''); setSpineFilter(''); setConnectionFilter('all');
    setLayers(current => current.map((layer, index) => index === (roomId ? 0 : 2) ? { ...layer, visible: true, locked: false, selectable: true } : layer));
    setSelection(new Set()); setNodeSelection(new Set([created.id])); setInspect(created.id);
    setMode(mode === 'Add transition landing' ? 'Multi-select' : 'Select');
    if (mode === 'Add transition landing') say('Placed. Now press a nearby point on a path, then Join them. Publish this floor before adding the matching one on the other floor.', 'تم الوضع. اضغط على نقطة قريبة على مسار ثم صِلهما. انشر هذا الدور قبل إضافة المقابل له في الدور الآخر.');
    else if (roomId) say('Room entrance placed. Choose it and a point on a path, then Join them before saving. Accessibility remains unknown.', 'وُضع مدخل الغرفة. اختره مع نقطة على مسار ثم صِلهما قبل الحفظ. إمكانية الوصول غير مؤكدة.');
    else say('Point placed. Choose it and another point to join them; nothing is joined by itself and access is not claimed.', 'وُضعت النقطة. اخترها مع نقطة أخرى لوصلهما؛ لا يُوصل شيء تلقائيًا.');
  }
  function finishMask(): AuthoringEdits | null {
    if (busy || mode !== 'Draw walkable mask' || completedMaskPoints.current === maskPoints) return null;
    const fail = (error: Words, field?: 'source' | 'note') => {
      setMaskError(error); setMessage(error);
      if (field) { setReviewFocus(field); }
      return null;
    };
    const polygon = maskPoints.filter((point, index) => !index || point[0] !== maskPoints[index - 1][0] || point[1] !== maskPoints[index - 1][1]);
    if (polygon.length > 1 && polygon[0][0] === polygon.at(-1)![0] && polygon[0][1] === polygon.at(-1)![1]) polygon.pop();
    if (polygon.length < 3 || polygon.length > 256 || !polygon.every(point => point.every(Number.isFinite))) return fail(words('An area needs 3 to 256 corners.', 'تحتاج المنطقة من 3 إلى 256 ركنًا.'));
    const area = polygon.reduce((sum, point, i) => { const next = polygon[(i + 1) % polygon.length]; return sum + point[0] * next[1] - next[0] * point[1]; }, 0);
    if (Math.abs(area) < 1e-9) return fail(words('The corners must close around some space.', 'يجب أن تحيط الأركان بمساحة.'));
    if (!sourceReferences.includes(authorSource)) return fail(words('Choose the drawing source evidence for this area.', 'اختر مصدر الرسم لهذه المنطقة.'), 'source');
    if (!authorNote.trim() || authorNote.trim().length > 2000) return fail(words('Write a review note (1-2000 characters) for this area.', 'اكتب ملاحظة مراجعة (1-2000 حرف) لهذه المنطقة.'), 'note');
    const mask: NavigableAreaEdit = { id: editingMaskId || `B03-${floorId}-mask-${crypto.randomUUID().replaceAll('-', '')}`, operation: maskOperation, polygon: polygon.map(point => [...point] as Point), sourceReference: authorSource, note: authorNote.trim() };
    const next = { ...authored, navigableAreaEdits: editingMaskId ? authored.navigableAreaEdits.map(item => item.id === editingMaskId ? mask : item) : [...authored.navigableAreaEdits, mask] };
    completedMaskPoints.current = maskPoints;
    commitAuthoring(next, maskOperation === 'add' ? 'Added walking area¦إضافة منطقة مشي' : 'Cut walking area¦اقتطاع منطقة مشي');
    setSelectedMask(mask.id); cancelDrawing();
    say('Area added to your change, still to be reviewed. Check the change to test it; walls, rooms and voids stay protected.', 'أُضيفت المنطقة إلى تغييرك وما زالت تحتاج مراجعة. افحص التغيير لاختبارها؛ تبقى الجدران والغرف والفراغات محمية.');
    return next;
  }
  function beginBends() {
    if (!edge || busy) return;
    if (unfinishedDrawing) { say('Finish or cancel the drawing first.', 'أنهِ الرسم أو ألغِه أولًا.'); return; }
    if (addedEdges.some(item => item.id === edge.id)) { say('This new path is straight. Publish and reload before changing its bends.', 'هذا المسار الجديد مستقيم. انشر ثم أعد التحميل قبل تعديل انحناءاته.'); return; }
    const previous = authored.edgeGeometryEdits[edge.id];
    if (previous) { setAuthorSource(previous.sourceReference); setAuthorNote(previous.note); }
    setBendEdgeId(edge.id); setBendPoints(edge.geometry.map(point => [...point] as Point)); setMode('Edit edge bends');
    say('Press the map to add a bend. The two ends stay on their points. Then press Finish or Cancel.', 'اضغط على الخريطة لإضافة انحناءة. يبقى الطرفان على نقطتيهما. ثم اضغط إنهاء أو إلغاء.');
  }
  function finishBends() {
    const note = reviewReady('Candidate edge bends adjusted against the selected floor drawing.');
    if (!note) return;
    const owner = graph?.edges.find(item => item.id === bendEdgeId);
    if (!owner || !bendPoints || !bendPoints.every(point => point.every(Number.isFinite))) { say('Choose a path and give each bend a number.', 'اختر مسارًا وأدخل رقمًا لكل انحناءة.'); return; }
    const geometry = [owner.geometry[0], ...bendPoints.slice(1, -1), owner.geometry.at(-1)!];
    if (geometry.some((point, i) => i > 0 && point[0] === geometry[i - 1][0] && point[1] === geometry[i - 1][1])) { say('Two bends next to each other cannot be in the same spot.', 'لا يمكن أن تكون انحناءتان متتاليتان في المكان نفسه.'); return; }
    commitAuthoring({ ...authored, edgeGeometryEdits: { ...authored.edgeGeometryEdits, [owner.id]: { geometry, sourceReference: authorSource, note } } }, 'Changed bends¦تعديل الانحناءات');
    cancelDrawing(); say('Bends changed. The ends stay on their points; checking tests the walking area and walls. Accessibility remains unknown.', 'تغيرت الانحناءات. يبقى الطرفان على نقطتيهما؛ الفحص يختبر منطقة المشي والجدران. إمكانية الوصول غير مؤكدة.');
  }
  function bindSelectedEntry() {
    if (!node || !entryRoom || !reviewReady()) return;
    if ((node.type !== 'entrance' && node.type !== 'door') || node.status !== 'candidate' || (!pendingNodeIds.has(node.id) && !('adminReview' in node)) || node.roomId && node.roomId !== entryRoom) { say('Choose an entrance placed here for this room, not an ordinary point or another room\'s entrance.', 'اختر مدخلًا وضعته هنا لهذه الغرفة، لا نقطة عادية ولا مدخل غرفة أخرى.'); return; }
    commitAuthoring({ ...authored, roomEntryBindings: [...authored.roomEntryBindings.filter(binding => binding.roomId !== entryRoom), { roomId: entryRoom, nodeId: node.id, sourceReference: authorSource, note: authorNote.trim() }] }, 'Linked entrance to room¦ربط مدخل بغرفة');
    say('Entrance linked to the room. It must be joined to a path; physical and wheelchair access remain unconfirmed.', 'رُبط المدخل بالغرفة. يجب وصله بمسار؛ الدخول الفعلي ودخول الكراسي المتحركة غير مؤكدين.');
  }
  const shortcuts = useRef<(e: KeyboardEvent) => void>(() => {});
  shortcuts.current = event => {
    if (document.querySelector('[aria-modal=true]')) return; // the preview or the leave question is in front
    if ((event.target as HTMLElement)?.closest?.('input,select,textarea,button,summary,a,[role=alertdialog]') && !((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's')) return;
    if (document.querySelector('[role=alertdialog]')) return;
    if (event.key === 'Enter' && mode === 'Draw walkable mask') { event.preventDefault(); if (!busy) finishMask(); return; }
    if (event.code === 'Space') { event.preventDefault(); space.current = true; }
    const ctrl = event.ctrlKey || event.metaKey;
    if (ctrl && ['z', 'y', 'a', 's'].includes(event.key.toLowerCase())) {
      event.preventDefault();
      if (event.key.toLowerCase() === 'z') event.shiftKey ? redo() : undo();
      if (event.key.toLowerCase() === 'y') redo();
      if (event.key.toLowerCase() === 'a') selectAll();
      if (event.key.toLowerCase() === 's') { if (changed || maskPoints.length) void run('draft'); }
    }
    if (event.key === 'Escape') { cancelDrawing(); setSelection(new Set()); setNodeSelection(new Set()); setInspect(null); gestureRef.current = null; pendingPick.current = null; lastPick.current = null; setGesture(null); }
    if (event.key === 'Delete') { event.preventDefault(); remove(); }
    const arrows: Record<string, Point> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
    if (arrows[event.key]) { event.preventDefault(); const [x, y] = arrows[event.key]; move(x * (event.shiftKey ? 10 : nudge), y * (event.shiftKey ? 10 : nudge)); }
  };
  useEffect(() => {
    const down = (event: KeyboardEvent) => shortcuts.current(event);
    const up = (event: KeyboardEvent) => { if (event.code === 'Space') space.current = false; };
    const blur = () => { space.current = false; gestureRef.current = null; pendingPick.current = null; lastPick.current = null; setGesture(null); };
    window.addEventListener('keydown', down); window.addEventListener('keyup', up); window.addEventListener('blur', blur);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', blur); };
  }, []);

  function position(event: { clientX: number; clientY: number }): Point {
    const matrix = svg.current?.getScreenCTM();
    if (!matrix) return [0, 0];
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    return [point.x, point.y];
  }
  function startGesture(event: ReactPointerEvent<SVGSVGElement>) {
    if (busy || event.button !== 0 && event.button !== 1) return;
    svg.current?.focus();
    pendingPick.current = null;
    const point = position(event);
    const target = event.target as SVGElement;
    const additive = event.shiftKey || event.ctrlKey || event.metaKey || mode === 'Multi-select';
    if (mode === 'Draw corridor' && !space.current && event.button === 0) { setDrawPoints([...drawPoints, point]); return; }
    if (!space.current && event.button === 0) {
      if (mode === 'Draw walkable mask') {
        const matrix = svg.current?.getScreenCTM();
        const first = maskPoints[0];
        if (matrix && first && maskPoints.length >= 3 && Math.hypot(
          matrix.a * first[0] + matrix.c * first[1] + matrix.e - event.clientX,
          matrix.b * first[0] + matrix.d * first[1] + matrix.f - event.clientY,
        ) <= 10) { event.preventDefault(); finishMask(); return; }
        const last = maskPoints.at(-1);
        // A double-click's second pointerdown is not a second polygon vertex.
        if (maskPoints.length < 256 && (!last || last[0] !== point[0] || last[1] !== point[1])) setMaskPoints([...maskPoints, point]);
        return;
      }
      if (mode === 'Add junction' || mode === 'Add room entry' || mode === 'Add transition landing') { createNode(point); return; }
      if (mode === 'Edit edge bends' && bendPoints) {
        let segment = 0, distance = Infinity;
        for (let i = 0; i < bendPoints.length - 1; i++) { const d = pointSegmentDistance(point, bendPoints[i], bendPoints[i + 1]); if (d < distance) { distance = d; segment = i; } }
        setBendPoints([...bendPoints.slice(0, segment + 1), point, ...bendPoints.slice(segment + 1)]); return;
      }
    }
    const matrix = svg.current?.getScreenCTM();
    if (matrix && !space.current && event.button === 0 && mode !== 'Lasso' && mode !== 'Add source control' && mode !== 'Measure clearance' && !target.dataset.edge) {
      const client: Point = [event.clientX, event.clientY];
      const candidates = pickHandles(pickableHandles, client, matrix);
      if (candidates.length) {
        const key = JSON.stringify([candidates.map(c => `${c.kind}:${c.id}`).sort(), matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f]);
        const previous = lastPick.current;
        const repeated = !additive && previous?.key === key && Math.hypot(client[0] - previous.client[0], client[1] - previous.client[1]) <= HANDLE_DRAG_THRESHOLD;
        const member = (repeated ? candidates.find(c => c.id === previous.member.id && c.kind === previous.member.kind) : undefined)
          || candidates.find(c => (c.kind === 'source' ? selectedIds : selectedNodeIds).has(c.id)) || candidates[0];
        pendingPick.current = { key, client, member, candidates, repeated, dragged: false };
        if (additive) lastPick.current = null;
        beginHandleGesture(event, member.id, member.kind, point); return;
      }
    }
    lastPick.current = null;
    let selected = new Set(selection);
    let kind: Gesture['kind'] = mode === 'Lasso' ? 'lasso' : 'box';
    if (space.current || event.button === 1) kind = 'pan';
    else if (target.dataset.edge && layers[3].selectable) { setInspect(target.dataset.edge); setSelection(new Set()); setNodeSelection(new Set()); say('Path chosen. Change its bends here; its details are under Exact position and details.', 'اختير المسار. عدّل انحناءاته هنا؛ تفاصيله تحت «الموضع الدقيق والتفاصيل».'); return; }
    else if (target.dataset.spine && mode === 'Add source control' && editable) {
      const owner = spines.find(s => s.id === target.dataset.spine)!;
      const segment = Number(target.dataset.segment);
      const next = spines.map(s => s.id === owner.id ? { ...s, coordinates: [...s.coordinates.slice(0, segment + 1), point, ...s.coordinates.slice(segment + 1)] } : s);
      commit(next, 'Added a line handle¦إضافة مقبض'); setSelection(new Set([`${owner.id}/${segment + 1}`])); return;
    }
    const next: Gesture = { kind, start: point, current: point, path: [point], selected, nodes: new Set(selectedNodeIds), view, additive };
    gestureRef.current = next; setGesture(next); svg.current?.setPointerCapture(event.pointerId);
  }
  function moveGesture(event: ReactPointerEvent<SVGSVGElement>) {
    const current = gestureRef.current;
    if (!current) return;
    if (current.kind === 'move' && pendingPick.current && !pendingPick.current.dragged) {
      if (Math.hypot(event.clientX - pendingPick.current.client[0], event.clientY - pendingPick.current.client[1]) < HANDLE_DRAG_THRESHOLD) return;
      pendingPick.current.dragged = true; lastPick.current = null;
    }
    const point = position(event);
    if (current.kind === 'pan') {
      setView(([x, y, w, h]) => [x - point[0] + current.start[0], y - point[1] + current.start[1], w, h]); return;
    }
    const next = { ...current, current: point, path: current.kind === 'lasso' ? [...current.path, point] : current.path };
    gestureRef.current = next; setGesture(next);
  }
  function endGesture(event: ReactPointerEvent<SVGSVGElement>) {
    const current = gestureRef.current;
    if (!current) return;
    if (current.kind === 'move') {
      const pick = pendingPick.current;
      if (pick && !pick.dragged) {
        let member = pick.member;
        if (pick.repeated && pick.candidates.length > 1) {
          const index = pick.candidates.findIndex(c => c.id === member.id && c.kind === member.kind);
          member = pick.candidates[(index + 1) % pick.candidates.length];
          chooseHandle(member, false, pick.member);
        }
        lastPick.current = { key: pick.key, client: pick.client, member };
      } else {
        const next = translateSelection(spines, currentGraph, nodeMoves, current.selected, current.nodes, [current.current[0] - current.start[0], current.current[1] - current.start[1]], grid);
        commit(next.spines, `Dragged ${current.selected.size + current.nodes.size}¦سحب ${current.selected.size + current.nodes.size}`, next.nodeMoves);
      }
    }
    if (current.kind === 'box' || current.kind === 'lasso') {
      const eligible = visibleControls.filter(c => editableIds.has(c.id));
      const found = current.kind === 'box' ? rectangleSelection(eligible, current.start, current.current, view[2] / 700) : eligible.filter(c => inside(c.point, current.path)).map(c => c.id);
      const graphItems: Control[] = (filteredNodes || []).filter(node => editableNodeIds.has(node.id))
        .map((node, index) => ({ id: node.id, spine: 'graph', index, point: node.point, protected: false }));
      const foundNodes = current.kind === 'box'
        ? rectangleSelection(graphItems, current.start, current.current, view[2] / 800)
        : graphItems.filter(item => inside(item.point, current.path)).map(item => item.id);
      setSelection(current.additive ? new Set([...selectedIds, ...found]) : new Set(found));
      setNodeSelection(current.additive ? new Set([...selectedNodeIds, ...foundNodes]) : new Set(foundNodes)); setInspect(null);
    }
    pendingPick.current = null; gestureRef.current = null; setGesture(null); if (svg.current?.hasPointerCapture(event.pointerId)) svg.current.releasePointerCapture(event.pointerId);
  }

  function resetSelected() {
    if (!session) return;
    commit(spines.map(s => ({ ...s, coordinates: s.coordinates.map((p, i) => selectedIds.has(`${s.id}/${i}`) ? session.spines.find(o => o.id === s.id)?.coordinates[i] || p : p) })), 'Put chosen handles back¦إرجاع المقابض');
  }
  function exportDraft() {
    if (!session) return;
    const payload = { config: exportConfig(session, spines), previewNodeMoves: nodeMoves, previewDeletedNodes: deletedNodes, previewAddedEdges: addedEdges, previewNodeMerges: nodeMerges, ...authored };
    const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = 'navigation-v2-admin-preview.json'; a.click(); URL.revokeObjectURL(url);
  }
  function selectSpine() { setSelection(new Set(controls(spines).filter(c => (!spineFilter || c.spine === spineFilter) && editableIds.has(c.id)).map(c => c.id))); }
  const selectedDiagnostic = live?.diagnostics.filter(d => selected.some(c => c.spine === d.id));
  const wallOverlay = showNearbyWalls ? selectedDiagnostic?.flatMap(d => d.nearbyWallIndices.map(index => ({
    index, wall: session?.graph.walls[index], contact: d.tests?.wallIndices.includes(index) ?? false,
  }))) || [] : [];
  const selectedNodeWalls = useMemo(() => node && session
    ? Math.min(...session.graph.walls.map(([a, b]) => pointSegmentDistance(node.point, a, b)))
    : undefined, [node, session]);
  const sourceAnchors = [...controls(spines).map(c => ({ id: c.id, point: c.point })), ...(session?.graph.nodes.filter(n => n.roomId).map(n => ({ id: n.id, point: n.point })) || [])];
  function addConnection() {
    const a = sourceAnchors.find(n => n.id === connectionStart), b = sourceAnchors.find(n => n.id === connectionEnd);
    const source = session?.spines.find(s => s.id === connectionEvidence);
    if (!a || !b || !source || connectionNote.trim().length < 20 || a.id === b.id) { say('Choose two different anchors, a source, and write why (20 letters or more).', 'اختر طرفين مختلفين ومصدرًا، واكتب السبب (20 حرفًا على الأقل).'); return; }
    const id = `connection:admin-${crypto.randomUUID().replaceAll('-', '')}`;
    commit([...spines, { id, index: Math.max(...spines.map(s => s.index)) + 1, kind: 'connection', coordinates: [a.point, ...drawPoints, b.point], sourceReferences: source.sourceReferences, note: connectionNote.trim() }], 'Added a line¦إضافة خط');
    setDrawPoints([]); setSpineFilter(id); setMode('Select'); say('Line added to your change. Publishing writes it; checks are for information only.', 'أُضيف الخط إلى تغييرك. النشر يكتبه؛ الفحوص للعلم فقط.');
  }
  return { floorId, say, checkedKey, session, setSession, frames, setFrames, selection, setSelection, nodeSelection, setNodeSelection, inspect, setInspect, layers, setLayers, job, setJob, savedKey, setSavedKey, view, setView, gesture, setGesture, grid, setGrid, dx, setDx, spineFilter, setSpineFilter, connectionFilter, setConnectionFilter, settings, setSettings, report, setReport, reportKey, setReportKey, message, setMessage, compare, setCompare, routeStart, setRouteStart, routes, setRoutes, accessible, setAccessible, savedRouteNotice, setSavedRouteNotice, showNearbyWalls, setShowNearbyWalls, connectionStart, setConnectionStart, connectionEvidence, setConnectionEvidence, drawPoints, setDrawPoints, maskPoints, setMaskPoints, selectedMask, setSelectedMask, editingMaskId, setEditingMaskId, authorSource, setAuthorSource, maskError, setMaskError, reviewFocus, setReviewFocus, focusTransitionSetup, setFocusTransitionSetup, entryRoom, setEntryRoom, transitionType, setTransitionType, transitionId, setTransitionId, transitionName, setTransitionName, transitionAccessibility, setTransitionAccessibility, transitionRestriction, setTransitionRestriction, transitionDirection, setTransitionDirection, bendPoints, setBendPoints, bendEdgeId, setBendEdgeId, cursor, setCursor, mode, setMode, nudge, setNudge, dy, setDy, roomFilter, setRoomFilter, typeFilter, setTypeFilter, live, setLive, busy, setBusy, split, setSplit, routeEnd, setRouteEnd, candidate, setCandidate, connectionEnd, setConnectionEnd, connectionNote, setConnectionNote, maskOperation, setMaskOperation, authorNote, setAuthorNote, commit, commitAuthoring, move, remove, cancelDrawing, chooseTool, undo, redo, selectAll, chooseHandle, beginHandleGesture, handleKey, run, testRoute, saveReview, mergeSelectedNodes, connectSelectedNodes, reviewReady, beginTransitionPlacement, createNode, finishMask, beginBends, finishBends, bindSelectedEntry, position, startGesture, moveGesture, endGesture, resetSelected, exportDraft, selectSpine, addConnection, lastPick, pendingPick, gestureRef, authoringPanel, sourceOverridePanel, upperFloor, graphEditing, frame, nodeMerges, authored, unfinishedDrawing, sourceReferences, deletedNodeSet, draftKey, sourceChanged, changed, editable, editableIds, delta, rawEvidence, movement, preview, selected, stats, draftFloor, pendingNodeIds, transitionOptions, selectedTransition, isGraphCurrent, edge, edgeEvidence, visibleControls, selectedIds, filteredNodes, visibleHandles, editableNodeIds, selectedNodeIds, pickableHandles, unsaved, moveSelectedNodes, shortcuts, selectedDiagnostic, wallOverlay, selectedNodeWalls, sourceAnchors, svg, space, completedMaskPoints, reviewDetails, node, spines, nodeMoves, deletedNodes, addedEdges, baseGraph, currentGraph, propagatedMoves, unmergedGraph, graph, evidence };
}
export type PathsModel = Omit<ReturnType<typeof usePathsModel>, 'session'> & { session: Session };
