# Mall base: venue file, screens, updates

<div dir="rtl" lang="ar">الأساس اللي كل فيتشرز المول مبنية عليه: ملف واحد للمكان بمسودة ونشر، والفرق بين الشاشة الكبيرة وصفحة الزائر، وتحديث الشاشات لوحدها.</div>

## What it does
- **Venue file** `.data/venue/B03.json`: shops, points, ads, offers, closures and venue settings. One draft, one Publish (closures have no draft). Shape and rules: `docs/DATA_CONTRACTS.md` "Venue file".
- **CMS**: `/cms` has the tabs Shops, Points, Ads, Reports and Venue settings. Closures and Offers are registered but hidden (`ready: false`).
- **Screen or visitor page**: `/?screen=<id>`, or `/` on localhost, is a screen. Everything else is a visitor page and never resets by itself.
- **Updates**: a screen asks `GET /api/venue` shortly after it starts and every 5 minutes, and applies changes while nobody uses it. New code means a full reload.
- **Sign-in**: repeated wrong passwords are slowed down, never locked out. A store lock left by a power cut is taken over after 30 s.

## How it was made
Plan phase 0, tasks T001 to T007, branch `feat/mall-base`, merged into `feat/mall-kiosk-features`. Decisions D064, D065, D066 in `docs/DECISIONS.md`. The test baseline was recorded first (`specs/004-mall-kiosk-features/baseline.md`).

## Files (under `apps/web/` unless noted)
| File | Role |
| --- | --- |
| `lib/venue/*.ts` | Types and rules, one file per section |
| `lib/venue-store.ts`, `lib/atomic-file.ts` | Reading, writing, locking |
| `lib/venue-response.ts`, `app/api/venue/`, `app/api/admin/venue/` | Public and CMS API |
| `lib/venue/publish-steps.ts` | Server work done on Publish |
| `components/venue/VenueProvider.tsx`, `lib/venue-updates.ts` | Venue data in the app and updates |
| `lib/page-role.ts`, `lib/screen-presence.ts` | Screen or visitor, last time each screen was seen |
| `components/admin/venue/` | CMS frame and tabs |
| `lib/admin-auth.ts`, `lib/admin-request.ts`, `proxy.ts` | Sign-in |

## How to try it
1. `npm ci`, copy `apps/web/.env.example` to `apps/web/.env.local`, set the admin user and password.
2. `npm run build`, then `npm start`.
3. Open `http://localhost:3000/cms`, change something in Venue settings, Save draft, then Publish.
4. Open `http://localhost:3000/` as the screen. Use a throw-away `WAYFINDING_VENUE_STORE` if the real data must not change.

Environment variables: `docs/DEPLOYMENT.md` (`WAYFINDING_VENUE_STORE`, `WAYFINDING_PUBLIC_SERVER`).

## Checked together
After the ads, shops and points were merged (43a7dfb), one Chrome run (software rendering) published a shop, a coming-soon shop, a vacant block, an ad and three points through the CMS. The screen started at its own point; routes to the shop, to the ATM and to an exit on another floor worked; the coming-soon shop could not be chosen and the vacant block was not listed; ads played, a touch woke the screen, and it was back at its own point. Typecheck, data checks and build passed, and Vitest had no failure beyond the baseline.
