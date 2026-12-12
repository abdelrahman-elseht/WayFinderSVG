# Slice D progress (fonts, icons, pin idle redraw) - DONE

Variable-font plan cancelled. Final decision: Windows system font, 0 KB.

## Done
- Fonts: `--font-ui: "Segoe UI",system-ui,Tahoma,sans-serif` defined once in globals.css `:root`; every family reference (globals, kiosk, admin cms/editor/first-floor-read-only) uses `var(--font-ui)`. All 8 @fontsource imports removed from layout.tsx; 4 font packages uninstalled (package.json/lock; `raster:maps` kept).
- Weights: 500 -> 400, 600 -> 700 everywhere; page.tsx inline 700 unchanged. grep-weights-after.txt: 0 matches.
- Font network (Playwright, dev :3912, 1920x1080, main screen): before en 5 files / 145,584 B, ar 12 / 345,100 B; after 0 / 0 in both. Static estimate before: font-files-before.json (16 files, 364,088 B).
- lucide-react: already tree-shaken in production chunks (23 icon defs for 25 imports); no change. See lucide-check.md.
- RouteEndpointPin: idle invalidate calls over 2 s (120 frames, demand loop): before 120, after 0 (pin-invalidate.json). Bob now runs only while frameloop is 'always' (route playback), where it is unchanged; on demand it rests at the hover height. Tests updated in route-endpoint-pin.test.tsx, new route-endpoint-pin-idle.test.tsx.
- typecheck.log: exit 0. vitest.log: 3 files, 25 tests pass (pin x2, published-transition-routing).
- Screenshots: screenshots/{before,after}-{en,ar}.png, {before,after}-en-route.png.

## Not done / caveats
- Full `npx vitest run` crashed with a Node heap OOM (vitest-full-run-oom.log); only the relevant subset was run.
- Idle pin no longer bobs on a static map (required to reach 0 idle redraws); visual during playback is identical.
- No production build run (per instructions); lucide check used an existing build from earlier today.
- Segoe UI appearance depends on the kiosk being Windows 10/11.
