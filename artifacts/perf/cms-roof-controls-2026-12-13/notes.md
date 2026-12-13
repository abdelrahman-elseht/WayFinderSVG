# CMS roof-name controls (2026-12-13), decision D022

Fields: RoomContent.presentation.roofText { color?, hidden?, content?: name|code|both, size?: smaller|normal|larger }, all optional.
Fallbacks: name = wrapped/shrunk name, else code, else none; both = name+code, else name, else code, else none; code = code or none. Size scales only the max font (0.8 / 1 / 1.25), never below the 9 px minimum, every quad still verified inside the footprint.
Custom colour applies in every roof state; contrast shown on roof, hover roof and selected roof (warning only). No single colour reaches 4.5:1 on both a pale roof and the dark selected roof (0B356F), so any custom colour on a pale roof warns for at least one state; the message names the failing states.
Preview: RoofNames with fixedTier, layout planned at the 1080p kiosk default zoom (1496x733 canvas), so it equals the kiosk tier-0 layout (checked in cms-flow/results.json).
Evidence: overflow-check.json (0 of 64084 glyph corners outside, 252 floor/lang/tier/resolution/variant sets incl. larger on every room), cms-flow/ (22 checks, screenshots, video), ui-flow/ (ALL PASSED), hashes.json, vitest.log.
Caveats: content-store test: 2 tests time out at 5 s (same as before; 1-3 vary by machine load); typecheck currently fails only in two untracked files of another agent (tests/unit/door-leaf-*.test.ts), clean before they appeared; CMS flow published to a throwaway store (WAYFINDING_CONTENT_STORE on E:), .data untouched.
