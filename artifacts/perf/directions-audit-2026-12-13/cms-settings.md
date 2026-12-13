# Where a site-wide captions toggle and voice toggle could live

## What exists today (measured by reading the code)

- **No site-wide settings store.** Nothing in the CMS or the kiosk holds a building-level flag.
- **Per-floor room content store**: `apps/web/lib/content-store.ts`. Holds `draft` and `published` room content, plus color groups, per floor (`GF`, `01`). File: `.data/content-overrides/B03-<floor>.json` (override with `WAYFINDING_CONTENT_STORE`). Writes use a lock file, an atomic temp-file rename, and a revision check (`StaleContentRevisionError`). Floor-scoped, so a building-wide flag would be an awkward fit.
- **Navigation store**: `apps/web/lib/navigation-store.ts`. Per-floor navigation snapshot at `.data/navigation/B03-GF.json` (and `.01`, `.02`). Not an editing surface for site options.
- **Source defaults**: `data/buildings/B03/GF.json` `navigationDefaults.startRoomId` (source data, not CMS-editable, and only the start room).
- **Admin surfaces**: `apps/web/app/cms/page.tsx` (CMS page, `adminAuthorized`), `apps/web/components/admin/CmsEditor.tsx` (room content), `apps/web/app/api/admin/content/route.ts` (GET and POST, same-origin check, revision), `apps/web/app/api/admin/navigation/route.ts`, `apps/web/lib/admin-auth.ts`.
- **Public load path**: `apps/web/app/page.tsx` (`force-dynamic`) calls `publishedContent()` and `publishedNavigation()` on the server and passes props to `WayfindingApp`. This is where a published settings value would enter the kiosk.
- **Kiosk voice state**: `apps/web/components/WayfindingApp.tsx` line 129 `const [muted, setMuted] = useState(false)`. `setMuted` is never called, so there is no visitor toggle and no persisted value. The TTS adapter `packages/audio/src/index.ts` (`setMuted`) is wired to that state.
- **Kiosk captions**: none. The only `aria-live` region on the kiosk (`WayfindingApp.tsx` line 449) announces room selection.

## Recommendation

Add a small building-level settings document, separate from the per-floor content store, and copy its pattern:

1. `apps/web/lib/kiosk-settings-store.ts`: draft and published `{ captionsEnabled: boolean; voiceEnabled: boolean }` for building `B03`. Store at `.data/settings/B03-kiosk.json` (env override `WAYFINDING_SETTINGS_STORE`). Reuse the lock, atomic write and revision approach from `content-store.ts`. Extract the private `acquireLock` and atomic-write helpers into a shared module first, so the two stores do not diverge.
2. `apps/web/app/api/admin/settings/route.ts`: GET and POST, with the same `sameOrigin` and `adminAuthorized` checks and a revision check as `api/admin/content/route.ts`.
3. `apps/web/app/page.tsx`: read `publishedSettings()` on the server and pass it as a prop (like `floorOptions`) to `WayfindingApp`. Use it as the initial value for captions and voice, instead of the hard-coded `useState(false)`.
4. Admin UI: two switches with a draft/publish step on the CMS page (`apps/web/app/cms/page.tsx`), not inside `CmsEditor`, which is per room.

Why not the content store: it is per floor and holds room text, so a building flag would have to live in the GF file and would be lost if someone regenerates content from source. Why not `navigationDefaults`: it is source data and is replaced when the pipeline runs.

Not verified here: the admin page authentication path was read, not exercised. No file was changed.
