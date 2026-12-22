"""Give every B03 lift and escalator its own landing on every floor it serves (T808, T810; docs/mall/closures.md).

Before: one shared lift node per floor and one shared escalator node per floor, so neither of the two lifts or escalators could be closed alone.
After: a node in front of each lift's doors and of each escalator's end, taken from its casing in the source drawing (`mapFeatures`). Escalators also
get the direction they run in, which the drawings do not show: it comes from the product owner (plan, S15 and S16).

Each landing is joined by a straight line to the ends of the nearest corridor edge. A line is used only if it stays in the walkable area of the floor's
reviewed graph and keeps 1 unit from every wall, as drawn and as rounded for visitors. No other node or edge changes, so routes on one floor stay the same.

Usage (from the repository root, with scripts/semantic-map/requirements.txt installed; running it twice changes nothing):
    python scripts/semantic-map/split_vertical_landings.py            canonical graphs in data/ and any snapshot in .data/navigation/
    python scripts/semantic-map/split_vertical_landings.py --check    only says whether the files are up to date
Run it again after regenerating a floor (npm run pipeline), which brings the shared landing back.
"""
import hashlib
import json
import math
import sys
from pathlib import Path

from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parents[2]
CLEARANCE = 1.0

# The shared landings this replaces.
SHARED = {'B03-GF-admin-node-lift-transition', 'B03-GF-admin-node-escalator-transition', 'B03-01-admin-node-lift-transition',
          'B03-01-admin-node-escalator-transition', 'B03-02-lift-lobby-landing'}

# key: (type, transitionId, name, direction). The ids of Lift 5 and Escalator 1 are those of the old shared landings, so a floor published
# before the split still pairs with a floor that has it (T809).
VERTICALS = {
    'lift-4': ('elevator', 'B03-transition-lift-4', 'Lift 4', None),
    'lift-5': ('elevator', 'B03-transition-lift-5', 'Lift 5', None),
    'escalator-1': ('escalator', 'B03-transition-escalator-west', 'Escalator 1', 'down'),
    'escalator-2': ('escalator', 'B03-transition-escalator-east', 'Escalator 2', 'up'),
}

# floor: {key: (casing in mapFeatures, which side of the casing visitors use, distance in front of it in drawing units)}.
# The distance is the first one that clears the door leaves and lobby walls of that drawing.
LANDINGS = {
    'GF': {'lift-4': ('B03-GF-elevator-4', 'left', 15), 'lift-5': ('B03-GF-elevator-5', 'left', 15),
           'escalator-1': ('B03-GF-escalator-west', 'bottom', 56), 'escalator-2': ('B03-GF-escalator-east', 'bottom', 56)},
    '01': {'lift-4': ('B03-01-elevator-4', 'left', 15), 'lift-5': ('B03-01-elevator-5', 'left', 15),
           'escalator-1': ('B03-01-escalator-west', 'top', 15), 'escalator-2': ('B03-01-escalator-east', 'top', 15)},
    '02': {'lift-4': ('B03-02-elevator-1', 'bottom', 45), 'lift-5': ('B03-02-elevator-2', 'bottom', 45)},
}
OUTWARD = {'left': (-1, 0), 'right': (1, 0), 'top': (0, -1), 'bottom': (0, 1)}


def in_front(polygon, side, distance):
    """The point `distance` in front of the middle of the casing's side that faces `side` on the drawing."""
    box = Polygon(polygon).minimum_rotated_rectangle
    centre = box.centroid
    corners = list(box.exterior.coords)
    want = OUTWARD[side]
    best = None
    for a, b in zip(corners, corners[1:]):
        middle = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
        out = (middle[0] - centre.x, middle[1] - centre.y)
        length = math.hypot(*out)
        out = (out[0] / length, out[1] / length)
        facing = out[0] * want[0] + out[1] * want[1]
        if best is None or facing > best[0]:
            best = (facing, middle, out)
    _, middle, out = best
    return [round(middle[0] + out[0] * distance, 2), round(middle[1] + out[1] * distance, 2)]


def main_nodes(graph):
    """Nodes of the largest connected piece: a drawing can hold paths that lead nowhere."""
    links = {node['id']: set() for node in graph['nodes']}
    for edge in graph['edges']:
        links[edge['from']].add(edge['to'])
        links[edge['to']].add(edge['from'])
    best, seen = set(), set()
    for start in links:
        if start in seen:
            continue
        piece, queue = {start}, [start]
        while queue:
            for other in links[queue.pop()] - piece:
                piece.add(other)
                queue.append(other)
        seen |= piece
        if len(piece) > len(best):
            best = piece
    return best


def approaches(graph, points, areas):
    """For each point, the ends of the nearest corridor edge that a straight, safe line reaches."""
    domain = unary_union([Polygon(ring) for ring in areas])
    walls = [LineString(wall) for wall in graph['walls']]
    walls += [LineString([[round(x, 1), round(y, 1)] for x, y in wall]) for wall in graph['walls']
              if [round(v, 1) for v in wall[0]] != [round(v, 1) for v in wall[1]]]
    nodes = {node['id']: node for node in graph['nodes']}
    main = main_nodes(graph)
    corridors = [edge for edge in graph['edges'] if edge['pathType'] == 'corridor' and edge['from'] in main]

    def safe(line):
        return domain.covers(line) and all(line.distance(wall) >= CLEARANCE for wall in walls)

    result = {}
    for key, point in points.items():
        for edge in sorted(corridors, key=lambda item: LineString(item['geometry']).distance(Point(point))):
            ends = [end for end in (edge['from'], edge['to']) if safe(LineString([point, nodes[end]['point']]))]
            if ends:
                result[key] = ends
                break
        else:
            raise SystemExit(f'No safe path to {key} at {point}')
    return result


def split(graph, features, floor_id, areas):
    """Changes the graph to one landing per lift and escalator. Returns whether anything changed. `areas`: the floor's reviewed walkable areas."""
    before = json.dumps(graph, sort_keys=True)
    spec = LANDINGS[floor_id]
    base = f'B03-{floor_id}-admin'
    ours = {f'{base}-node-{key}' for key in spec}
    gone = SHARED | ours
    graph['nodes'] = [node for node in graph['nodes'] if node['id'] not in gone]
    graph['edges'] = [edge for edge in graph['edges'] if edge['from'] not in gone and edge['to'] not in gone]
    by_id = {feature['id']: feature for feature in features}
    points = {key: in_front(by_id[casing]['polygon'], side, distance) for key, (casing, side, distance) in spec.items()}
    joins = approaches(graph, points, areas)
    nodes = {node['id']: node for node in graph['nodes']}
    added = []
    for key, (casing, _, _) in spec.items():
        kind, transition_id, name, direction = VERTICALS[key]
        node = {'id': f'{base}-node-{key}', 'buildingId': 'B03', 'floorId': floor_id, 'point': points[key], 'type': kind, 'status': 'candidate',
                'transitionId': transition_id, 'transitionName': name, 'transitionAccessibility': 'unknown', 'transitionRestriction': 'unknown'}
        if direction:
            node['transitionDirection'] = direction
        note = f'Placed in front of the source-marked casing of {name} ({casing}).'
        note += ' The direction comes from the product owner, not from the drawing.' if direction else ' Which car is which on each floor comes from the product owner.'
        node['adminReview'] = {'kind': 'admin-drawing-review', 'sourceReference': by_id[casing]['provenance'][0]['source'],
                               'note': note + ' Public access and step-free suitability remain unverified.', 'status': 'candidate', 'accessibility': 'unknown'}
        added.append(node)
        for index, end in enumerate(joins[key], 1):
            geometry = [node['point'], nodes[end]['point']]
            graph['edges'].append({'id': f'{base}-{key}-approach-{index}', 'from': node['id'], 'to': end, 'floorId': floor_id, 'pathType': 'corridor',
                                   'distance': math.dist(*geometry), 'distanceUnit': 'map-unit', 'accessibility': 'unknown', 'restriction': 'unknown',
                                   'status': 'candidate', 'bidirectional': True, 'geometry': geometry})
    graph['nodes'] += added
    history = graph.get('adminAuthoring')
    if history is not None:
        history['addedNodes'] = [node for node in history['addedNodes'] if node['id'] not in gone] + added
    return json.dumps(graph, sort_keys=True) != before


def write(path, value, compact):
    text = json.dumps(value, ensure_ascii=False, separators=(',', ':')) if compact else json.dumps(value, ensure_ascii=False, indent=2)
    path.write_text(text + '\n', encoding='utf-8', newline='\n')


def main():
    check = '--check' in sys.argv[1:]
    stale = []
    for floor_id in LANDINGS:
        features = json.loads((ROOT / f'data/buildings/B03/{floor_id}.json').read_text('utf-8'))['mapFeatures']
        canonical = ROOT / f'data/buildings/B03/{floor_id}.graph.json'
        areas = json.loads(canonical.read_text('utf-8'))['navigableAreas']
        name = '.data/navigation/B03-GF.json' + ('' if floor_id == 'GF' else f'.{floor_id}')
        for path in (canonical, ROOT / name):
            if not path.exists():
                continue
            text = path.read_text('utf-8')
            value = json.loads(text)
            snapshot = path != canonical
            graph = value['graph'] if snapshot else value
            if not split(graph, features, floor_id, areas):
                continue
            stale.append(str(path.relative_to(ROOT)))
            if check:
                continue
            if snapshot:
                edges = {edge['id'] for edge in graph['edges']}
                nodes = {node['id'] for node in graph['nodes']}
                value['sourceLinks'] = [link for link in value.get('sourceLinks', []) if link['edgeId'] in edges]
                value['nodeMoves'] = {key: point for key, point in value.get('nodeMoves', {}).items() if key in nodes}
                value['revision'] = hashlib.sha256(json.dumps(graph, sort_keys=True).encode()).hexdigest()[:32]
            write(path, value, compact='\n' not in text.strip())
    print(('Out of date: ' if check else 'Updated: ') + ', '.join(stale) if stale else 'Up to date')
    return 1 if check and stale else 0


if __name__ == '__main__':
    sys.exit(main())
