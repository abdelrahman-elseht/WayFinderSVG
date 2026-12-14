# Integration scripts

- `pipeline.mjs` coordinates floor ingestion, review and data validation.
- `map-raster.mjs`, `map_cut_mask.py` and `map_display_filter.py` prepare the display raster, cut mask and display-only drawing edits (D045).
- `validate-selftest.mjs` checks data validation with intentional faults.
- `extract-gf-seating.mjs` reproduces the reviewed GF seating inventory from the read-only master SVG. Run with `--check` to verify the checked-in JSON.
- `extract-columns.mjs` reproduces the reviewed freestanding concrete column footprints from the three read-only master drawings. Run with `--check` to verify the floor JSON files.
