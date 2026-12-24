# Deployment and physical kiosk configuration

## First Floor phase 1–2 reproduction and preview

Install the accepted source extractor separately from GF:

```powershell
python -m venv .venv-source-01
.venv-source-01/Scripts/python.exe -m pip install -r scripts/map-ingest/floors/01.requirements.txt
```

Install the shared semantic requirements in the pipeline Python environment. The source verifier automatically uses `.venv-source-01` when present. `SOURCE_PACK_REBUILD_COMMAND` can supply a JSON array of executable/arguments for another pinned environment. Source packs stay private; only prepared `master.svg` assets are published.

Floor-scoped `ingest`, `semantic`, `review:maps` and `pipeline` accept `--building B03 --floor 01`; omitted selectors retain GF behavior, and unsupported selections fail. Validation/preparation inspect every complete bundle. Example:

```powershell
npm.cmd run pipeline -- --building B03 --floor 01
npm.cmd run validate:data
npm.cmd run test:data
npm.cmd run typecheck
$env:WAYFINDING_FLOOR_ID = '01'
Remove-Item Env:WAYFINDING_KIOSK_ID -ErrorAction SilentlyContinue
npm.cmd run build
npm.cmd run start -- --port 3101
```

The current client exposes the configured floor only; interactive switching remains phase 3. Default configuration remains GF. First Floor requires a chosen source-supported start; a GF kiosk cannot supply its origin. Building registration configuration is `scripts/semantic-map/buildings/B03.json`; `generate.py --metadata-only` refreshes shared building metadata without regenerating GF geometry.

For isolated QA, set `QA_BASE_URL=http://localhost:3101` and `QA_ARTIFACT_DIR=artifacts/qa/floor-01`. Run `npm.cmd run test:e2e -- tests/e2e/floor-01.qa.spec.ts` and `npx.cmd e2e run tests/agentic/floor-01.e2e.ts --workers 1 --trace on`. The latter contains a separately reported model-dependent test; set `OPENAI_API_KEY` and optional `E2E_MODEL` to enable it. Never substitute a deterministic pass for model-driven coverage.

## Production build

Use Node.js 22.23+ and the committed lockfile. From the repository root:

```sh
npm ci
npm run typecheck
npm test
npm run test:data
npm run build
npm start
```

`prebuild` validates floor/content/graph contracts and copies `maps/B03/GF/master.svg` to `apps/web/public/maps/B03/GF/master.svg`. It does not require Python or access the source PDFs. `npm start` uses `next start apps/web --hostname 0.0.0.0`, normally port 3000; use `npm start -- --port 3001` to select another port. Run the process under your operating system's service/process supervisor. A local kiosk can use `http://localhost:3000`; a network installation should put its usual HTTPS reverse proxy in front of the Node server.

For deployment from a checkout, retain `node_modules`, `apps/web/.next`, `apps/web/public`, the root manifest/lockfile, and the Next.js configuration. This project currently uses Next's normal Node server, not a standalone-output package or static export. Source PDFs and full extraction JSON are audit inputs, not public assets. They are not in this repository. Before delivery run `npm run check:drawings` ([PRIVATE_DRAWINGS.md](PRIVATE_DRAWINGS.md)). Inter and Noto Sans Arabic are bundled locally, with no runtime font CDN request.

The CMS writes content overrides and uploaded room media to local disk by default. On deployments with ephemeral filesystems, mount persistent storage and set `WAYFINDING_CONTENT_STORE` to a durable JSON-file path (Ground Floor uses it as given, the other floors add `.01` and `.02` to it) and `WAYFINDING_MEDIA_STORE` to a durable directory writable by the Node process. Media upload is Node-runtime only; no object-storage provider is configured. Upload limits are 20 MB for a picture and 60 MB for a video (JPEG, PNG, WebP, AVIF, MP4 or WebM with matching filename extension and file signature). A reverse proxy in front of the app must let requests of at least 61 MB through (nginx: `client_max_body_size 61m`), or large videos fail.

In `/cms`, named color categories manage presentation colors independently of semantic room categories. Assign a category to the active room or selected rooms in bulk; renaming/recoloring updates every assignment. Unassign rooms before deleting their category. The sticky desktop preview shows unsaved changes immediately, with a room extrusion above the full destination card; narrow layouts stack these panels. Navigation/audio buttons are inactive in preview. Source geometry and names remain read-only, and missing geometry/WebGL produces an explicit drawing fallback.

Save draft persists content, categories and assignments together without changing the public app. Publish atomically publishes the same complete snapshot; public requests use only published groups and content. Stale saves return HTTP 409 and require reloading. Back up the complete override JSON (both content snapshots and `draftColorGroups`/`publishedColorGroups`) and media directory. Legacy files without group arrays remain readable as empty categories. Content/group requests remain bounded to 300 KB. No source pipeline run or floor enablement is needed for presentation changes.

## Big screens and visitor pages

Open a big screen with `/?screen=<id>`, for example `https://maps.example.com/?screen=entrance` (small letters, digits and dashes). `http://localhost:3000/` on the kiosk's own computer is a screen too. Any other address is a visitor's page and never resets by itself, so a screen opened by IP address or host name needs `?screen=`. A screen picks up published changes within 5 minutes, while nobody uses it, and reloads itself after a new build. The CMS tab "Venue settings" lists each screen and when it was last seen.

## Configuration

Optional environment variables are read by the server page **during production generation**. Set them before `npm run build`; rebuild after changing them. For local development, restart `npm run dev` after changing configuration.

| Variable | Default | Meaning |
| --- | --- | --- |
| `WAYFINDING_BUILDING_ID` | `B03` | An actually imported and registered building. |
| `WAYFINDING_FLOOR_ID` | `GF` | An actually imported and registered floor. |
| `WAYFINDING_KIOSK_ID` | The floor's sole kiosk, if exactly one exists | Select an existing kiosk record; does not create or confirm a position. |
| `WAYFINDING_VENUE_STORE` | `.data/venue/B03.json` | Shops, points, ads, offers, closures and venue settings (runtime). Keep it on storage that survives a restart, and back it up with `.data/`. |
| `WAYFINDING_ANALYTICS_STORE` | `.data/analytics` | Usage counts (runtime). Back it up with `.data/`. |
| `WAYFINDING_ANALYTICS` | on | `off` stops usage counting. |
| `WAYFINDING_PUBLIC_SERVER` | empty | `1` when the server can be reached from the internet: the admin password must then have 12 characters or more (runtime). |
| `PYTHON_EXECUTABLE` | Repository `.venv`, then system Python | Source regeneration only; absolute executable path supported. |
| `QA_BASE_URL` | `http://localhost:3000` | Browser-test target. |
| `QA_BROWSER_CHANNEL` | Playwright Chromium | Optional installed browser channel, for example `msedge`; omit for `npx playwright install chromium`. |

PowerShell configuration example:

```powershell
$env:WAYFINDING_BUILDING_ID = 'B03'
$env:WAYFINDING_FLOOR_ID = 'GF'
$env:WAYFINDING_KIOSK_ID = 'B03-GF-kiosk'
npm run build
npm start
```

POSIX shell equivalent:

```sh
WAYFINDING_BUILDING_ID=B03 WAYFINDING_FLOOR_ID=GF WAYFINDING_KIOSK_ID=B03-GF-kiosk npm run build
npm start
```

Unknown IDs fail the build. No coordinate or arbitrary node environment override exists. In the supplied source bundle, `B03-GF-kiosk` has `nodeId: null` and `status: "unknown"`; selecting that record does not establish a physical kiosk origin. Instead, `navigationDefaults.startRoomId` supplies the named Main Entrance planning origin. If a floor has multiple kiosks, select an explicit kiosk ID rather than relying on array order.

## Confirming a physical starting point

### Updating destination availability

Operational destination status is configured in `scripts/semantic-map/availability.json`, keyed by the source room code (for example `G-28`). Each entry must contain `status` (`available` or `unavailable`), non-empty English and Arabic `reason` text, and may include an opaque `configurationId`. Rooms omitted from this file retain the available default. The semantic generator copies these entries onto matching room records while preserving geometry, source evidence, door endpoints, and accessibility metadata.

After changing the file, regenerate and validate the canonical data, then rebuild and restart the service:

```powershell
python -X utf8 scripts/semantic-map/generate.py
npm run validate:data
npm run test:data
npm run build
```

An unavailable room remains searchable and its details remain visible, but it cannot be chosen as a route destination: the button on its card reads "Not available now" and the recorded reason is shown (D092). It can still be a starting point, because a visitor may be standing at its door. Restore availability by removing the room entry (or setting `status` to `available`) and rerun the same commands. Do not edit `data/buildings/B03/GF.json` by hand; it is generated output.

Confirm the kiosk's physical placement with facility staff and relate it to the current drawing. Record the evidence with the semantic generation/review inputs, add the correct graph node, and set that kiosk's `nodeId` and status only after verification. Update the generation source as well as generated JSON so a subsequent pipeline run does not erase the configuration. A confirmed kiosk must reference a confirmed node on the same building/floor; the validator enforces this.

The supplied B03 graph explicitly uses `routingPolicy: "drawing-based"`. Candidate source connections with unknown physical access can generate routes only after navigable-area and wall checks; closed links and unknown geometry remain excluded. The optional verified-accessibility filter still requires confirmed step-free evidence. Omitting the policy retains the stricter `verified-only` behavior. Confirm current public access, door restrictions and wheelchair access separately with facility staff. Add physical scale only with recorded calibration evidence, keeping floor and graph calibration synchronized. Without calibration, the UI shows “Route on floor plan” and turn instructions, not invented metre distances. Re-run the source pipeline, actual B03 journey tests and review before release. Algorithm and geometry tests do not establish current building conditions.

Starting-point precedence is a custom room, then a confirmed configured kiosk, then `navigationDefaults.startRoomId`. The default room is a planning origin and is never labeled as the physical kiosk or “you are here”. Clearing the custom choice restores that precedence. “Reset route / start” clears the destination, selection and custom start; a confirmed kiosk changes this button to “Reset to kiosk”. Room-specific `navigationNote` text explains qualified suite or landmark endpoints before instructions and in room details. Qualified arrivals refer to a mapped entrance or approach, not the room itself. `navigationPartial: true` on either endpoint labels the result “Partial route”: only the connected source-covered segment is drawn, and the UI does not claim the complete journey is shown.

## Local kiosk operation

1. Start the production Node service automatically at sign-in or boot, and wait for [localhost:3000](http://localhost:3000) to respond before opening the browser.
2. Launch a maintained Chromium/Edge browser in kiosk/fullscreen mode against that address. For example, on Windows: `msedge.exe --kiosk http://localhost:3000 --edge-kiosk-type=fullscreen`. Resolve the browser executable through your managed installation if it is not on PATH.
3. Verify the actual display and touch device: English/Arabic switch, RTL direction, search, keyboard focus, room selection, zoom/pan/reset, description speech, mute/stop and start/destination controls.
4. Install English and Arabic system speech voices where audio is required. On Windows: Windows + Ctrl + N, "Add legacy voices" (Windows 11) or "Add more voices" (Windows 10), "Add voices", choose Arabic, wait for the download, then close Chrome completely and open it again. Chrome has no Arabic voice of its own. Browser speech availability and automatic playback vary by device; the directory and room details remain usable without audio.
5. Exercise real B03 routes from the default entrance and from a custom room, in both languages. Check the route line and turn instructions, qualified arrival notes, reset behavior and the verified-accessibility unavailable state. Confirm the default origin is clearly distinct from the unconfigured physical kiosk and that no metre estimate appears without calibration.

WebGL is required for the 2.5D map; the keyboard directory remains the equivalent room selection path. This release is a local/network web application, not an offline PWA: keep the local service running. Test browser restart, power restoration and the actual kiosk zoom/accessibility settings before installation.

## Updating source evidence

Set `WAYFINDING_DRAWINGS_DIR` to the private drawings folder ([PRIVATE_DRAWINGS.md](PRIVATE_DRAWINGS.md)), install the pinned Python dependencies described in the README, and run `npm run pipeline`. Inspect `maps/B03/GF/inspection` and `data/buildings/B03/GF.semantic-review.png` in that folder, and the written source/semantic review before accepting generated changes. Run browser tests against the production server, including Arabic and mobile/touch layouts. Preserve unresolved evidence in `docs/KNOWN_ISSUES.md`; the build passing is not a claim of facility approval.
