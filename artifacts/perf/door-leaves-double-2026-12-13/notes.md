# Double doors (D023 revised, 2026-12-13)

Form: two leaves per door notch, each half the cut span, hinged at the two outer ends of the opening, both swung outward 30 degrees symmetrically. Pair rule: both outward; if either collides (overlap > 0.3 square units against all block footprints incl. own block, and equipment envelopes) both inward; if that collides both closed. Not source-backed (illustrative), same as the single-leaf version.

Colour: mapPalette.door #3949AB (royal blue). Forced-colors stays #000000. The selected room's two leaves use mapPalette.doorSelected #7986CB through the per-instance colour of the same InstancedMesh (no extra draw call, 1 door draw call per floor in probe.mjs), because #3949AB is 1.55:1 against the navy selected roof #0B356F; #7986CB is 3.47:1. Forced colors ignores the shade (leaves stay black).

Contrast token ratios: contrast.json (same WCAG method as the single-leaf contrast.json). Token vs floor 7.30, corridor 6.43, category roofs 5.73 to 6.31, hover 4.64, selected 1.55 (shade 3.47). The rendered (lit) colour is darker than the token; rendered ratios were not re-sampled. In the dpr3 crop the leaves read clearly against floor and roofs; on the selected block the lighter leaves are visible against the dark front wall.

Counts: collision-check.json. GF 36 doors / 72 leaves, 01 39 / 78, 02 17 / 34; all outward, 0 inward, 0 closed, 0 collisions.
Perf: perf.json.
