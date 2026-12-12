"""Owns: the display cut mask for the map raster (called by scripts/integration/map-raster.mjs).

Reads JSON on stdin: {"polygons": [[[x, y], ...], ...], "navigable": [[[x, y], ...], ...]}.
Writes JSON on stdout: the measured wall-gap / corridor widths, the closing radius r derived from them, and the cut mask
polygons = union(block footprints) morphologically closed with radius r (buffer +r then -r), as rings per polygon.

Gap vs corridor classification (data-derived, no hand-picked width): for every pair of blocks closer than 90 units, the region
between them is the part of both polygons' buffers (distance/2 + 1) outside the blocks. If at least half of that region is navigable
(graph navigableAreas) and the pair is at least 20 units apart, the pair bounds a corridor; otherwise it is a wall gap.
Closing (buffer +r, then -r) bridges gaps narrower than 2r, so r = SAFETY * narrowestCorridor / 2 clears every wall gap below
that width and keeps at least a (1 - SAFETY) margin under the narrowest real corridor. Wider non-navigable spaces between blocks
(voids, wells) stay open; their count is reported. Does not own block selection (apps/web/components/blockFootprint.ts) or rendering.
"""
import itertools
import json
import sys

from shapely.geometry import MultiPolygon, Polygon
from shapely.ops import unary_union

NEAR = 90          # only pairs this close can bound a gap or corridor
MIN_CORRIDOR = 20  # nearer navigable pairs are door approaches between adjacent rooms, not corridors
MIN_REGION_AREA = 50  # ignore sliver regions when taking the extremes
SAFETY = .9        # closing bridges < 2r; 2r stays 10% under the narrowest corridor


def rings(polygon):
    return [[list(c) for c in polygon.exterior.coords]] + [[list(c) for c in hole.coords] for hole in polygon.interiors]


def main():
    data = json.load(sys.stdin)
    blocks = [Polygon(p).buffer(0) for p in data['polygons']]
    navigable = unary_union([Polygon(p).buffer(0) for p in data['navigable']]) if data['navigable'] else Polygon()
    gaps, corridors = [], []
    for a, b in itertools.combinations(blocks, 2):
        distance = a.distance(b)
        if not 0 < distance < NEAR:
            continue
        reach = distance / 2 + 1
        region = a.buffer(reach).intersection(b.buffer(reach)).difference(a).difference(b)
        if region.area < MIN_REGION_AREA:
            continue
        is_corridor = distance >= MIN_CORRIDOR and region.intersection(navigable).area / region.area >= .5
        (corridors if is_corridor else gaps).append(distance)
    narrowest_corridor = min(corridors, default=None)
    if narrowest_corridor is None:
        raise SystemExit('no corridor-bounding block pair found; refusing to guess a closing radius')
    radius = round(SAFETY * narrowest_corridor / 2 * 2) / 2
    closed_gaps = [g for g in gaps if g < 2 * radius]
    open_voids = [g for g in gaps if g >= 2 * radius]
    widest_gap = max(closed_gaps, default=0)
    union = unary_union(blocks)
    closed = union.buffer(radius).buffer(-radius)
    parts = list(closed.geoms) if isinstance(closed, MultiPolygon) else [closed]
    json.dump({
        'radius': radius, 'widestClosedGap': round(widest_gap, 2), 'narrowestCorridor': round(narrowest_corridor, 2),
        'wallGapPairs': len(closed_gaps), 'openVoidPairs': len(open_voids), 'corridorPairs': len(corridors),
        'rawArea': round(union.area), 'closedArea': round(closed.area),
        'polygons': [rings(part) for part in parts if not part.is_empty],
    }, sys.stdout)


main()
