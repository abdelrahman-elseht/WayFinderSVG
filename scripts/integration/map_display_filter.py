"""Owns: the display-only edits to master.svg for the map raster: door symbols removed, drawing under and around raised blocks and lifts/escalators removed or clipped (called by scripts/integration/map-raster.mjs).

Reads JSON on stdin: {"svg": "<master.svg text>", "blocks": [[[x, y], ...], ...], "lifts": [[[x, y], ...], ...], "columns": [[[x, y], ...], ...], "sofas": [[[x, y], ...], ...], "arcIds": [...], "leafIds": [...]}. columns and sofas are closed footprint polygons (rectangles rotated by map-raster.mjs readColumnsAndSofas).
Writes JSON on stdout: {"removed": [...], "clipped": [...], "tolerances": {...}}. A removed entry drops the whole path element; a clipped entry
replaces the path's d with the parts that lie outside the margin (drawing units, in the path's own frame). Ids and reasons only; master.svg is never written.

Door reasons (whole paths, first match wins):
- review-door-arc / review-door-leaf: the swing arc or leaf of a door-gap candidate in the floor review file (arcIds, leafIds).
- door-symbol: a door-layer path (A-DOOR, A-DOOR-INT, A-DOOR-STEP, A-GLAZING-DOOR-*) no larger than DOOR_MAX_EXTENT. These are swing arcs, leaf panels and door-leaf rectangles; longer door-layer runs are wall lines.
- door-arc-at-block: a curved path no larger than DOOR_MAX_EXTENT, not facade or stair, whose sampled points all lie within DOOR_TOLERANCE of a raised block edge (door swings the review data does not list).
Drawing reasons (all other paths, including facade, stair and lift linework), computed on the part of each path that lies within MARGIN of a raised block or of a lift/escalator footprint:
- block-edge: the whole path lies under or around raised blocks, so the whole path is removed.
- block-clip: only part of the path lies under or around raised blocks; that part is clipped away.
- lift-escalator / lift-escalator-clip: the same for elevator and escalator footprints (the path's larger share is lift, not block).
3D columns (footprint, COLUMN_MARGIN) and sofa patches (exact 40 x 18 rectangle, no margin) use the same clip logic; reasons column, column-clip, sofa-patch, sofa-patch-clip.
Lift and escalator footprint: the minimum rotated rectangle of the feature polygon, which is the box the 3D model stands on (apps/web/components/map-render/landmarkPlacement.ts). Its margin is LIFT_MARGIN, which also covers the landing outlines.
MARGIN is the measured wall-face offset (wall faces sit at 0, about 3.0 and about 5.8 drawing units off a block edge on GF, 01 and 02); the map_cut_mask closing radius is not used because it is half a corridor (13 to 33 units) and would cut corridor walls.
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
MARGIN = 6.5           # wall-face offset from a block footprint edge (see module docstring)
COLUMN_MARGIN = 6.5    # 3D columns: the same wall-face margin as a block edge
LIFT_MARGIN = 8.5      # lift and escalator landing outlines sit 7.6 to 8.2 units from the footprint on floor 02 (measured)
DOOR_TOLERANCE = 8.0   # door swings sit in and beside the notch, up to about 7 units off the edge (GF glass doors)
DOOR_MAX_EXTENT = 60.0  # the largest door swing or leaf on the three floors is about 45 units across; longer door-layer runs are walls
SAMPLES_PER_CURVE = 8
DOOR_LAYER = re.compile(r'DOOR|GLAZING-DOOR', re.I)
FACADE_LAYER = re.compile(r'SKIN|CLADDING|SLABEDGE|LOUVER|A-GLAZING-6700', re.I)
KEEP_LAYER = re.compile(r'STAIR|FLOR-STRS|HANDRAIL|ELEV', re.I)
DOOR_REASONS = ('review-door-arc', 'review-door-leaf', 'door-symbol', 'door-arc-at-block')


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
def build_regions(data):
    return [
        ('lift', unary_union([lift_footprint(p).buffer(LIFT_MARGIN) for p in data['lifts']]) if data['lifts'] else Polygon(), 'lift-escalator', 'lift-escalator-clip'),
        ('block', margin_region(data['blocks'], MARGIN), 'block-edge', 'block-clip'),
        ('column', margin_region(data['columns'], COLUMN_MARGIN), 'column', 'column-clip'),
        ('sofa', margin_region(data['sofas'], 0.0), 'sofa-patch', 'sofa-patch-clip'),
    ]


def main():
    data = json.load(sys.stdin)
    arc_ids, leaf_ids = set(data['arcIds']), set(data['leafIds'])
    blocks = [Polygon(p).buffer(0) for p in data['blocks']]
    block_boundary = unary_union([block.boundary for block in blocks])
    regions = build_regions(data)
    region = unary_union([r for _, r, _, _ in regions])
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
        if region.is_empty:
            continue
        kept_lines, removed_length, kept_length = [], 0.0, 0.0
        shares = {name: 0.0 for name, _, _, _ in regions}
        for piece in master:
            if len(piece) < 2:
                continue
            line = LineString(piece)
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
        if removed_length == 0:
            continue
        name, _, whole_reason, clip_reason = max(regions, key=lambda entry: shares[entry[0]])
        if kept_length <= 1e-9 or not kept_lines:
            removed.append({'id': path_id, 'layer': layer, 'reason': whole_reason, 'extent': round(extent, 2), 'removedLength': round(removed_length, 3), 'keptLength': 0.0, 'd': d})
        else:
            clipped.append({'id': path_id, 'layer': layer, 'reason': clip_reason, 'removedLength': round(removed_length, 3), 'keptLength': round(kept_length, 3), 'd': format_path(kept_lines, matrix)})
    json.dump({
        'removed': removed,
        'clipped': clipped,
        'tolerances': {'blockMargin': MARGIN, 'liftMargin': LIFT_MARGIN, 'columnMargin': COLUMN_MARGIN, 'sofaMargin': 0.0, 'doorTolerance': DOOR_TOLERANCE, 'doorMaxExtent': DOOR_MAX_EXTENT},
    }, sys.stdout)



main()
