# Slice A routing optimisation: final state (2026-12-13)

Nothing committed. All source edits are in the working tree.

Results
- typecheck: exit 0 (typecheck.log). Only fix this session: `diagnosticBundle(contents: FloorBundle['contents'])` in apps/web/app/api/navigation/[floorId]/route.ts.
- Parity: 15356 cases, 0 mismatches (parity-report.json; also 0 key-by-key differences between parity-before.json and parity-after.json).
- Speed (findRoute median): GF 13.5x, 01 14.7x, 02 42.6x, cross-floor 15.7x. See speed.md. No immutable-graph marker was needed.
- Tests (tests/ folder logs): routing 44/44, visual-route 19/19, multifloor-navigation 4/4, published-navigation-caching 4/4, visual-route.qa 2/2, published-transition-routing 10/10.
- Failing, NOT slice A:
  - tests/unit/public-navigation-bundle.test.ts, 2 of 4: (1) test hashes the working-tree apps/web/public/maps/B03/GF/master.svg (3d86edac...) but the hardcoded sourceMapRevision GF value '96108092be9fe309' equals the sha of the HEAD blob; slice A did not touch the GF entry (it only added '02'); the svg working copy differs from HEAD (line endings or edits by other work). (2) lift marker point expected 2487.03,1310.45 but 01.graph.json (uncommitted user data edit) now has 2511.09,1311.26.
  - tests/integration/map-blocks.test.ts, 1 of 4: expects a G-19/G-20/G-21 door node point from GF.graph.json that the uncommitted data edits moved (2641.99,1618.06 expected, 2640.74,1623.05 found). mapBlocks.ts diff is another agent's blockFootprint refactor; no routing code involved.
- validate:data exit 0; test:data exit 0 (validate-data.log, test-data.log).
- docs/DECISIONS.md not edited; proposed entry in decisions-entry.md.
