"""Owns: the 3D floor under the blocks (D140): works out, per B03 floor, the building outline, the open voids, the areas behind walls that are
not open floor, and (GF only) the illustrative paving, grass and trees outside. Writes data/buildings/B03/<floor>.ground.json.

Reads only: apps/web/public/maps/B03/<floor>/master.svg, <floor>.json, <floor>.graph.json and <floor>.void.json. Changes none of them.
The result is decoration: no route, wall or access rule reads it.

Run: python scripts/integration/ground_surfaces.py            writes the three files
     python scripts/integration/ground_surfaces.py --check    fails when a file differs from what the drawings give
     ... --preview <folder>                                   also draws each result over its drawing, to look at (needs Pillow)
Needs shapely (scripts/semantic-map/requirements.txt). Takes about 5 seconds.
"""
import hashlib
import json
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / 'data/buildings/B03'
MAPS = ROOT / 'apps/web/public/maps/B03'
SEAL = 14            # closing radius: bridges wall gaps and single doors (under 28 units), never a corridor
SPUR = 12            # half width: thinner pieces that stick out of the outline are single drawing lines, not building
NOTCH = 12           # half width: narrower notches in the facade are closed
SIMPLIFY = 1.6       # drawing units; about one pixel at the default view
WALL_FACE = 4        # a closed area grows by this so that it meets the wall around it
MIN_CLOSED = 1000    # smaller faces are escalator landings and column cavities
MIN_CLOSED_WIDTH = 30  # narrower ones are shafts inside a wall
GRASS_FROM, GRASS_TO = 1, 96
FORECOURT = 230      # the two bays between the wings are narrower than twice this
PATH_WIDTH = 46
TREE_LINE, TREE_GAP, TREE_CLEAR = 60, 150, 26
DOOR_WIDTH = 40

# Reviewed by eye against the drawings. Everything here is listed as an assumption in docs/mall/map-ground.md.
FLOORS = {
    'GF': {
        'seam': 2300,
        # Door lines wider than SEAL: jamb to jamb across the main entrance, the south entrance and the south-west lobby door.
        'chords': [[(2306, 848), (2651, 884)], [(2268, 1571), (2540, 1600)], [(1322, 1853), (1420, 1826)]],
        # The schedule calls G-26 "Skylight". The routing data leaves it out, and no line separates it from corridor 2.
        'voids': [{'id': 'GF-skylight-G-26', 'at': (1697, 1290), 'kind': 'closed'}],
        # Doors in the outer wall: (door, a point outside it). A paved path crosses the grass there.
        'paths': [[(2184, 668), (2184, 480)], [(2073, 1712), (2073, 1880)], [(1372, 1838), (1410, 1990)], [(3345, 1168), (3500, 1235)], [(3150, 1700), (3300, 1765)]],
        # The paving in front of the two entrances runs out through the grass: (middle of the doors, a point outside, width).
        'forecourts': [[(2482, 866), (2517, 600), 350], [(2404, 1586), (2378, 1838), 275]],
        'outside': True,
    },
    '01': {
        'seam': 2055,
        'voids': [
            {'file': '01-void-east-escalator'},
            # Above the GF skylight: walls on three sides, a railing line on the corridor side, no room number, no route through it. Open: confirmed by Sara, 2026-12-22.
            {'id': '01-void-over-skylight', 'at': (1580, 1130), 'kind': 'void'},
        ],
    },
    # Straight walls: `straighten` drops the stubs of the sun screen that touch this facade.
    # The master's own clip path marks this floor's plan; the lines outside it are the roofs of the floors below.
    '02': {'clip': [(86, 1219), (390, 119), (2045, 773), (1845, 1491)], 'straighten': 14, 'voids': []},
}
# The sun-screen fins that stand free in front of the facade.
FIN_LAYERS = re.compile(r'(GROUND|FIRST) FLOOR SKIN\$0\$A-WALL$')


def polygons(geometry):
    parts = geometry.geoms if hasattr(geometry, 'geoms') else [geometry]
    return [p for p in parts if isinstance(p, Polygon) and not p.is_empty]


def multiply(m, n):
    a, b, c, d, e, f = m
    A, B, C, D, E, F = n
    return a * A + c * B, b * A + d * B, a * C + c * D, b * C + d * D, a * E + c * F + e, b * E + d * F + f


def drawing_lines(svg, seam, clip):
    """The drawing's paths (M, L, C and Z only) in master coordinates, without the fins, as thin polygons."""
    out = []
    clip_area = Polygon(clip).buffer(2) if clip else None

    def walk(element, matrix):
        transform = re.match(r'\s*matrix\(([^)]*)\)', element.get('transform') or '')
        if transform:
            matrix = multiply(matrix, tuple(float(v) for v in re.split(r'[\s,]+', transform[1].strip())))
        if element.tag.endswith('}path') and element.get('data-layer') and not FIN_LAYERS.search(element.get('data-layer')):
            a, b, c, d, e, f = matrix
            for piece in re.findall(r'M[^M]+', element.get('d')):
                points, start = [], None
                for command, body in re.findall(r'([MLCZ])([^MLCZ]*)', piece):
                    values = [float(v) for v in re.findall(r'-?\d+\.?\d*', body)]
                    pairs = [(a * x + c * y + e, b * x + d * y + f) for x, y in zip(values[::2], values[1::2])]
                    if command == 'C':
                        for i in range(0, len(pairs), 3):
                            p0, (p1, p2, p3) = points[-1], pairs[i:i + 3]
                            points += [tuple((1 - t) ** 3 * p0[k] + 3 * (1 - t) ** 2 * t * p1[k] + 3 * (1 - t) * t * t * p2[k] + t ** 3 * p3[k] for k in (0, 1)) for t in (.25, .5, .75, 1)]
                    elif command == 'Z':
                        points.append(start)
                    else:
                        points += pairs
                        start = start or points[0]
                if len(points) < 2:
                    continue
                line = LineString(points)
                if seam:
                    line = line.intersection(box(0, 0, seam + .5, 9999) if element.get('id').startswith('0001') else box(seam - .5, 0, 9999, 9999))
                if clip_area is not None:
                    line = line.intersection(clip_area)
                if not line.is_empty:
                    out.append((element.get('data-layer'), line.buffer(1, quad_segs=1)))
        for child in element:
            walk(child, matrix)

    walk(ET.fromstring(svg), (1., 0., 0., 1., 0., 0.))
    return out


def close(shape, radius):
    return shape.buffer(radius).buffer(-radius)


def surfaces(floor_id):
    rules = FLOORS[floor_id]
    svg = (MAPS / floor_id / 'master.svg').read_text('utf8')
    floor = json.loads((DATA / f'{floor_id}.json').read_text('utf8'))
    graph = json.loads((DATA / f'{floor_id}.graph.json').read_text('utf8'))
    footprints = [r['polygon'] or (r.get('displayFootprint') or {}).get('polygon') for r in floor['rooms']] + [f['polygon'] for f in floor['mapFeatures']]
    blocks = unary_union([Polygon(p).buffer(0) for p in footprints if p])
    walkable = unary_union([Polygon(p).buffer(0) for p in graph['navigableAreas']])
    lines = drawing_lines(svg, rules.get('seam'), rules.get('clip'))
    every_line = unary_union([shape for _, shape in lines])
    # The outline leaves the door symbols out: their swings would show as bulges in the facade.
    walls = unary_union([shape for layer, shape in lines if 'DOOR' not in layer] + [LineString(c).buffer(2) for c in rules.get('chords', [])])

    def holding_rooms(shape):
        return unary_union([Polygon(p.exterior) for p in polygons(shape) if p.intersection(blocks).area > 500])

    # Walkable areas are cut back where they lean out over a door line, so they never move the facade.
    outline = holding_rooms(close(unary_union([walls, blocks]), SEAL))
    outline = holding_rooms(outline.buffer(-SPUR).buffer(SPUR + 1).buffer(-1, join_style=2))
    outline = holding_rooms(close(outline, NOTCH)).simplify(rules.get('straighten', SIMPLIFY)).union(blocks.buffer(3, join_style=2))

    sealed = unary_union([every_line, blocks]).buffer(SEAL / 2).buffer(-SEAL / 2 + .5)
    faces = [p for p in polygons(outline.difference(sealed).buffer(-3).buffer(3))]
    voids, closed = [], []
    for item in rules['voids']:
        if 'file' in item:
            source = json.loads((DATA / f'{floor_id}.void.json').read_text('utf8'))
            shape = next(Polygon(v['polygon']) for v in source['voids'] if v['id'] == item['file'])
        else:
            face = next(p for p in faces if p.contains(Point(item['at'])))
            rest = face.difference(walkable).buffer(-WALL_FACE * 3).buffer(WALL_FACE * 3)
            shape = next(p for p in polygons(rest) if p.contains(Point(item['at']))).buffer(WALL_FACE)
        (closed if item.get('kind') == 'closed' else voids).append(shape)
    taken = unary_union(voids + closed)
    for face in faces:
        core = unary_union(polygons(face.buffer(-MIN_CLOSED_WIDTH / 2).buffer(MIN_CLOSED_WIDTH / 2, join_style=2).intersection(face)))
        if core.area < MIN_CLOSED or face.intersection(walkable).area > .05 * face.area or face.intersection(taken).area > .3 * face.area:
            continue
        closed.append(core.buffer(WALL_FACE, join_style=2))
    voids = unary_union(voids).simplify(SIMPLIFY)
    closed = unary_union(closed).difference(unary_union([blocks.buffer(.5), voids.buffer(6), walkable])).intersection(outline)
    closed = unary_union([p for p in polygons(closed.buffer(-3).buffer(3)) if p.area > 400]).simplify(SIMPLIFY)

    # A corridor of the routing data must have floor under it. Strips under 24 units wide that lean over a facade or void edge are in that data and pass.
    unsupported = walkable.difference(outline.difference(voids)).buffer(-12)
    if not unsupported.is_empty:
        raise SystemExit(f'{floor_id}: walkable area without floor at {unsupported.representative_point()}, {unsupported.area:.0f} square units')

    out = {'outline': outline, 'voids': voids, 'closed': closed}
    trees = []
    if rules.get('outside'):
        reach = outline.buffer(GRASS_TO)
        bays = unary_union([p for p in polygons(outline.buffer(FORECOURT, join_style=2).buffer(-FORECOURT, join_style=2).difference(outline.buffer(3))) if p.area > 25000])
        paths = [LineString(p).buffer(PATH_WIDTH / 2, cap_style=2) for p in rules['paths']]
        paths = [unary_union(paths).intersection(reach)] + [LineString([a, b]).buffer(w / 2, cap_style=2) for a, b, w in rules['forecourts']]
        paved = unary_union(paths).difference(outline)
        paving = unary_union([p for p in polygons(bays.union(paved).buffer(-4).buffer(4))])
        grass = reach.difference(unary_union([outline.buffer(GRASS_FROM), paving.buffer(1)]))
        grass = unary_union([p for p in polygons(grass.buffer(-12).buffer(12)) if p.area > 3000])
        # Pockets between the wall, a path and the grass are paved too.
        pockets = close(outline, 45).difference(unary_union([outline, grass.buffer(4), paving])).buffer(-3).buffer(3)
        paving = unary_union([p for p in polygons(close(paving.union(pockets), 3).difference(outline)) if p.area > 150])
        out.update(paving=paving.simplify(SIMPLIFY), grass=grass.simplify(3))
        standing = grass.buffer(-TREE_CLEAR)
        ring = max(polygons(outline.buffer(TREE_LINE)), key=lambda p: p.area).exterior
        for i in range(int(ring.length // TREE_GAP)):
            at = ring.interpolate(i * TREE_GAP)
            if standing.contains(at):
                trees.append([round(at.x), round(at.y)])
    # Outer doors: where the edge band of the floor opens. A line across the doorway, x1, y1, x2, y2.
    doors = [[round(v) for point in chord for v in point] for chord in rules.get('chords', [])]
    for start, _ in rules.get('paths', []):
        along = outline.exterior.project(Point(start))
        a, b = (outline.exterior.interpolate(along + side * DOOR_WIDTH / 2) for side in (-1, 1))
        doors.append([round(a.x), round(a.y), round(b.x), round(b.y)])
    # Whole drawing units are finer than a pixel at the default view. A polygon is [outer ring, hole, ...]; a ring is x, y, x, y, ... without the closing point.
    flat = lambda ring: [round(v) for point in list(ring.coords)[:-1] for v in point]
    result = {name: [[flat(p.exterior), *[flat(hole) for hole in p.interiors if Polygon(hole).area > 300]] for p in sorted(polygons(shape), key=lambda p: -p.area)] for name, shape in out.items()}
    if doors:
        result['doors'] = doors
    if trees:
        result['trees'] = trees
    return result, svg, blocks, walkable


def main():
    preview = Path(sys.argv[sys.argv.index('--preview') + 1]) if '--preview' in sys.argv else None
    stale = []
    for floor_id in FLOORS:
        result, svg, blocks, walkable = surfaces(floor_id)
        source = {'master': f'apps/web/public/maps/B03/{floor_id}/master.svg', 'sha256': hashlib.sha256(svg.replace('\r\n', '\n').encode('utf8')).hexdigest()}
        body = ',\n'.join(f'  "{name}": {json.dumps(shapes, separators=(",", ":"))}' for name, shapes in result.items())
        text = '{\n  "schemaVersion": 1,\n  "floorId": "%s",\n  "source": %s,\n%s\n}\n' % (floor_id, json.dumps(source), body)
        target = DATA / f'{floor_id}.ground.json'
        if '--check' in sys.argv:
            if not target.exists() or target.read_text('utf8') != text:
                stale.append(target.name)
        else:
            target.write_text(text, 'utf8', newline='\n')
        print(floor_id, len(text), 'bytes;', {name: len(shapes) for name, shapes in result.items()})
        if preview:
            draw(preview / f'ground-{floor_id}.png', floor_id, result, blocks, walkable, svg)
    if stale:
        raise SystemExit(f'out of date: {", ".join(stale)}')


def draw(path, floor_id, result, blocks, walkable, svg):
    from PIL import Image, ImageDraw
    x0, y0, width, height = json.loads((DATA / f'{floor_id}.json').read_text('utf8'))['floor']['viewBox']
    scale, pad = 1900 / (width + 300), 150
    image = Image.new('RGB', (1900, int((height + 300) * scale)), 'white')
    pen = ImageDraw.Draw(image, 'RGBA')
    at = lambda points: [((x - x0 + pad) * scale, (y - y0 + pad) * scale) for x, y in points]
    colours = {'grass': '#8DB580', 'paving': '#D5D2CB', 'outline': '#E4E7EA', 'closed': '#B9C0C8', 'voids': '#59636F'}
    for name, colour in colours.items():
        for shape in result.get(name, []):
            for index, ring in enumerate(shape):
                pen.polygon(at(zip(ring[::2], ring[1::2])), fill='white' if index else colour)
    for shape in polygons(walkable):
        pen.polygon(at(shape.exterior.coords), fill=(120, 200, 120, 90))
    for shape in polygons(blocks):
        pen.polygon(at(shape.exterior.coords), fill=(120, 150, 230, 150))
    rules = FLOORS[floor_id]
    for _, shape in drawing_lines(svg, rules.get('seam'), rules.get('clip')):
        for p in polygons(shape):
            pen.line(at(p.exterior.coords), fill=(0, 0, 0, 120))
    for x1, y1, x2, y2 in result.get('doors', []):
        pen.line(at([(x1, y1), (x2, y2)]), fill='#D0021B', width=5)
    for x, y in result.get('trees', []):
        cx, cy = at([(x, y)])[0]
        pen.ellipse([cx - 9, cy - 9, cx + 9, cy + 9], fill='#3F7A46')
    image.save(path)


if __name__ == '__main__':
    main()
