# Roof names: design notes (2026-12-13)

## What was built
Room names lie flat on each block roof (replacing the floating DOM labels). Files: apps/web/components/map-render/{roofTextLayout,roofPlan,roofNamesModel,roofInk,RoofNames,labelModel}. Decision record: docs/DECISIONS.md D021.

- Footprint to text box: dominant edge direction (length-weighted, folded to a quarter turn); the polygon is rasterised in that frame into a grid whose cells tile the bounding box; free cells are cells fully inside the polygon; an integral image answers 'does a w x h rectangle fit'. Per candidate the largest font is found by trying the max font, then the minimum, then 8 bisection steps, in both orientations (along the edge, or turned 90 degrees). The box is placed at the fitting position nearest the distance-weighted centre of the free area, then slid toward that centre as far as an exact polygon test allows. L-shaped blocks therefore get text in the thicker arm, not the bounding-box centre (unit test).
- Orientation: baseline is always on the right half of the screen (never upside down); a turned layout wins only if it gives a >25% larger font than the along-edge layout.
- Candidates: name on 1, 2, 3 lines (word-boundary split minimising the widest line, logical order so Arabic wraps correctly), the same plus a code line, code alone. The richest layout within 8% of the best font wins (fewer lines first, name+code before name alone); a font below the legibility minimum disqualifies a candidate; no candidate left means no text. Every placed line quad is verified with an exact quad-in-polygon test (corners inside, no polygon vertex inside, no edge crossing) and the font shrinks 4% per retry if not.
- Legibility minimum: smaller-axis em of 9 px at the layout scale (text lies on a plane squashed to 0.81 by the camera, so a horizontal baseline em is about 11.1 px, the same as the survey's 11 px). 9 px is the user's 9-10 px range and matches the old 10 px DOM label after squash; going lower made code unreadable in the screenshots I checked. Maximum 14 px (fixed in world units from tier 0, so capped text grows only with zoom). Bold 700 system font (Latin); Arabic renders regular on Windows (accepted). Name+code uses the code at 0.88 em.
- Zoom tiers (hysteresis): layouts are computed at 1x, 1.7x and 3x of the default-fit camera zoom (tiers 1 and 2 are planned 400 ms after the first paint, cached per floor+language+canvas size). The tier switches up at its threshold and down at 90% of it. Names are hidden below 0.78x of the default-fit zoom (shown again at 0.83x) because they would be under the minimum size.
- Text is one merged quad mesh (one draw call), a single-channel atlas texture (white glyphs on black, R8, mipmapped, 40 px font), and a tiny ShaderMaterial (ink colour per vertex, alpha from the atlas). Never raycast, so a click on the text hits the block. Ink: brand navy, else white, else black, whichever first reaches WCAG 4.5:1 on the roof colour; the selected (dark navy) and hovered roofs switch their text ink through the vertex colours, no rebuild. Forced-colors: component renders nothing; names stay in the directory. Layout is keyed by floor+language+canvas size+content; GPU resources are disposed when the model changes or on unmount.
- Keyboard and screen readers: unchanged. DOM labels were tabIndex -1, the directory list and the aria-live selection announcement carry access (ui-flow run checks the live region text after a roof click).
- Dev/test hook: window.__roofNames (labels per tier with layout, polygon and colour; project(id) screen point; drawCalls(); renderFrames()). Not present in production builds.

## Counts at default zoom 1920x1080 (tier 0; canvas 1496x733)
Format: full name one line / wrapped / name+code / code only / none.

| floor | counts |
|---|---|
| GF | en: 7 / 7 / 12 / 9 / 10 (of 45) ; ar: 11 / 5 / 14 / 6 / 9 (of 45) |
| 01 | en: 3 / 2 / 12 / 18 / 9 (of 44) ; ar: 2 / 6 / 16 / 11 / 9 (of 44) |
| 02 | en: 3 / 2 / 12 / 0 / 0 (of 17) ; ar: 4 / 0 / 12 / 1 / 0 (of 17) |

Blocks with text none at default zoom (en; ar is the same set on GF and 01 except where noted in fit-counts.json):
- GF: G-10, G-12, G-13, G-21, G-34, G-35, G-36, G-37, G-39, G-49
- 01: F-19, F-30, F-38, F-41, F-43, F-44, F-46, F-48, F-59
- 02: 

Zoomed tiers (fit-counts.json tiers 1 and 2): GF en none 10 -> 1 -> 0, 01 en none 9 -> 1 -> 0, 02 none 0 throughout. 4K (3840x2160) GF en: none 0.
Corridors (10 ids from map-label-policy) and rooms without a footprint (GF 9 of 54, 01 10 of 54, 02 8 of 25) get no roof text; they remain in the directory. No flat circulation block has a footprint in the data, so flat roofs are not a case today.

## G-10, G-39, G-40 (GF; fixed 11 px DOM labels were the worst case in the survey)
- G-10: none at default zoom and at tier 1; code at 11.5 px (ar) or wrapped name at 9.4 px (en) at tier 2 (zoom 3x of default).
- G-39: none at default; name at 11.9 px (en) / 13.4 px (ar) from tier 1.
- G-40: code only at 12.0 px (en) or name at 11.2 px (ar) at default; name from tier 1.
So at default zoom G-10 and G-39 show nothing (too small for even the code at 9 px) and appear when zoomed in.

## Contrast
contrast.json: min ratio 7.19 over all 7 palette roofs plus hover and selected roof colours; unit test roof-ink.test.ts also covers arbitrary CMS colours. Ratios are against the unlit palette value; roofs are rendered lit, so the real roof pixel is slightly different, ink is unlit.

## Not met or caveats
- 9 to 10 of 45 GF blocks and 9 of 44 floor-01 blocks show no text at default zoom (documented above); they gain text on zoom.
- Dev server: 3921 (the other agent's) disappeared mid-run, so evidence from the second half came from my own dev server on 3922 (stopped by PID afterwards).
- Door notches (other agent): blockFootprint.ts/data were being changed during my runs, so I cannot say whether notches were in the footprints measured. The layout reads block.polygon at runtime and the check used the same polygons the renderer got; re-run scripts/collect.mjs then analyse.mjs after the notch work lands to refresh overflow-check.json.
- e2e specs were updated for the new mechanism but not run.
- Screenshots are from headless Chromium with SwiftShader, not the kiosk GPU.
