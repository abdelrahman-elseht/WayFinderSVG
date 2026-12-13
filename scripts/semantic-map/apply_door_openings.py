"""Adds Room.doorOpening to already-generated floor data without regenerating anything else.
Reads data/buildings/B03/<floor>.json and its .review.json (graphReview.candidateConnections[].sourceDoorSegment), applies
door_openings.attach_door_openings, and rewrites only that field. Idempotent. Run: python -X utf8 scripts/semantic-map/apply_door_openings.py [GF 01 02]
Why it exists: generate.py/floor_01.py also call attach_door_openings, but committed floor/graph/content data carries later authoring that a
full regeneration would overwrite, so the field is applied in place.
"""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from floor_context import ROOT, read_json, write_json
from door_openings import attach_door_openings


def apply(floor_id):
    path = ROOT / f'data/buildings/B03/{floor_id}.json'
    floor = read_json(path)
    for room in floor['rooms']:
        room.pop('doorOpening', None)
    review = read_json(f'data/buildings/B03/{floor_id}.review.json')
    report = attach_door_openings(floor['rooms'], review['graphReview']['candidateConnections'], floor_id)
    write_json(path, floor)
    return report


if __name__ == '__main__':
    for floor_id in sys.argv[1:] or ['GF', '01', '02']:
        report = apply(floor_id)
        print(floor_id, sum(r['notched'] for r in report), 'notched;', 'skipped', [(r['code'], r['reason']) for r in report if not r['notched']])
