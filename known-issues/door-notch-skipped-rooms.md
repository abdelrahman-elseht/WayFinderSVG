# Door notches skipped for 14 raised rooms

Symptom: these raised room blocks have no door notch on the map (D018, user decision 2026-12-13). Their room details still say the door location is unconfirmed.

Cause: the source door opening (`candidateConnections[].sourceDoorSegment` in `data/buildings/B03/<floor>.review.json`) does not lie on the block's own footprint edge, or there is no opening. A notch must come only from an opening on the block's own wall; none is derived from the route node.

Rule (scripts/semantic-map/door_openings.py): the opening midpoint must be within 1.0 drawing unit of the block's own footprint edge, no second own edge within 1.0, and no other room footprint within 1.0. Otherwise no `Room.doorOpening` is written.

Skipped, opening on a neighbouring block's wall or on no footprint edge (distance of opening midpoint to own footprint in drawing units):
- GF: G-06 (747), G-19 (390), G-20 (365), G-21 (497), G-23 (219), G-28 (81), G-40 (77).
- 01: F-12 (288), F-13 (189), F-27 (40).

Skipped, opening also on another room's footprint: GF G-44 (shared wall with G-47).

Skipped, raised stair room without any source door segment (open approach): GF G-17, 01 F-17 and F-57.

Fix path: review the source opening for each room (admin or source review), then rerun `python -X utf8 scripts/semantic-map/apply_door_openings.py`; the notch appears with no code change. Floor 02 has no skipped rooms (17 of 17 notched).

Evidence: artifacts/perf/door-notches-2026-12-13/notch-counts.json.
