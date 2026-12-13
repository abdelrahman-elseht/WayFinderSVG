# Slice C reader map: public floor bundle

Survey date 2026-12-13, read-only. Field inventory and byte shares: `fields.json` (class per key path, from `classify.mjs`). Bytes: `savings.md`.

## Module scope

- **Browser (public app):** `apps/web/components/WayfindingApp.tsx` and its imports: `DestinationDetails.tsx`, `SignLanguageDialog.tsx`, `RoomContentPresentation.tsx`, `TransitionChoiceDialog.tsx`, `routePlayback.ts`, `FloorMap.tsx` (dynamic), `map-render/*`, `mapBlocks.ts`, `blockFootprint.ts`, `palette.ts`, `RouteEndpointPin.tsx`, `apps/web/lib/multi-floor-navigation.ts`, `apps/web/lib/map-raster.ts`; `packages/routing/src/*` (`findRoute`, `visual-route.ts`, `geometry-safety.ts`); `packages/search/src`; `packages/map-engine/src/color-groups.ts` (`presentationColor`, imported as a value).
- **Admin only:** `components/admin/*` (NavigationEditor, editor-model, CmsEditor, AdminFloorView, FirstFloorReadOnly), `app/admin`, `app/cms`, `RoomBlockPreview.tsx` (dynamic import from CmsEditor only).
- **Server only:** `apps/web/lib/navigation-store.ts`, `content-store.ts`, `public-navigation-bundle.ts`, `app/api/*`, `app/page.tsx`, and `packages/map-engine/src/validate.ts` / `registry.ts` (validation at source load and inside the route).
- **Dead code:** `components/MapTransitionMarkers.tsx` has no importer.

## Two response channels

1. **API** `GET /api/navigation/[floorId]` (`route.ts`): `{ revision, bundle: { floorData, graph, contents } }`, after `publicNavigationBundle` removes `graph.adminAuthoring` and appends `?v=` to `mapAsset`. Loaded lazily by `WayfindingApp.tsx:75-96`.
2. **Initial page payload** (`page.tsx:44-58`): `floorBundle = publicMapBundle(bundle)`, which keeps **full `floorData` (rooms with provenance and displayFootprint) and full `contents`**, but trims graph to elevator/escalator nodes with no edges, walls or areas. Plus `floorDirectories` (`PublicRoomSummary`: no polygon, no provenance). **Stripping only in `publicNavigationBundle` would leave provenance in this payload.**

## Field -> readers

Class key: **runtime** = browser reads it; **HARD GATE** = route safety input, keep; **unused-browser** = no browser reader (server validation or admin only); **admin-only**; **browser-dead** = read only on a path the public app never takes; **server-only** = removed before the response.

### Top level and building/floor

| Path | Class | Browser readers | Server / admin readers |
|---|---|---|---|
| `revision` | runtime | `WayfindingApp.tsx:82,88,96` (ETag/409 handling) | `route.ts` (`publicNavigationRevision`) |
| `floorData.building.id` | runtime | `WayfindingApp.tsx:49,84` | `public-navigation-bundle.ts:17` |
| `floorData.building.name`, `.floorIds` | unused-browser | none | `validate.ts`, `registry.ts` |
| `floorData.floor.id` | runtime | `WayfindingApp.tsx:49,53,68,83,91,127` | `public-navigation-bundle.ts:17` |
| `floorData.floor.name` | runtime | `WayfindingApp.tsx:391,402`; `DestinationDetails.tsx:41` | none |
| `floorData.floor.buildingId` | runtime | `DestinationDetails.tsx:41` | `validate.ts` |
| `floorData.floor.viewBox` | runtime | `FloorMap.tsx:152-153` | `validate.ts` |
| `floorData.floor.mapAsset` | runtime | `FloorMap.tsx:154,157-159,229-231`; `WayfindingApp.tsx:211,339` | `public-navigation-bundle.ts:19` (adds `?v=`) |
| `floorData.floor.level`, `.metersPerUnit`, `.calibrationStatus` | unused-browser | none (routing uses `graph.metersPerUnit`/`graph.calibrationStatus`) | `validate.ts` |
| `floorData.schemaVersion` | unused-browser | none | `validate.ts` |

### Rooms (`floorData.rooms[]`)

| Path | Class | Browser readers | Server / admin readers |
|---|---|---|---|
| `id`, `code`, `buildingId`, `floorId`, `name`, `category`, `centroid`, `aliases`, `public`, `contentRef`, `doorNodeId` | runtime | `WayfindingApp.tsx:28,132,135,137,144,151,154`; `search/src/index.ts:57-63` (code, name, aliases); `FloorMap.tsx:186-187` (centroid); `MapLabelProjector.tsx:34-35`; `DestinationDetails.tsx:38` | `navigation-store.ts:33-34` (doorNodeId) |
| `polygon` | runtime | `blockFootprint.ts:10`; `mapBlocks.ts:9-11` | `validate.ts:162-190` |
| `geometryStatus` | runtime | `DestinationDetails.tsx:42`; `mapBlocks.ts:11`; `FloorMap.tsx:120` | `validate.ts:162` |
| `displayFootprint` (object) and `displayFootprint.polygon` | runtime | `blockFootprint.ts:10` (used only when `polygon` is null) | `validate.ts:173-181` |
| `navigationPartial`, `navigationNote` | runtime | `WayfindingApp.tsx:155`; `DestinationDetails.tsx:43` | `navigation-store.ts`, `validate.ts` |
| `displayFootprint.geometryStatus` | unused-browser | none | `validate.ts:177` |
| `displayFootprint.provenance` (+ `.note`, `.source`, `.page`, `.status`) | unused-browser | none | `validate.ts:178-183` (required on source) |
| `provenance` (+ children) | unused-browser | none | `validate.ts:193-195` (required on source) |
| `geometryRef` | unused-browser | none | `validate.ts:162,189-190` |
| `availability` (GF only) | unused-browser | none (no UI wiring) | `validate.ts:39,165` |
| `adminEndpointHistory` | not present in served data | none | `validate.ts`, `types.ts` |

### Kiosks, defaults, map features

| Path | Class | Browser readers | Server / admin readers |
|---|---|---|---|
| `kiosks[]` (`id`, `buildingId`, `floorId`, `status`, `nodeId`) | runtime | `WayfindingApp.tsx:41,112,146-147` | `navigation-store.ts:39-40` |
| `navigationDefaults.startRoomId` | runtime | `WayfindingApp.tsx:42,149` | `navigation-store.ts:41` |
| `mapFeatures[].id`, `.polygon`, `.geometryStatus` | runtime | `FloorMap.tsx:165`; `mapBlocks.ts:15-16`; `blockFootprint.ts:15-21` | `validate.ts:149` |
| `mapFeatures[].kind`, `.name`, `.accessibility`, `.connectedFloorIds`, `.buildingId`, `.floorId` | unused-browser | none | `validate.ts:149`, `types.ts` |
| `mapFeatures[].provenance` (+ children) | unused-browser | none | `validate.ts:149` (required on source) |

### Graph (`graph`)

| Path | Class | Browser readers | Server / admin readers |
|---|---|---|---|
| `graph.walls` | **HARD GATE** | `routing/index.ts:75` (cache fingerprint); `geometry-safety.ts:68-69,72,87,100,110,118` (route segments must not cross walls); `visual-route.ts:107`; `multi-floor-navigation.ts:95` (copied into `floorConstraints`) | `validate.ts` |
| `graph.navigableAreas` | **HARD GATE** | `routing/index.ts:76`; `geometry-safety.ts:70,84,87,99,101`; `visual-route.ts:107,113`; `multi-floor-navigation.ts:96` (route points must stay in the navigable union) | `validate.ts` |
| `graph.routingPolicy`, `graph.metersPerUnit`, `graph.calibrationStatus`, `graph.status` | runtime | `routing/index.ts:15,21-22,73,117-118,127,244,272`; `geometry-safety.ts:81,84,88`; `multi-floor-navigation.ts:86` (sets `routingPolicy`) | `validate.ts` |
| `graph.nodes[]` (`id`, `buildingId`, `floorId`, `point`, `type`, `roomId`, `transitionId`, `transitionName`, `transitionAccessibility`, `transitionRestriction`, `status`) | runtime | `routing/index.ts:78-79,133,141-146,244-246`; `visual-route.ts:94,123-125`; `multi-floor-navigation.ts:41-77` | `navigation-store.ts:30-45` |
| `graph.nodes[].adminReview` (+ children) | admin-only | none | `components/admin/NavigationEditor.tsx`, `editor-model.ts`; `validate.ts` |
| `graph.edges[]` (all 12 fields) | runtime | `routing/index.ts:82-83,141-174`; `visual-route.ts:95,116,126-131`; `multi-floor-navigation.ts:38,117-123` | `validate.ts` |
| `graph.adminAuthoring` | server-only | none (removed before response) | `public-navigation-bundle.ts:16` |
| `graph.floorConstraints` | runtime, client-built | built client-side, `multi-floor-navigation.ts:94-97`; read by `geometry-safety.ts:71-81`, `visual-route.ts:108-111` | not served: the public bundle does not contain it |

### Contents (`contents[]`)

| Path | Class | Browser readers | Server / admin readers |
|---|---|---|---|
| `id`, `description`, `image`, `imageAlt` | runtime | `WayfindingApp.tsx:137,142`; `RoomContentPresentation.tsx:16-18`; `DestinationDetails.tsx:36` | `content-store.ts` |
| `placeholder` | unused-browser | none (`isPlaceholderVideo` in `RoomContentPresentation.tsx:3-8` uses `signLanguageVideo.language/transcript`, not this flag) | `components/admin/CmsEditor.tsx:157` (admin checkbox); `validate.ts:200`; `types.ts:133` |
| `presentation.stickerLabel` | runtime | `map-render/labelModel.ts:8-10`; `MapLabelProjector.tsx:35` | `RoomBlockPreview.tsx:44,53` (admin) |
| `presentation.blockColor` | runtime | `mapBlocks.ts:12` -> `color-groups.ts:28` | `content-store.ts:120` (resolves it) |
| `presentation.colorGroupId` | browser-dead | `color-groups.ts:27` is reached with `groups = []`: `FloorMap.tsx:164` and `mapBlocks.ts:8` pass none | `color-groups.ts:20`, `RoomBlockPreview.tsx:52` (admin). Not present in the served data at all |
| `signLanguageVideo` (object) | runtime | `WayfindingApp.tsx:138,140,404`; `DestinationDetails.tsx:33,40`; `RoomContentPresentation.tsx:6,19-21`; `SignLanguageDialog.tsx:46-90` | `validate.ts` |
| `signLanguageVideo.url`, `.poster`, `.language` | runtime | `SignLanguageDialog.tsx:79,84,89`; `RoomContentPresentation.tsx:8,19-20` | `validate.ts` |
| `signLanguageVideo.transcript` | runtime | `RoomContentPresentation.tsx:8` (hides placeholder videos), `SignLanguageDialog.tsx:46,90` | none |
| `signLanguageVideo.captions[]` (`src`, `language`, `label`, `default`) | runtime | `SignLanguageDialog.tsx:85`; `RoomContentPresentation.tsx:21` | `validate.ts` |

## Must not strip (routing hard gates and runtime inputs)

- `graph.walls` and `graph.navigableAreas`: validity of every route segment (AGENTS.md: "must stay in the graph's navigable-area union and have no contact with supplied wall segments"). Both are checked on the client, in `geometry-safety.ts` and `multi-floor-navigation.ts`. Together they are 47% of the GF body (raw), 67% of 01, and 92% of 02. Gzip marginal cost: 92K GF, 272K 01, 181K 02.
- `graph.nodes`, `graph.edges` (all fields), `graph.routingPolicy`, `metersPerUnit`, `calibrationStatus`, `status`.
- `rooms[].polygon`, `displayFootprint.polygon` (fallback footprint), `centroid`, `doorNodeId`, `navigationPartial`, `navigationNote` (bilingual partial-route note, AGENTS.md).
- `contents[].description`, `image`, `imageAlt`, `signLanguageVideo.*` used at runtime, `transcript` (used by `isPlaceholderVideo`).
- `geometryStatus` on rooms and map features (candidate/unknown status, AGENTS.md).

## Strip candidates (no browser reader)

- Set A (no browser reader, nothing runs on these fields in the public app): `rooms[].provenance`, `rooms[].displayFootprint.provenance`, `mapFeatures[].provenance`, `rooms[].geometryRef`, `rooms[].displayFootprint.geometryStatus`, `graph.nodes[].adminReview`, `contents[].placeholder`.
- Set B (no browser reader; may back a planned feature, product decision): `mapFeatures[].kind/name/accessibility/connectedFloorIds/buildingId/floorId`, `rooms[].availability`.
- Set C (tiny, under 150 bytes per floor): `schemaVersion`, `floor.level/metersPerUnit/calibrationStatus`, `building.floorIds/name`, `contents[].presentation.colorGroupId` (absent from the served data).

Validation runs on the full source inside the route before `publicNavigationBundle`, so stripping the public output does not weaken validation. The client does not validate the bundle.

## Decisions for the owner

1. Provenance is evidence (AGENTS.md: "Preserve original evidence and provenance"). Removing it from the public payloads does not touch the source files, but it does remove the evidence trail from what the browser receives. Confirm this is acceptable before stripping.
2. `availability` is validated and admin-editable but has no UI reader. Confirm whether it is planned before stripping.
3. The initial page payload (`publicMapBundle`) must get the same strip, or provenance still ships in the HTML.
