"""Compile reviewed corridor traces and short source-door approaches into an editable graph."""
from collections import defaultdict
import heapq
import math

from shapely.geometry import LineString, Point
from shapely.ops import unary_union


def compile_routes(rooms, context, cfg, domain, walls):
    building, floor = cfg['buildingId'], cfg['floorId']
    prefix = f'{building}-{floor}'
    nodes, edges, evidence, missing = [], [], [], []
    point_nodes = {}

    def coordinate(point):
        return tuple(round(float(v), 5) for v in point)

    def safe(a, b):
        if a == b:
            return domain.covers(Point(a))
        line = LineString([a, b])
        return domain.covers(line) and not walls.intersects(line)

    def node_at(point, room=None):
        if room is None and point in point_nodes:
            return point_nodes[point]
        node_id = room['id']+'-approach' if room else f'{prefix}-center-{len(nodes):03}'
        node = dict(id=node_id, buildingId=building, floorId=floor, point=list(point),
                    type='door' if room else 'junction', status='candidate')
        if room:
            node['roomId'] = room['id']
        else:
            point_nodes[point] = node_id
        nodes.append(node)
        return node_id

    def connect(a, b, points, kind):
        assert safe(*points), points
        edges.append(dict(id=f'{prefix}-center-edge-{len(edges):03}', **{'from': a, 'to': b},
            floorId=floor, pathType=kind, distance=math.dist(*points), distanceUnit='map-unit',
            accessibility='unknown', restriction='unknown', status='candidate', bidirectional=True,
            geometry=[list(p) for p in points]))

    # Node true intersections of the reviewed polylines. Keep the source edits
    # on their original spines, so the Workshop can move individual controls.
    network = unary_union([LineString(points) for points in cfg['corridorSpines']])
    lines = list(network.geoms) if network.geom_type == 'MultiLineString' else [network]
    segments = [(coordinate(a), coordinate(b)) for line in lines for a,b in zip(line.coords, list(line.coords)[1:])]
    for a,b in segments:
        assert safe(a,b), f'Centerline leaves the reviewed corridor at {a} to {b}'
    splits = [{a,b} for a,b in segments]
    spurs = []
    for room in rooms:
        code = room['code']
        if code in cfg['excludedRoomCodes']:
            room['navigationNote'] = cfg['unsupportedNotes'][code]
            missing.append(dict(code=code, reason='The room or independent doorway is unresolved in source.'))
            continue
        marker = Point(room['centroid'])
        circulation = code in cfg['circulationCodes']
        face = next((face for face in context['polys'] if face.contains(marker)), None)
        portals = []
        if circulation:
            portals.append((coordinate(marker.coords[0]), None, 0))
        elif face is not None:
            override = cfg['endpointOverrides'].get(code)
            for seal in context['seals']:
                if (override and seal['id'] != override['arcPathId'] or
                        not override and face.boundary.distance(seal['line']) > 1):
                    continue
                a,b = seal['portal']
                if override and override.get('pairedArcPathId'):
                    other = next(s for s in context['seals'] if s['id'] == override['pairedArcPathId'])
                    hinge, meeting = other['portal']
                    assert math.dist(b, meeting) < 1, 'Double door leaves do not meet'
                    b = hinge
                    seal = {**seal, 'portal': [a, b], 'pairedArcPathId': other['id']}
                width = math.dist(a,b)
                center = [(a[i]+b[i])/2 for i in range(2)]
                normal = [-(b[1]-a[1])/width, (b[0]-a[0])/width]
                for offset in (6, 10, 15, 22):
                    for sign in (-1, 1):
                        approach = coordinate([p + sign*offset*n for p,n in zip(center, normal)])
                        if override or not face.covers(Point(approach)):
                            portals.append((approach, seal, offset))
        options = []
        for approach, seal, offset in portals:
            for index, (a,b) in enumerate(segments):
                line = LineString([a,b])
                point = Point(approach)
                projected = coordinate(line.interpolate(line.project(point)).coords[0])
                if circulation:
                    if point.distance(Point(projected)) < 100 and face is not None and face.covers(Point(projected)):
                        nearby = [xy for xy in splits[index] if math.dist(xy, projected) <= 14 and face.covers(Point(xy))]
                        target = min(nearby, key=lambda xy: (math.dist(xy, projected), xy)) if nearby else projected
                        options.append((point.distance(Point(projected)), index, target, None, None))
                    continue
                nearby = sorted(splits[index], key=lambda xy: (math.dist(xy, projected), xy))
                targets = [xy for xy in nearby if math.dist(xy, projected) <= 14] + [projected]
                for target in targets:
                    distance = math.dist(approach, target)
                    if 0 < distance < 105 and safe(approach, target):
                        options.append((offset + math.dist(approach, projected), index, target, approach, seal))
                        break
        if not options:
            room['navigationNote'] = dict(en='No continuous corridor approach is resolved in the source plan.',
                                          ar='لا يوضح المخطط نقطة اقتراب متصلة بالممر.')
            missing.append(dict(code=code, reason=room['navigationNote']['en']))
            continue
        _, index, target, approach, seal = min(options, key=lambda option: (option[0], option[1], option[2]))
        splits[index].add(target)
        note = dict(en='Route ends at the mapped corridor approach. Door access is unverified.' if seal else
                    'Route ends inside the labeled circulation area.',
                    ar='ينتهي المسار عند نقطة الاقتراب في الممر. لم يتم التحقق من الدخول.' if seal else
                    'ينتهي المسار داخل مساحة الحركة المسماة في المخطط.')
        note = cfg['endpointOverrides'].get(code, {}).get('note', note)
        room['navigationNote'] = note
        reference = (f"maps/{building}/{floor}/source/{seal['sourceId']}.json#{seal['id']}" if seal
                     else f'scripts/semantic-map/floors/{floor}.json#/corridorSpines')
        room['provenance'].append(dict(source=reference, page=1, status='candidate', note=note['en']))
        evidence.append(dict(roomId=room['id'], kind='source-door-approach' if seal else 'mapped-circulation-approach',
            sourceDoorSegment=seal['portal'] if seal else None, sourceReference=reference, qualification=note,
            point=approach or target))
        if seal and seal.get('pairedArcPathId'):
            evidence[-1]['pairedArcPathId'] = seal['pairedArcPathId']
        spurs.append((room, target, approach))
    for (a, _), points in zip(segments, splits):
        ordered = sorted(points, key=lambda point: math.dist(a, point))
        for start,end in zip(ordered, ordered[1:]):
            connect(node_at(start), node_at(end), [start,end], 'corridor')
    for room, target, approach in spurs:
        center = node_at(target)
        if approach is None and not any(n.get('roomId') for n in nodes if n['id'] == center):
            next(n for n in nodes if n['id'] == center)['roomId'] = room['id']
            room['doorNodeId'] = center
        elif approach is not None:
            room['doorNodeId'] = door = node_at(approach, room)
            connect(door, center, [approach,target], 'door')
        else:
            raise ValueError(f'Circulation room shares an approach: {room["code"]}')
    adjacency = defaultdict(list)
    for edge in edges:
        a,b,d = edge['from'], edge['to'], edge['distance']
        adjacency[a].append((b,d))
        adjacency[b].append((a,d))
    pairs, disconnected = [], []
    endpoints = [room for room in rooms if room['doorNodeId']]
    for i, room in enumerate(endpoints):
        start = room['doorNodeId']
        distances = {start: 0}
        queue = [(0,start)]
        while queue:
            distance, key = heapq.heappop(queue)
            if distance != distances[key]:
                continue
            for target, leg in adjacency[key]:
                total = distance + leg
                if total < distances.get(target, math.inf):
                    distances[target] = total
                    heapq.heappush(queue, (total,target))
        for other in endpoints[i+1:]:
            end = other['doorNodeId']
            if end in distances:
                pairs.append(dict(start=start, end=end, distance=round(distances[end], 6)))
            else:
                disconnected.append([room['code'], other['code']])
    return nodes, edges, evidence, missing, dict(method='Source-reviewed straight corridor centerlines',
        pairs=pairs, disconnectedPairs=disconnected)
