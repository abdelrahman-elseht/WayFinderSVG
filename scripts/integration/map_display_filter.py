"""Owns: the display-only edits to master.svg for the map raster: door symbols removed, drawing under and around raised blocks and lifts/escalators removed or clipped (called by scripts/integration/map-raster.mjs).

Reads JSON on stdin: {"svg": "<master.svg text>", "blocks": [[[x, y], ...], ...], "lifts": [[[x, y], ...], ...], "columns": [[[x, y], ...], ...], "sofas": [[[x, y], ...], ...], "outline": [[[x, y], ...], ...], "arcIds": [...], "leafIds": [...]}. columns and sofas are closed footprint polygons (rectangles rotated by map-raster.mjs readColumnsAndSofas). outline is the navigable areas and room polygons of the floor; the building outline is their closed union (outline_fill).
Writes JSON on stdout: {"removed": [...], "clipped": [...], "tolerances": {...}}. A removed entry drops the whole path element; a clipped entry
replaces the path's d with the parts that lie outside the margin (drawing units, in the path's own frame). Ids and reasons only; master.svg is never written.

Door reasons (whole paths, first match wins):
- review-door-arc / review-door-leaf: the swing arc or leaf of a door-gap candidate in the floor review file (arcIds, leafIds).
- door-symbol: a door-layer path (A-DOOR, A-DOOR-INT, A-DOOR-STEP, A-GLAZING-DOOR-*) no larger than DOOR_MAX_EXTENT. These are swing arcs, leaf panels and door-leaf rectangles; longer door-layer runs are wall lines.
- door-arc-at-block: a curved path no larger than DOOR_MAX_EXTENT, not facade or stair, whose sampled points all lie within DOOR_TOLERANCE of a raised block edge (door swings the review data does not list).
Drawing reasons (all other paths, including glazing, stair, handrail, structure and lift linework), computed on the part of each path that lies within DISPLAY_MARGIN of a raised block, 3D column, sofa patch or lift/escalator footprint:
- block-edge: the whole path lies under or around raised blocks, so the whole path is removed.
- block-clip: only part of the path lies under or around raised blocks; that part is clipped away.
- lift-escalator / lift-escalator-clip: the same for elevator and escalator footprints (the path's larger share is lift, not block).
- column / column-clip and sofa-patch / sofa-patch-clip: the same for 3D columns and sofa patches (40 x 18 rectangles).
Building interior: every piece inside the filled building outline (outline_fill of the navigable areas, rooms, blocks, lifts, columns and sofas) is removed or clipped, whatever its layer (partitions, frames, glazing, brackets, ticks, dashes, dots), except outer envelope pieces. Outer envelope pieces are linework whose length lies at least OUTER_SHARE within OUTER_ENVELOPE_DISTANCE of the outline boundary, judged piece by piece. They keep the earlier wall-face margins (OUTER_MARGIN 6.5, OUTER_LIFT_MARGIN 8.5, no sofa margin) and are removed only where they hug a block or lift, or lie beyond the band inside the outline. Outside the outline, linework gets DISPLAY_MARGIN. The outline is an approximation from the navigable areas and rooms; it is the only envelope source and is not verified.
Lift and escalator footprint: the minimum rotated rectangle of the feature polygon, which is the box the 3D model stands on (apps/web/components/map-render/landmarkPlacement.ts).
DISPLAY_MARGIN is 16 drawing units: the 15-unit clearance requested for the display copy, plus one unit so a clipped remainder never starts on the 15-unit boundary. The map_cut_mask closing radius is not used because it is half a corridor (13 to 33 units) and would cut corridor walls.
Distances are in master drawing units, after each path's group transform. Block footprints are the runtime selection (apps/web/components/blockFootprint.ts) passed in by the caller. Does not own: the cut mask (map_cut_mask.py), the rendering (map-raster.mjs), or the review-data ids (data/buildings/<building>/<floor>.review.json).
"""
import json
import re
import sys
import xml.etree.ElementTree as ET

import numpy as np
import shapely
from shapely.geometry import LineString, MultiLineString, Polygon
from shapely.ops import unary_union

NS = '{http://www.w3.org/2000/svg}'
DISPLAY_MARGIN = 16.0  # drawing clearance from raised blocks, lifts, escalators, 3D columns and sofa patches (see module docstring)
MARGIN = DISPLAY_MARGIN
LIFT_MARGIN = DISPLAY_MARGIN
COLUMN_MARGIN = DISPLAY_MARGIN
SOFA_MARGIN = DISPLAY_MARGIN
OUTER_MARGIN = 6.5     # outer walls: wall-face offset from a block edge (wall faces sit at 0, about 3.0 and about 5.8 on GF, 01 and 02)
OUTER_LIFT_MARGIN = 8.5  # outer walls next to a lift or escalator: landing outlines sit 7.6 to 8.2 units out on floor 02 (measured)
OUTLINE_CLOSING = 12.0  # closing radius that joins the room and corridor fragments into one building outline (wall gaps up to 24 units)
OUTER_ENVELOPE_DISTANCE = 12.0  # linework within this distance of the building outline is outer wall: the closed room outline sits 0 to 10 units inside the outer wall and cladding faces (measured on GF, the west cladding at 8 to 10)
OUTER_SHARE = 0.8  # a piece is outer wall when at least this share of its length lies within OUTER_ENVELOPE_DISTANCE (short brackets touching the outline are not)
DOOR_TOLERANCE = 8.0   # door swings sit in and beside the notch, up to about 7 units off the edge (GF glass doors)
DOOR_MAX_EXTENT = 60.0  # the largest door swing or leaf on the three floors is about 45 units across; longer door-layer runs are walls
SAMPLES_PER_CURVE = 8
DOOR_LAYER = re.compile(r'DOOR|GLAZING-DOOR', re.I)
FACADE_LAYER = re.compile(r'SKIN|CLADDING|SLABEDGE|LOUVER|A-GLAZING-6700', re.I)
KEEP_LAYER = re.compile(r'STAIR|FLOR-STRS|HANDRAIL|ELEV', re.I)
DOOR_REASONS = ('review-door-arc', 'review-door-leaf', 'door-symbol', 'door-arc-at-block')
VOID_EDGE_DISTANCE = 60.0  # void frame lines and post marks sit up to 56 units from the void outline (measured on floor 01); only pieces of the listed void source paths within this distance are exempt
VOID_EXEMPTION_REASON = 'void edge, user 2026-12-15'


def parse_matrix(value):
    if not value:
        return (1.0, 0.0, 0.0, 1.0, 0.0, 0.0)
    match = re.match(r'\s*matrix\(([^)]*)\)', value)
    if not match:
        raise ValueError(f'unsupported transform: {value}')
    return tuple(float(v) for v in re.split(r'[\s,]+', match.group(1).strip()))


def multiply(m1, m2):
    a, b, c, d, e, f = m1
    A, B, C, D, E, F = m2
    return (a * A + c * B, b * A + d * B, a * C + c * D, b * C + d * D, a * E + c * F + e, b * E + d * F + f)


def apply(m, x, y):
    a, b, c, d, e, f = m
    return a * x + c * y + e, b * x + d * y + f


def unapply(m, x, y):
    a, b, c, d, e, f = m
    det = a * d - b * c
    x0, y0 = x - e, y - f
    return (d * x0 - c * y0) / det, (-b * x0 + a * y0) / det


def subpaths(d):
    """Absolute M/L/C/Z path data as polylines in the path's own frame (curves sampled; Z closes back to its start point)."""
    tokens = re.findall(r'[MLCZ]|-?\d+\.?\d*(?:e-?\d+)?', d)
    out, current, i = [], [], 0
    cx = cy = 0.0
    start = None

    def number():
        nonlocal i
        value = float(tokens[i])
        i += 1
        return value

    while i < len(tokens):
        token = tokens[i]
        i += 1
        if token == 'M':
            if len(current) > 1:
                out.append(current)
            cx, cy = number(), number()
            start = (cx, cy)
            current = [(cx, cy)]
        elif token == 'L':
            while i < len(tokens) and tokens[i] not in 'MLCZ':
                cx, cy = number(), number()
                current.append((cx, cy))
        elif token == 'C':
            while i < len(tokens) and tokens[i] not in 'MLCZ':
                x1, y1, x2, y2, x3, y3 = [number() for _ in range(6)]
                x0, y0 = cx, cy
                for k in range(1, SAMPLES_PER_CURVE + 1):
                    s = k / SAMPLES_PER_CURVE
                    t = 1 - s
                    current.append((t ** 3 * x0 + 3 * t * t * s * x1 + 3 * t * s * s * x2 + s ** 3 * x3,
                                    t ** 3 * y0 + 3 * t * t * s * y1 + 3 * t * s * s * y2 + s ** 3 * y3))
                cx, cy = x3, y3
        elif token == 'Z' and start is not None:
            current.append(start)
            cx, cy = start
    if len(current) > 1:
        out.append(current)
    return out


def walk(element, matrix, out):
    transform = element.attrib.get('transform')
    if transform:
        matrix = multiply(matrix, parse_matrix(transform))
    if element.tag == NS + 'path':
        out.append((element.attrib.get('id'), element.attrib.get('data-layer', ''), element.attrib.get('d', ''), matrix))
    for child in element:
        walk(child, matrix, out)


def format_path(polylines_master, matrix):
    """Path data for master-frame polylines, written back into the path's own frame."""
    parts = []
    for line in polylines_master:
        pts = [unapply(matrix, x, y) for x, y in line]
        parts.append('M' + 'L'.join(f'{x:.3f},{y:.3f}' for x, y in pts))
    return ''.join(parts)


def line_parts(geometry):
    if geometry.is_empty:
        return []
    if isinstance(geometry, LineString):
        return [list(geometry.coords)] if geometry.length > 0 else []
    if isinstance(geometry, MultiLineString):
        return [list(g.coords) for g in geometry.geoms if g.length > 0]
    return [list(g.coords) for g in getattr(geometry, 'geoms', []) if isinstance(g, LineString) and g.length > 0]


def margin_region(polygons, margin):
    return unary_union([Polygon(p).buffer(0) for p in polygons]).buffer(margin) if polygons else Polygon()


def lift_footprint(polygon):
    return Polygon(polygon).buffer(0).minimum_rotated_rectangle


# (category, region, whole-path reason, clipped reason). Order is the tie-break: a lift wins a tie with a block, as before.
def build_regions(data, block_margin, lift_margin, column_margin, sofa_margin):
    return [
        ('lift', unary_union([lift_footprint(p).buffer(lift_margin) for p in data['lifts']]) if data['lifts'] else Polygon(), 'lift-escalator', 'lift-escalator-clip'),
        ('block', margin_region(data['blocks'], block_margin), 'block-edge', 'block-clip'),
        ('column', margin_region(data['columns'], column_margin), 'column', 'column-clip'),
        ('sofa', margin_region(data['sofas'], sofa_margin), 'sofa-patch', 'sofa-patch-clip'),
    ]


def outline_fill(outline):
    """Filled building outline: the navigable areas and rooms closed with OUTLINE_CLOSING (bridges the wall gaps between fragments,
    keeps the outer wall faces; holes are filled, so a light well counts as inside). Every closed part counts, so the detached
    south-east service rooms are included. None when no outline is given."""
    if not outline:
        return None
    union = unary_union([Polygon(p).buffer(0) for p in outline])
    closed = union.buffer(OUTLINE_CLOSING).buffer(-OUTLINE_CLOSING)
    parts = list(closed.geoms) if hasattr(closed, 'geoms') else [closed]
    return unary_union([Polygon(part.exterior) for part in parts if not part.is_empty])


def region_set(regions):
    return regions, unary_union([r for _, r, _, _ in regions])


def exempt_void_edges(rs, void_zone):
    """Region set without the void edge zone: pieces of void frame paths there are not removed by any drawing rule."""
    regions, region = rs
    return [(name, area.difference(void_zone), whole, clip) for name, area, whole, clip in regions], region.difference(void_zone)


def main():
    data = json.load(sys.stdin)
    arc_ids, leaf_ids = set(data['arcIds']), set(data['leafIds'])
    blocks = [Polygon(p).buffer(0) for p in data['blocks']]
    block_boundary = unary_union([block.boundary for block in blocks])
    # Blocks, lifts, columns and sofas are inside the building too: they close the stair and lift cores that the rooms leave out.
    # The envelope band is measured from the navigable areas and rooms only; the block, lift, column and sofa footprints
    # (also inside the building) only add to the interior.
    room_fill = outline_fill(data.get('outline'))
    zone = room_fill.boundary.buffer(OUTER_ENVELOPE_DISTANCE) if room_fill is not None else None
    fill = outline_fill(list(data.get('outline') or []) + list(data['blocks']) + list(data['lifts']) + list(data['columns']) + list(data['sofas']))
    building = fill if fill is not None else Polygon()
    # Interior: everything inside the building outline is removed, except the outer envelope band (outer pieces, next line).
    # Outer envelope pieces keep the wall-face margins and are removed only beyond the band (interior far from the outline).
    inner = region_set(build_regions(data, MARGIN, LIFT_MARGIN, COLUMN_MARGIN, SOFA_MARGIN) + [('interior', building, 'interior', 'interior-clip')])
    outer = region_set(build_regions(data, OUTER_MARGIN, OUTER_LIFT_MARGIN, OUTER_MARGIN, 0.0) + [('interior', building.buffer(-OUTER_ENVELOPE_DISTANCE), 'interior', 'interior-clip')])
    void_polygons = [Polygon(v).buffer(0) for v in data.get('voids') or []]
    void_ids = set(data.get('voidIds') or [])
    void_zone = unary_union([v.exterior for v in void_polygons]).buffer(VOID_EDGE_DISTANCE) if void_polygons else None
    inner_void = exempt_void_edges(inner, void_zone) if void_zone is not None else None
    outer_void = exempt_void_edges(outer, void_zone) if void_zone is not None else None
    restored = []
    paths = []
    walk(ET.fromstring(data['svg'].encode('utf8')), (1.0, 0.0, 0.0, 1.0, 0.0, 0.0), paths)
    removed, clipped = [], []
    for path_id, layer, d, matrix in paths:
        pieces = subpaths(d)
        if not pieces:
            continue
        master = [[apply(matrix, x, y) for x, y in piece] for piece in pieces]
        points = [p for piece in master for p in piece]
        xs = [x for x, _ in points]
        ys = [y for _, y in points]
        extent = max(max(xs) - min(xs), max(ys) - min(ys))
        reach = float(np.max(shapely.distance(block_boundary, shapely.points(np.array(points)))))
        is_curve = 'C' in d
        if path_id in arc_ids:
            reason = 'review-door-arc'
        elif path_id in leaf_ids:
            reason = 'review-door-leaf'
        elif DOOR_LAYER.search(layer) and extent <= DOOR_MAX_EXTENT:
            reason = 'door-symbol'
        elif is_curve and extent <= DOOR_MAX_EXTENT and reach <= DOOR_TOLERANCE and not (FACADE_LAYER.search(layer) or KEEP_LAYER.search(layer)):
            reason = 'door-arc-at-block'
        else:
            reason = None
        if reason:
            removed.append({'id': path_id, 'layer': layer, 'reason': reason, 'extent': round(extent, 2), 'maxDistance': round(reach, 3), 'd': d})
            continue
        is_void = void_zone is not None and path_id in void_ids
        kept_lines, removed_length, kept_length, restored_length = [], 0.0, 0.0, 0.0
        shares = {name: 0.0 for name, _, _, _ in inner[0]}
        for piece in master:
            if len(piece) < 2:
                continue
            line = LineString(piece)
            # Each piece is judged on its own: a piece near the outline keeps the wall-face margins, the rest of the path does not.
            near_outline = zone is not None and line.length > 0 and line.intersection(zone).length >= OUTER_SHARE * line.length
            regions, region = outer if near_outline else inner
            if is_void:
                regions, region = outer_void if near_outline else inner_void
                base_region = outer[1] if near_outline else inner[1]
                restored_length += line.difference(region).length - line.difference(base_region).length
            if line.length == 0 or not line.intersects(region):
                kept_lines.append(piece)
                kept_length += line.length
                continue
            outside = line.difference(region)
            for name, area, _, _ in regions:
                shares[name] += line.intersection(area).length
            removed_length += line.length - outside.length
            kept_length += outside.length
            kept_lines.extend(line_parts(outside))
        if restored_length > 1e-9:
            restored.append({'id': path_id, 'layer': layer, 'reason': VOID_EXEMPTION_REASON, 'restoredLength': round(restored_length, 3)})
        if removed_length == 0:
            continue
        name, _, whole_reason, clip_reason = max(inner[0], key=lambda entry: shares[entry[0]])
        if kept_length <= 1e-9 or not kept_lines:
            removed.append({'id': path_id, 'layer': layer, 'reason': whole_reason, 'extent': round(extent, 2), 'removedLength': round(removed_length, 3), 'keptLength': 0.0, 'd': d})
        else:
            clipped.append({'id': path_id, 'layer': layer, 'reason': clip_reason, 'removedLength': round(removed_length, 3), 'keptLength': round(kept_length, 3), 'd': format_path(kept_lines, matrix)})
    json.dump({
        'removed': removed,
        'clipped': clipped,
        'restored': restored,
        'tolerances': {'blockMargin': MARGIN, 'liftMargin': LIFT_MARGIN, 'columnMargin': COLUMN_MARGIN, 'sofaMargin': SOFA_MARGIN, 'outerBlockMargin': OUTER_MARGIN, 'outerLiftMargin': OUTER_LIFT_MARGIN, 'outerEnvelopeDistance': OUTER_ENVELOPE_DISTANCE, 'interiorRule': 'all drawing inside the building outline removed except outer envelope pieces', 'outerShare': OUTER_SHARE, 'doorTolerance': DOOR_TOLERANCE, 'doorMaxExtent': DOOR_MAX_EXTENT, 'voidEdgeDistance': VOID_EDGE_DISTANCE, 'voidExemption': VOID_EXEMPTION_REASON},
    }, sys.stdout)



main()
