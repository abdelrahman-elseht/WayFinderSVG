# Index

Where things are in this repository. One line each. Start here, then open only what the task needs. Rules for code agents: `AGENTS.md`. Setup and commands: `README.md`.

## Mall features (start here for the current work)

| Path | What it is |
| --- | --- |
| `specs/004-mall-kiosk-features/spec-plan.md` | Plan of the 8 features: behaviour, decisions, tasks (ticked when done), Arabic summary |
| `specs/004-mall-kiosk-features/baseline.md` | Test failures that existed before this work |
| `docs/mall/base.md` | Venue file, screen or visitor page, screen updates, sign-in protection |
| `docs/mall/ad-screen.md` | Idle reset and ads |
| `docs/mall/phone-qr.md` | Phone page, QR codes, printing |
| `docs/mall/points.md` | Places without a block (ATM, exit, desk, QR, screen) |
| `docs/mall/shops.md` | Shops on blocks, logos (stored under 5 KB), coming soon |
| `docs/mall/roof-logos.md` | Logos on the blocks of the map, and how they stay fast |
| `docs/mall/quick-buttons.md` | Quick buttons (toilets, prayer room, ATM, security, exit) and the demo places command |
| `docs/mall/closures.md` | Closing a lift, an escalator or part of a corridor; one landing per lift and escalator |
| `docs/mall/offers.md` | Offers: the visitors' tab, the switch per shop, days, the CMS tab |
| `docs/mall/map-ground.md` | The 3D floor under the blocks, voids, grass and trees; what is assumed; speed |
| `docs/mall/analytics.md` | Anonymous usage counts and the Reports tab, with a demo numbers command |
| `docs/KNOWN_ISSUES.md` | Open problems and limits; the mall ones are under "Mall features" |

## Folders

| Path | What it is |
| --- | --- |
| `apps/web/app/` | Next.js pages (`/`, `/q/<point>`, `/r`, `/cms`, `/cms/print`, `/admin`) and API routes |
| `apps/web/components/` | UI: map, main screen and search (`search/`), language switch (`language/`), accessibility (`a11y/`, `low-reach/`), CMS (`admin/`, see its `INDEX.md`; `admin/venue/`), ads, idle, venue |
| `apps/web/lib/` | Logic without UI: stores, routing preparation, venue rules (`venue/`); see `INDEX.md` inside |
| `apps/web/public/` | Static files served to the browser |
| `packages/` | Shared packages: `map-engine` (types; `media.ts`: the pictures and videos of a room or shop), `routing`, `search`, `i18n`, `audio` |
| `data/buildings/B03/` | Rooms, graphs and review records per floor (mostly generated) |
| `content/B03/` | Room content (descriptions, photos) shipped with the app |
| `maps/`, `B03_Ground_Floor/`, `B03_First_Floor/`, `B03_Second_Floor/`, `2761-SOD-*.pdf` | Source drawings and their exports; keep as evidence |
| `scripts/` | Data pipeline, map extraction, setup, performance tools; `demo/` holds the demo venue and its invented clip (`demo-clip.webm`) |
| `tests/` | `unit/`, `integration/` (Vitest), `e2e/` (Playwright; each file says which server it needs), `fixtures/`, `qa/`, `agentic/` |
| `docs/` | Project documentation (list below) |
| `specs/` | Feature specs and plans, one folder each |
| `artifacts/` | Saved QA evidence and reports; large, not needed to run |
| `known-issues/` | Older issue records |

## Files at the root

| File | What it is |
| --- | --- |
| `README.md` | Setup, run, checks, layout |
| `AGENTS.md`, `memory.md`, `GATES.md` | Working rules and notes for code agents |
| `package.json` | npm scripts and dependencies |
| `setup.cmd`, `run.cmd`, `kiosk.cmd` | Windows: first setup, development server, production kiosk |
| `tsconfig.json`, `vitest.config.ts`, `playwright.config.ts`, `e2e.config.ts` | TypeScript and test settings |

## `docs/`

| File | What it is |
| --- | --- |
| `DECISIONS.md` | Why things are the way they are (D-numbers) |
| `DATA_CONTRACTS.md` | Shape of the data files, including "Venue file" |
| `DEPLOYMENT.md` | Running it on a server or kiosk, environment variables |
| `KNOWN_ISSUES.md` | Open problems and limits |
| `QA_REPORT.md`, `EXECUTION_LOG.md` | What was tested and done |
| `PROJECT_SPEC.md`, `RESUMPTION_PLAN.md` | Original scope and resume notes |
| `FLOOR_ONBOARDING.md`, `SOURCE_AUDIT.md`, `SEMANTIC_REVIEW.md`, `EXTERIOR_ACCESS_REVIEW.md` | Adding floors and checking source data |
| `ROUTE_SMOOTHING.md`, `navigation-v2/` | Route drawing and graph work |
| `navigation-editor-admin.md` | The `/admin` path editor |
| `handoffs/`, `research/` | Past handoffs and research |
- [quick-narrow.css](apps/web/components/quick/quick-narrow.css): narrow kiosk screen's buttons (D174); test [quick-narrow.test.tsx](tests/integration/quick-narrow.test.tsx)
- [place-sheet.css](apps/web/components/room-popup/place-sheet.css): the place card as a bottom sheet at 600 px or less (D176); test [place-sheet.test.tsx](tests/integration/place-sheet.test.tsx)
- [side-layout.css](apps/web/components/quick/side-layout.css): a phone on its side, the card and route at the side (D177); test [side-layout.test.tsx](tests/integration/side-layout.test.tsx)
- [WheelchairButton.tsx](apps/web/components/a11y/WheelchairButton.tsx) and [useHandheld.ts](apps/web/components/phone/useHandheld.ts): the phone's wheelchair button, no Low reach in the hand (D174, D175); test [low-reach-in-hand.test.tsx](tests/integration/low-reach-in-hand.test.tsx)
