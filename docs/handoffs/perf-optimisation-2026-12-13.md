# Continuation prompt: kiosk performance optimisation (2026-12-13, third handoff)

Paste everything below the line into a new Claude Code session opened in `F:\projects\WaySvgOpt`.

---

You are continuing work on branch `opt/optimisation01` of this wayfinding kiosk app. Read `AGENTS.md`, `apps/web/AGENTS.md`, then this file. The previous handoff (`docs/handoffs/perf-optimisation-2026-12-12.md`) holds the working rules; they still apply:
- Orchestrate only: Sonnet subagents (medium) implement, Haiku subagents (high) do read-only/measurement. Every brief has a measurable goal, scope/out of scope, and evidence in a named folder under `artifacts/perf/`. Verify their work yourself before reporting or committing.
- Never write to C:. TEMP/TMP = `E:\tmp\waysvg`. Never git checkout/reset/stash/clean. Full `npx vitest run` is not allowed (memory); run files one at a time.
- `npm run build` overwrites tracked `apps/web/public/maps/B03/01/master.svg` (and `master.display.svg`, `apps/web/lib/map-raster-manifest.json` line endings/hash). Back up first, restore after; working copy sha256 must be `2f4336069efcbd85fbb9d54507fd0cd208d8bd9adca4641a7bccbde2894df0a8` (backup at `E:\tmp\waysvg\master-01-backup.svg`).
- git has no user identity on this PC: commit with `git -c user.name="abdelrahman-elseh" -c user.email="abdelrahman-elseht@users.noreply.github.com" commit ...`. Ask the user before each push. Exclude `.tmp-*.json`, `.data/navigation/*.lock`, untracked `.data/navigation/B03-GF.json.02*`, `.playwright-cli/`, `apps/web/.next-*/`, `artifacts/perf/baseline-2026-12-12/trace-route.json`.

## Done and pushed (origin opt/optimisation01)
- `d037f11` map raster 35 KB, system font, routing slice A (0 parity diffs over 15,356, 13-43x faster), render loop slice B (D016, D017, D019, D020).
- `4b1bc26` door notches (Room.doorOpening, GF 36 / 01 39 / 02 17, 14 skipped in known-issues), roof names fitted on roofs (D021), CMS roof-text controls (D022), survey evidence (zoom options, slice C fields, vitest memory).
- `a8954e8` royal-blue double doors (#3949AB, #7986CB on the selected room, D023); selected roof text always white, custom colour for normal/hover only (D022).

## User decisions waiting to be applied
- Map raster: 4096x2048 at full quality (~84 KB per floor) instead of 2048/35 KB; cap the zoom buttons to the same max as scroll zoom (OrbitControls maxZoom 160). Do it together with the edge cut (remove wall lines around blocks and the outer envelope from the raster, keep door gaps, corridors, columns), one raster regeneration, update D016, send before/after crops. Evidence for options: `artifacts/perf/zoom-options-2026-12-13/`.
- Slice C: do NOT strip provenance/admin fields from payloads (user chose skip).
- Vitest: proposed fix `maxWorkers: 4` in vitest.config.ts (peak 3273 MB to 1351 MB); three test files write tracked artifacts on every full run (floor-01.qa, navigation-v2-routing.qa, live-data.qa). Evidence: `artifacts/perf/vitest-oom-2026-12-13/`. 10 files fail alone (list there); 4 traced as stale (admin-floor-view button label, public-navigation-bundle x2: CRLF SVG hash and old lift point, map-blocks G-19 door point); others uninvestigated.

## STOPPED MID-WORK (user said stop until the usage limit resets)
1. **Slice C (shrink 3D bundle, 924 KB raw / 245 KB gzip baseline)**. Agent stopped early. Left: `artifacts/perf/slice-c-bundle-2026-12-13/` (analyze-before/, build-before.log, sha-checks.log, attribute.mjs) and one uncommitted edit: `apps/web/next.config.mjs` adds `productionBrowserSourceMaps: process.env.SLICE_C_MAPS === '1'` (for analysis; keep or remove deliberately). The tracked SVG and raster manifest were restored by the orchestrator after its build. Restart from the brief goals: >=25% smaller kiosk 3D JS or a table proving what remains; main-thread script time and long tasks at load before/after on a production build at 6x; JSON parse of /api/navigation/<floor> moved to a worker only if it makes a long task > 50 ms; UI flow 3 passes (`artifacts/perf/roof-names-2026-12-13/scripts/ui-flow.mjs`) + CMS preview smoke; D024.
2. **Follow view prototype (user asked for it BEFORE slice C finishes)**: car-navigation chase camera behind the route arrow during playback (perspective, ~35-45 degree pitch, smoothed heading, rooms blocking line of sight fade to ~30%, cross-floor rise and settle, back to overview at end, disabled with reduced motion, "Follow view" toggle off by default + `?follow=1`). Agent stopped before writing any file. Deliver 3 videos (GF turns, GF to 01, same route with it off), fps at 6x on/off, 0 idle invalidates when off, unit tests for the camera math. Evidence folder `artifacts/perf/follow-view-2026-12-13/`. Run it in parallel with slice C, coordinating edits in FloorMap.tsx / WayfindingApp.tsx (re-read before edit, keep edits minimal).

## Still to do after those
- Final measurement on a fresh production build at 6x, 1080p and 4K vs `artifacts/perf/baseline-2026-12-12/` (measure.mjs waits for `[data-testid="floor-map"][data-drawing-ready="true"] canvas`), then validate:data, test:data, typecheck, targeted vitest, UI flow.
- Raster 4096 + edge cut + zoom cap (above).
- Leftovers: add `@jsquash/avif` as a devDependency (stop resolving from F:\projects\Compression); round-buffer artefacts at concave corners (try mitre join); stale admin-floor-view test label; vitest maxWorkers fix and the writer tests; room details text for doors still says location unconfirmed (keep).
- Scratch to clean when convenient: `E:\tmp\waysvg\sandbox` (1.6 GB vitest survey copy), `apps/web/.next-*` build dirs.

## Update (later 2026-12-13): uncommitted work in the tree since a8954e8
- Slice C done (D024): KioskCanvas + three src alias; 3D chunks 945 to 776 KB (-18%, target 25% missed); main-thread gain unproven. Evidence slice-c-bundle-2026-12-13.
- Follow view + map scrubber done and verified by orchestrator (typecheck, scrubber/route-scrubber/kiosk-catalogue/visual-playback/multifloor tests pass), D025. Videos are SwiftShader-recorded and visibly choppy (~7 distinct fps); real-GPU smoothness measurement proposed, user said "not now" (see memory smoothness-evidence).
- Directions audit: turns 0 wrong; GF graph disconnected (1,232 of 2,809 pairs unroutable, data task); 44% of routes pass another room's door point.
- Route cache fingerprint fix (slice A regression, instructions.test 22/22 now): agent still running the parity compare (artifacts/perf/route-fingerprint-fix-2026-12-13); confirm 0 mismatches and speed before committing.
- Captions + voice + CMS switches (user: simpler but meaningful steps; voice mix of short phrases, priority, slowdown <= 25%): implemented, NOT fully verified. Steps median 21 to 9; 0 voice overlaps; required cues spoken 91.4% en / 90.3% ar (target 100% not met); duration median +0-1.7%, max +25%. Open: multifloor-wayfinding had 2 failures (fix unconfirmed), content-store timeouts, size ~4.4-4.8 KB (over 4 KB), D026 and DATA_CONTRACTS settings entry missing, evidence videos stale, no CMS-flow/idle proof. Evidence captions-voice-2026-12-13.
- Next: verify the above, then ask the user to commit and push.
