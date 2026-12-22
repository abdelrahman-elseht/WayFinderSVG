# Shops on blocks

<div dir="rtl" lang="ar">من لوحة التحكم تحط محل على أي بلوك: اسم ولوجو وصورة ووصف وحالة (مفتوح، قريبًا، شاغر)، ويظهر للزائر بدل بيانات الغرفة.</div>

## What it does
- CMS Shops tab, floors GF, 01 and 02: add a shop to a block, name (one language is enough), category (the nine existing ones), logo, photo, description, status, clear. Clearing lists what will be removed.
- Search, lists, roof name, card, speech and route steps show the shop. Nothing of the previous occupant is left. The name shows exactly as typed. The drawing data is never changed.
- `coming-soon`: shows its name and badge but cannot be a destination. `vacant`: no name, out of the lists. Rooms marked unavailable cannot be destinations either (this includes G-28 Clinic). Coming-soon and unavailable rooms can still be a start.
- Logos: upload a PNG, JPEG, WebP or AVIF. The browser fits it whole in 192 px, keeps its transparency and stores it in under 5 KB (5000 bytes) at the highest quality that fits. The line under the upload shows both sizes. Shown on the card, in lists and on the block's roof ([roof-logos.md](roof-logos.md)).

## How it was made
Plan phase 4, tasks T401 to T406, branch `feat/mall-shops`, merged into `feat/mall-kiosk-features` (7b9c49a). Decisions D090 to D092. Under 5 KB per logo: D150, branch `claude/wonderful-cerf-crhvdn`.

## Files (under `apps/web/`)
| File | Role |
| --- | --- |
| `lib/apply-places.ts` | Applies shop records to the floor data once |
| `lib/destination-block.ts` | The one answer to "may a visitor be sent here?" |
| `lib/venue/places.ts`, `room-tags.ts` | Rules of the records |
| `components/admin/venue/tabs/ShopsTab.tsx` | CMS tab |
| `lib/media-compress/logo.ts`, `clean-edges.ts`, `components/PlaceLogo.tsx` | Logo compression and display |
| `lib/published-floors.ts`, `lib/content-store.ts` | Floor 02 in the CMS |

## How to try it
1. Set up as in `docs/mall/base.md`.
2. In `/cms`, Shops tab: choose a block, "Add a shop here", type a name, add a logo, Publish.
3. Reload the map and search for the name. Set the status to Coming soon to see that it cannot be chosen.

Tests: `tests/unit/apply-places.test.ts`, `media-compress-logo.test.ts`; `tests/integration/shops-tab.test.tsx`, `shops-visitor.test.tsx`; `tests/e2e/logo-and-card-audio.qa.spec.ts` (real uploads in a browser).
