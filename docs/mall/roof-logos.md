# Logos on the blocks

<div dir="rtl" lang="ar">لوجو المحل أو المكان بيظهر على سطح البلوك نفسه في الخريطة، جنب الاسم. بيتشغل ويتقفل لكل بلوك من لوحة التحكم، تبويب المحلات.</div>

## What it does
- A shop's logo (Shops tab) shows on its block by itself. A block without a shop can have its own logo.
- "Show the logo on the block" switches it off for one block. The card and the lists keep the logo.
- Changes follow Publish like any other. Clearing a shop switches the roof logo on again for the next one.
- Vacant blocks show none. "Coming soon" always stays beside the logo.

It is **not** the toilet sign: that is a 3D model in the code, the same on every toilet block (`landmarkModels.ts`). A logo is an uploaded picture. The two keep clear of each other.

## Logo, name or both
Sizes on screen, decided per block and again at each of the three zoom steps:

1. Logo (22 px or more) with the name (8 px or more): above it, or at the side where reading starts (right in Arabic).
2. Logo alone, if the roof has no room for both.
3. Smaller: logo 14 px with name 6 px. Mostly phones that show the whole floor.
4. Name alone; or a 14 px logo alone when the name would be under 8 px.

A toilet's name is never replaced by a logo. A text chosen by staff (name, code or both) always stays; a name hidden by staff leaves the logo.

With a logo on every block at 1920x1080, tier 1: GF 32 both, 10 logo alone, 3 name alone; 01: 31, 9, 4; 02: 17, 0, 0.

## Only the logo, no background
No plate, box or frame stands behind a logo on the map or in the lists. The card shows it in a round picture, as social media do (D152).

- **On a block:** a logo gets a thin outline of its own shape only when more than a quarter of it would vanish on that roof (contrast under 2:1): white on a pale roof, gold on gold. Most logos have none. A selected block turns navy, so its logo is checked again against navy.
- **On the card:** a flat white circle with a thin grey line and no shadow, half on the photo and half below it. The logo fills it by its real shape and is never cut. Beside it: the name, the place under the name, Offers at the far end. A white logo gets a dark circle. Mirrored in Arabic. In the wide Low reach card the circle stands on the photo's side edge.
- **A card without a logo**, or whose logo does not load, has the name on the photo as before.
- **In lists:** only a white logo gets a contour.
- High contrast and forced colours hide the names on the map, as before, but keep the logos.

## How it was made
Branch `feat/map-roof-logos` from `feat/mall-kiosk-features` 15f9f7f. Decisions D130 and D152 (no plate, card).

| File (under `apps/web/`) | Role |
| --- | --- |
| `lib/apply-places.ts` (`roofLogoOf`) | Whose logo a block shows; sets `Room.roofLogo` |
| `lib/venue/room-tags.ts` | `roomTags[id].logo` and `roofLogo: false` |
| `components/map-render/roofTextLayout.ts` | Place and size, together with the name |
| `components/map-render/RoofLogos.tsx` | When they load, and the zoom step |
| `components/map-render/roofLogoAtlas.ts` | Loading, outlines, one texture per floor |
| `components/map-render/roofLogosModel.ts` | One mesh per floor |
| `components/PlaceLogo.tsx`, `place-logo.css` | The logo on the card and in lists |
| `components/logoTone.ts` | Would a logo vanish on a colour, and how it fills the circle. No three.js, so lists stay light |
| `components/map-render/brokenLogos.ts` | A file that does not load: back to the plain name, tried again later |
| `components/admin/venue/roof-logo/` | The CMS switch and upload |

The names leave the room for the logos from the first frame, so nothing moves when the pictures arrive.

## Speed
Production build, Chrome with software rendering, 3G (1.6 Mbit/s, 150 ms), CPU slowed 4x, median of 3 runs (phone: 2). The drawing of a real graphics card was not measured.

| | No logos | 14 logos (GF) | A logo on every block |
| --- | --- | --- | --- |
| Screen: map shows | 5.7 s | 6.2 s | 5.9 s |
| Screen: logo files, all three floors | 0 | 21 KB | 160 KB (106 files) |
| Screen: mean frame while zooming | 156 ms | 156 ms | 167 ms |
| Phone: map shows | 5.9 s | 5.8 s | 5.6 s |
| Phone: logo files, its floor only | 0 | 18 KB | 47 KB (34 files) |
| Phone: mean frame while zooming | 57 ms | 58 ms | 57 ms |

The spread between runs of the same page (5.5 to 6.6 s) is larger than any difference in the first row, so the logos do not delay the map in a way this could show. The logos themselves appear 2 to 6 s after the map in this slow profile.


- One draw call more for all logos of a floor. 45 logos are one 1456x1456 texture, about 11 MB on the graphics card with its smaller copies.
- Files load once the floor shows: the floor on show first, then the others. A phone asks only for the floor it shows.
- 192 px stays sharp at 1080p and 4K, also with five zoom presses at 4K, so the stored size was not raised.

## How to try it
`npm run demo:seed` ([quick-buttons.md](quick-buttons.md)), then `/?screen=demo`: three shops and the Lounge on GF carry invented logos.

Tests: `tests/unit/roof-logos.test.ts` (every block of the three floors, both languages, screen and phone), `tests/integration/shops-tab.test.tsx`, `tests/e2e/roof-logos.qa.spec.ts`.
