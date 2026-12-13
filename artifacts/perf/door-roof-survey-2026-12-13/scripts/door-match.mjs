import fs from 'node:fs';
const ROOT = 'F:/projects/WaySvgOpt';
const OUT = `${ROOT}/artifacts/perf/door-roof-survey-2026-12-13`;
const BLOCK_HEIGHT = .65, FLAT = .045;
const isStairs = (name) => /^stairs?\b/i.test(name);
const roomHeight = (room) => room.category === 'circulation' && !isStairs(room.name.en) ? FLAT : BLOCK_HEIGHT;
const footprintOf = (room) => room.polygon ?? room.displayFootprint?.polygon ?? null;
const NODE_T_LIST = [1, 2, 5, 10, 12];
const ON_EDGE_T = 1.0;   // door opening midpoint must lie within this of the room's footprint edge
const APPROACH_MAX = 12; // node may sit this far outside the footprint (observed approach offsets 2 to 10.3)

function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay; const len2 = dx * dx + dy * dy;
  let t = len2 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0; t = Math.max(0, Math.min(1, t));
  return Math.hypot(ax + t * dx - px, ay + t * dy - py);
}
const edgesOf = (poly) => poly.map((p, i) => [p, poly[(i + 1) % poly.length], i]);
function nearestEdges(pt, poly) {
  return edgesOf(poly).map(([a, b, i]) => ({ edge: i, dist: segDist(pt[0], pt[1], a[0], a[1], b[0], b[1]) })).sort((x, y) => x.dist - y.dist);
}
function inside(pt, poly) {
  let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi) c = !c;
  } return c;
}
function signedArea(poly) { let s = 0; for (let i = 0; i < poly.length; i++) { const [x1, y1] = poly[i], [x2, y2] = poly[(i + 1) % poly.length]; s += x1 * y2 - x2 * y1; } return s / 2; }
function simple(poly) {
  const n = poly.length; const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const inter = (p1, p2, p3, p4) => (cross(p3, p4, p1) * cross(p3, p4, p2) < 0) && (cross(p1, p2, p3) * cross(p1, p2, p4) < 0);
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) { if (i === 0 && j === n - 1) continue; if (inter(poly[i], poly[(i + 1) % n], poly[j], poly[(j + 1) % n])) return false; }
  return true;
}
const q = (arr, p) => arr.length ? arr[Math.min(arr.length - 1, Math.floor(p * arr.length))] : null;
const round = (v, d = 3) => v == null ? null : +v.toFixed(d);

const result = { generatedBy: 'scratchpad door-match.mjs (copied to evidence folder as door-match.mjs)', rules: {
  primary: `matched = door opening midpoint (candidateConnections[].sourceDoorSegment midpoint) within ${ON_EDGE_T} of its room footprint edge, node within ${APPROACH_MAX} of that footprint, node and opening on the same edge, no other room footprint or second non-adjacent edge within ${ON_EDGE_T} of the midpoint`,
  ambiguous: 'opening on the footprint edge but a secondary check failed (node far, node on a different edge, shared wall with another footprint)',
  unmatched: 'opening midpoint more than 1.0 from the footprint, or no footprint (no raised block), or no source opening',
  nodeOnly: `node-to-nearest-edge sweep at tolerances ${NODE_T_LIST.join(', ')} (reported for comparison; the node sits 2-10 units off the wall, so node-only tolerance is weak)`,
  width: 'length of sourceDoorSegment in drawing units (map units); floor.metersPerUnit is null on GF, 01 and 02, so no metre value exists',
}, floors: {} };
for (const f of ['GF', '01', '02']) {
  const floor = JSON.parse(fs.readFileSync(`${ROOT}/data/buildings/B03/${f}.json`, 'utf8'));
  const graph = JSON.parse(fs.readFileSync(`${ROOT}/data/buildings/B03/${f}.graph.json`, 'utf8'));
  const review = JSON.parse(fs.readFileSync(`${ROOT}/data/buildings/B03/${f}.review.json`, 'utf8'));
  const rooms = new Map(floor.rooms.map(r => [r.id, r]));
  const conns = new Map();
  for (const c of review.graphReview.candidateConnections) { if (!conns.has(c.roomId)) conns.set(c.roomId, []); conns.get(c.roomId).push(c); }
  const doors = graph.nodes.filter(n => n.type === 'door');
  const nodeCountsByType = {}; graph.nodes.forEach(n => nodeCountsByType[n.type] = (nodeCountsByType[n.type] || 0) + 1);
  const allFootprints = floor.rooms.filter(footprintOf).map(r => [r.code, footprintOf(r)]);
  const rows = [];
  for (const d of doors) {
    const room = rooms.get(d.roomId);
    const row = { nodeId: d.id, roomId: d.roomId, roomCode: room?.code ?? null, roomCategory: room?.category ?? null, roomNameEn: room?.name?.en ?? null, nodePoint: d.point.map(v => round(v, 3)), doorNodeIdAgreesWithRoom: room?.doorNodeId === d.id };
    if (!room) { row.result = 'unmatched'; row.reason = 'room not found'; rows.push(row); continue; }
    const poly = footprintOf(room);
    row.footprintSource = room.polygon ? 'polygon' : room.displayFootprint ? 'displayFootprint' : null;
    row.blockHeight = roomHeight(room);
    row.raisedBlock = row.blockHeight === .65;
    if (!poly) { row.result = 'unmatched'; row.reason = 'no footprint, so no raised block'; rows.push(row); continue; }
    row.footprintVertices = poly.length;
    row.footprintSigned = round(signedArea(poly), 2);
    row.footprintSimple = simple(poly);
    row.nodeInsideFootprint = inside(d.point, poly);
    const ne = nearestEdges(d.point, poly);
    const adjOf = (e) => new Set([e, (e + 1) % poly.length, (e - 1 + poly.length) % poly.length]);
    const other = ne.find(e => !adjOf(ne[0].edge).has(e.edge));
    row.nearestEdgeIndex = ne[0].edge;
    row.nodeToNearestEdge = round(ne[0].dist);
    row.nodeToSecondEdge = other ? round(other.dist) : null;
    for (const t of NODE_T_LIST) row[`nodeMatchedAtT${t}`] = ne[0].dist <= t && (!other || other.dist > t);
    const conn = (conns.get(d.roomId) ?? []).find(c => c.sourceDoorSegment && Math.hypot(c.point[0] - d.point[0], c.point[1] - d.point[1]) < 1e-3) ?? (conns.get(d.roomId) ?? []).find(c => c.sourceDoorSegment);
    if (!conn) { row.result = 'unmatched'; row.reason = 'no source door segment'; rows.push(row); continue; }
    const [s0, s1] = conn.sourceDoorSegment;
    const mid = [(s0[0] + s1[0]) / 2, (s0[1] + s1[1]) / 2];
    row.doorWidthMapUnits = round(Math.hypot(s1[0] - s0[0], s1[1] - s0[1]));
    row.doorSegment = conn.sourceDoorSegment.map(p => p.map(v => round(v, 3)));
    row.connectionKind = conn.kind;
    row.nodeToSegmentMid = round(Math.hypot(mid[0] - d.point[0], mid[1] - d.point[1]));
    const midNear = nearestEdges(mid, poly);
    row.segMidToNearestEdge = round(midNear[0].dist);
    row.segMidNearestEdgeIndex = midNear[0].edge;
    const midOther = midNear.find(e => !adjOf(midNear[0].edge).has(e.edge));
    row.segMidToSecondEdge = midOther ? round(midOther.dist) : null;
    const [a, b] = [poly[midNear[0].edge], poly[(midNear[0].edge + 1) % poly.length]];
    row.segEndsMaxDistToEdge = round(Math.max(segDist(s0[0], s0[1], a[0], a[1], b[0], b[1]), segDist(s1[0], s1[1], a[0], a[1], b[0], b[1])));
    row.nodeAndDoorSameEdge = midNear[0].edge === ne[0].edge;
    row.otherRoomFootprintsWithinT = allFootprints.filter(([code, p]) => code !== room.code && nearestEdges(mid, p)[0].dist <= ON_EDGE_T).map(([code]) => code);
    if (midNear[0].dist > ON_EDGE_T) { row.result = 'unmatched'; row.reason = `door opening midpoint ${round(midNear[0].dist, 2)} from footprint edge`; }
    else {
      const issues = [];
      if (ne[0].dist > APPROACH_MAX) issues.push(`node ${round(ne[0].dist, 1)} from footprint`);
      if (!row.nodeAndDoorSameEdge) issues.push('node and door on different edges');
      if (row.otherRoomFootprintsWithinT.length) issues.push(`opening also on footprint of ${row.otherRoomFootprintsWithinT.join('+')}`);
      if (midOther && midOther.dist <= ON_EDGE_T) issues.push('opening midpoint near two edges');
      row.result = issues.length ? 'ambiguous' : 'matched';
      row.reason = issues.length ? issues.join('; ') : null;
    }
    rows.push(row);
  }
  const count = (k) => rows.filter(r => r.result === k).length;
  const ws = rows.map(r => r.doorWidthMapUnits).filter(v => v != null).sort((a, b) => a - b);
  const nd = rows.filter(r => r.nodeToNearestEdge != null).map(r => r.nodeToNearestEdge).sort((a, b) => a - b);
  const md = rows.filter(r => r.segMidToNearestEdge != null).map(r => r.segMidToNearestEdge).sort((a, b) => a - b);
  const hist = (arr) => ({ '<=0.5': arr.filter(v => v <= .5).length, '0.5-1': arr.filter(v => v > .5 && v <= 1).length, '1-2.5': arr.filter(v => v > 1 && v <= 2.5).length, '2.5-12': arr.filter(v => v > 2.5 && v <= 12).length, '>12': arr.filter(v => v > 12).length });
  result.floors[f] = {
    doorNodes: doors.length, nodeCountsByType,
    doorNodesOnNonRaisedRooms: rows.filter(r => r.roomId && r.raisedBlock === false).map(r => r.roomCode),
    doorNodesOnStairRooms: rows.filter(r => /^stairs?\b/i.test(r.roomNameEn ?? '')).map(r => r.roomCode),
    doorNodeIdAgreesWithRoomDoorNodeId: rows.filter(r => r.doorNodeIdAgreesWithRoom).length,
    primaryCounts: { matched: count('matched'), ambiguous: count('ambiguous'), unmatched: count('unmatched') },
    unmatchedList: rows.filter(r => r.result === 'unmatched').map(r => ({ nodeId: r.nodeId, roomCode: r.roomCode, reason: r.reason, segMidToNearestEdge: r.segMidToNearestEdge ?? null, footprintSource: r.footprintSource ?? null })),
    ambiguousList: rows.filter(r => r.result === 'ambiguous').map(r => ({ nodeId: r.nodeId, roomCode: r.roomCode, reason: r.reason })),
    segMidToEdgeHistogram: hist(md),
    segMidToEdgeQuantiles: { min: md[0], median: q(md, .5), max: md[md.length - 1] },
    nodeToEdgeHistogram: hist(nd),
    nodeToEdgeQuantiles: { min: nd[0], median: q(nd, .5), p90: q(nd, .9), max: nd[nd.length - 1] },
    nodeOnlyCountsAtT: Object.fromEntries(NODE_T_LIST.map(t => [`T${t}`, rows.filter(r => r[`nodeMatchedAtT${t}`]).length])),
    doorWidthMapUnits: { n: ws.length, min: ws[0], p25: q(ws, .25), median: q(ws, .5), p75: q(ws, .75), max: ws[ws.length - 1] },
    footprintAudit: { roomsTotal: floor.rooms.length, withPolygon: floor.rooms.filter(r => r.polygon).length, withDisplayFootprintOnly: floor.rooms.filter(r => !r.polygon && r.displayFootprint).length, withNoFootprint: floor.rooms.filter(r => !footprintOf(r)).length, allSimple: floor.rooms.filter(footprintOf).every(r => simple(footprintOf(r))), signedAreaSign: { positive: floor.rooms.filter(r => footprintOf(r) && signedArea(footprintOf(r)) > 0).length, negative: floor.rooms.filter(r => footprintOf(r) && signedArea(footprintOf(r)) < 0).length }, closedRingDuplicateLastVertex: floor.rooms.filter(footprintOf).filter(r => { const p = footprintOf(r); const a = p[0], b = p[p.length - 1]; return a[0] === b[0] && a[1] === b[1]; }).length },
    rows,
  };
}
result.note = 'Distances in plan units (drawing units). metersPerUnit is null on all floors: no metre values. Footprints are simple polygons without holes; rooms use room.polygon, else room.displayFootprint.polygon.';
fs.writeFileSync(`${OUT}/door-match.json`, JSON.stringify(result, null, 2));
for (const f of Object.keys(result.floors)) { const x = result.floors[f]; const { rows, ...summary } = x; console.log(f, JSON.stringify({ n: summary.doorNodes, primary: summary.primaryCounts, unmatched: summary.unmatchedList, amb: summary.ambiguousList, seg: summary.segMidToEdgeHistogram, segQ: summary.segMidToEdgeQuantiles, nodeHist: summary.nodeToEdgeHistogram, nodeQ: summary.nodeToEdgeQuantiles, nodeAtT: summary.nodeOnlyCountsAtT, width: summary.doorWidthMapUnits, audit: summary.footprintAudit, stairs: summary.doorNodesOnStairRooms, nonRaised: summary.doorNodesOnNonRaisedRooms, agree: summary.doorNodeIdAgreesWithRoomDoorNodeId }, null, 1)); }
