# Pipeline diff

Method: `scripts/semantic-map/apply_door_openings.py` rewrote data/buildings/B03/{GF,01,02}.json in place (round trip proven byte-identical without the field). Compared with the pre-change copies in `before/` (taken from the clean working tree).

- GF: rooms with doorOpening 36; everything else identical to before: true; GF.graph.json byte-identical: true; GF.review.json byte-identical: true
- 01: rooms with doorOpening 39; everything else identical to before: true; 01.graph.json byte-identical: true; 01.review.json byte-identical: true
- 02: rooms with doorOpening 17; everything else identical to before: true; 02.graph.json byte-identical: true; 02.review.json byte-identical: true

Note: a full `npm run pipeline` / `npm run semantic` was started for GF and rewrote committed data (graph +64k lines, content/B03/GF.json lost authored signLanguageVideo entries): the generators are stale relative to committed authoring data. That output was discarded (restored from the pre-run copies / git blob) and the floor 01 and 02 runs were stopped before writing. generate.py and floor_01.py still call attach_door_openings so a future regeneration emits the field.
