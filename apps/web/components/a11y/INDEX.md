# a11y

The visitor accessibility quick actions (slice 1): a round button in the lower start corner of the map area that opens a panel of options, per visitor, kept in `sessionStorage` only (never sent anywhere). Decision: D027 in `docs/DECISIONS.md`. Evidence: `artifacts/perf/a11y-quick-actions-2026-12-13`.

Boundaries: nothing here owns routing, the map scene, captions text or the CMS switches. The kiosk reads settings through `a11y-store.ts` hooks; the CMS captions/voice switches still win (a visitor option is hidden when the building turned the feature off).

Always loaded (small):
- `QuickActions.tsx`: the button, the active-options badge, root attribute applier, idle timer wiring. Mounted by `../WayfindingApp.tsx` inside the map workspace.
- `a11y-store.ts`: external store (`useA11y`, `useMapTheme`, `useDomFilter`), sessionStorage persistence, lazy colour theme.
- `settings-model.ts`: option types, scales, defaults, sanitising, root data attributes, idle timer (pure).
- `ink-invert.ts`: shader tweak that lightens the drawing's ink lines in dark themes.
- `a11y-modes.css`: tokens (`--qa-*`) and the effect of every option, keyed on `data-a11y-*` attributes (no attribute, no rule).

Lazy (fetched on first use):
- `QuickActionsPanel.tsx` + `sections.tsx` + `controls.tsx` + `strings.ts` + `a11y-panel.css`: panel shell and content. D042: wide multi-column panel with compact rows, above the Low reach button (`--qa-z-panel`). Add a section by appending an object to `SECTIONS` in `sections.tsx` and its strings to `strings.ts`; the shell is not touched.
- `ReadingMask.tsx`: focus mask and guide line (transform-only updates from one passive pointermove listener).
- `IdleDialog.tsx`: the idle warning with countdown.
- `colour-modes.ts`: colour-vision and monochrome matrices, dark and yellow-on-black map palettes, DOM filter markup. Loaded only when a contrast or colour mode is on.

Alternative formats (slice 2, decision D028; evidence `artifacts/perf/a11y-braille-sign-2026-12-13`):
- `AltText.tsx` (always loaded, tiny): renders plain text while "Show Braille" and "Sign language" are off, else lazy-loads `AltRender.tsx`. Used by `../RouteCaptions.tsx` and the step list and destination line in `../WayfindingApp.tsx`.
- `AltRender.tsx` + `alt-text.css` (lazy): Braille line (`dir="ltr"`, `aria-hidden`) and/or sign pictures (`aria-hidden`, real text kept visually hidden). Recomputes only when text or language changes.
- `braille.ts` (lazy): UEB grade 1 and Arabic grade 1 transliteration, tables cited in its header.
- `sign-tokens.ts` (lazy): word sign, fingerspelling or plain character; fetches `public/sign/manifest.json` once. Pictures, licences and missing words: `apps/web/public/sign/` (ATTRIBUTION.md, sources.json). Signs need a Deaf reviewer (docs/KNOWN_ISSUES.md).

Keyboard and Braille-display access (slice 3, decision D029; evidence `artifacts/perf/a11y-orbit-keyboard-2026-12-13`):
- `KeyboardNav.tsx` + `kb-nav.css` (always loaded, about 2 KB gzip): skip links, destination search (input + button list), route summary with Start route, directions region (Next/Previous/Repeat/Where am I), polite announcements, focus recovery after reset. Mounted first in `../WayfindingApp.tsx`, which supplies `goToStep`. Strings: `kb*` keys in `packages/i18n`. Hidden until focus is inside it. `IdleDialog.tsx` closes on Escape and restores focus.

Tests: `tests/integration/a11y-keyboard-nav.test.tsx`, `tests/unit/a11y-*.test.ts` (braille, sign-tokens included), `tests/integration/a11y-alt-text.test.tsx`, `tests/integration/a11y-quick-actions.test.tsx`. CSS token check: `tests/unit/a11y-css-tokens.test.ts`.
- `lowReach` (D036): stored option (default off, one root attribute `data-a11y-low-reach`), switch in the Movement section and the quick-actions button label `lrAccess`. The mode itself lives in `components/low-reach/`; the old `reachMode` is separate.
