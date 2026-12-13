"""Owns: the source door opening recorded per raised room block (Room.doorOpening), used only to cut a display notch.
Shared by generate.py (GF) and floor_01.py (01, 02). Does not own: routing, door nodes, or notch geometry (apps/web/components/blockFootprint.ts).
Contract: docs/DATA_CONTRACTS.md "Door openings". Decision: docs/DECISIONS.md D018.
"""
import math

ON_EDGE_TOLERANCE = 1.0  # drawing units: opening midpoint must lie this close to the block's own footprint edge


def _is_raised(room):
    # Same rule as roomBlockHeight in apps/web/components/blockFootprint.ts: flat circulation is not a raised block.
    import re
    return not (room['category'] == 'circulation' and not re.match(r'^stairs?\b', room['name']['en'], re.I))


def _footprint(room):
    return room.get('polygon') or (room.get('displayFootprint') or {}).get('polygon')


def _seg_dist(p, a, b):
    dx, dy = b[0] - a[0], b[1] - a[1]
    length2 = dx * dx + dy * dy
    t = max(0.0, min(1.0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / length2)) if length2 else 0.0
    return math.hypot(a[0] + t * dx - p[0], a[1] + t * dy - p[1])


def _edge_distances(point, ring):
    return [_seg_dist(point, ring[i], ring[(i + 1) % len(ring)]) for i in range(len(ring))]


def qualify(room, segment, other_rings):
    """Return (qualifies, reason). The opening must sit on this block's own edge and on no other footprint."""
    ring = _footprint(room)
    if not ring:
        return False, 'no footprint, so no raised block'
    if len(segment) != 2:
        return False, 'source door segment is not a two-point opening'
    mid = [(segment[0][0] + segment[1][0]) / 2, (segment[0][1] + segment[1][1]) / 2]
    dist = _edge_distances(mid, ring)
    nearest = min(range(len(dist)), key=dist.__getitem__)
    if dist[nearest] > ON_EDGE_TOLERANCE:
        return False, f'opening midpoint {dist[nearest]:.1f} from own footprint edge (lies on a neighbouring wall or no footprint edge)'
    n = len(ring)
    adjacent = {nearest, (nearest + 1) % n, (nearest - 1) % n}
    if any(d <= ON_EDGE_TOLERANCE for i, d in enumerate(dist) if i not in adjacent):
        return False, 'opening midpoint also near a second, non-adjacent footprint edge'
    for code, other in other_rings:
        if code != room['code'] and min(_edge_distances(mid, other)) <= ON_EDGE_TOLERANCE:
            return False, f'opening also on the footprint of {code}'
    return True, None


def attach_door_openings(rooms, connections, floor_id):
    """Add Room.doorOpening to qualifying raised rooms (mutates rooms) and return a per-room report."""
    by_room = {}
    for connection in connections:
        if connection.get('sourceDoorSegment') and connection['roomId'] not in by_room:
            by_room[connection['roomId']] = connection
    rings = [(r['code'], _footprint(r)) for r in rooms if _footprint(r)]
    report = []
    for room in rooms:
        if not _is_raised(room) or not _footprint(room):
            continue
        connection = by_room.get(room['id'])
        if not connection:
            report.append(dict(code=room['code'], notched=False, reason='no source door segment'))
            continue
        segment = [[round(v, 3) for v in p] for p in connection['sourceDoorSegment']]
        ok, reason = qualify(room, segment, rings)
        report.append(dict(code=room['code'], notched=ok, reason=reason))
        if ok:
            room['doorOpening'] = dict(
                segment=segment, geometryStatus='candidate',
                provenance=[dict(source=f'data/buildings/B03/{floor_id}.review.json#graphReview/candidateConnections/{room["id"]}/sourceDoorSegment', page=1, status='candidate',
                                 note='Source door opening on this block\'s own footprint edge; display notch only. Door location, access and accessibility remain unconfirmed.')])
    return report
