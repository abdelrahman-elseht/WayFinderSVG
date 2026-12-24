# a11y

The visitor accessibility quick actions (slice 1): a round button in the lower start corner of the map area that opens the panel "What would help you?" (D-academy-2), per visitor, kept in `sessionStorage` only (never sent anywhere). Decision: D027 in `docs/DECISIONS.md`. Evidence: `artifacts/perf/a11y-quick-actions-2026-12-13`.

Boundaries: nothing here owns routing, the map scene, captions text or the CMS switches. The kiosk reads settings through `a11y-store.ts` hooks; the CMS captions/voice switches still win (a visitor option is hidden when the building turned the feature off).

Always loaded (small):
- `QuickActions.tsx`: the button, the active-options badge, root attribute applier, silent idle reset wiring (no dialog, D049). Mounted by `../WayfindingApp.tsx` inside the map workspace.
- `a11y-store.ts`: external store (`useA11y`, `useMapTheme`, `useDomFilter`), sessionStorage persistence, lazy colour theme.
- `settings-model.ts`: option types, scales, defaults, sanitising, root data attributes, idle timer (pure).
- `ink-invert.ts`: shader tweak that lightens the drawing's ink lines in dark themes.
- `a11y-modes.css`: tokens (`--qa-*`) and the effect of every option, keyed on `data-a11y-*` attributes (no attribute, no rule).

Always loaded also: `cards-model.ts` (pure): what each of the seven choice cards sets, how cards combine, what turning one off undoes (only what the card set; a change by hand stays), the colour pick and the lift rule. The store keeps the card state under its own sessionStorage key; `a11yStore.set` is the "by hand" path, `toggleCard`/`pickColour` the card path.

- `UniversalAccessIcon.tsx`: the Accessibility mark on the button (the wheelchair marks Low reach and the wheelchair card).

Lazy (fetched on first use):
- `QuickActionsPanel.tsx` + `card-art.tsx` + `strings.ts` + `a11y-panel.css`: dialog shell, header (reset all, language switch, Done), quick row (text size, voice, directions as text), the cards and the "More options" tile.
- `WheelchairButton.tsx` + `wheelchair-button.css`: the wheelchair card as an always-visible button on a screen in the hand (`../phone/useHandheld.ts`), where there is no Low reach (D-academy-6).
- `sections.tsx` + `controls.tsx`: everything under "More options". A rare setting is added by appending to `SECTIONS` and `strings.ts`. All sizes are em of `--acc-u`, layout steps are container queries, so larger text means fewer columns.
- `ReadingMask.tsx`: focus mask and guide line (transform-only updates from one passive pointermove listener).
- `colour-modes.ts`: colour-vision and monochrome matrices, dark and yellow-on-black map palettes, DOM filter markup. Loaded only when a contrast or colour mode is on.

Alternative formats (slice 2, decision D028; evidence `artifacts/perf/a11y-braille-sign-2026-12-13`):
- `AltText.tsx` (always loaded, tiny): renders plain text while "Show Braille" and "Sign language" are off, else lazy-loads `AltRender.tsx`. Used by `../RouteCaptions.tsx` and the step list and destination line in `../WayfindingApp.tsx`.
- `AltRender.tsx` + `alt-text.css` (lazy): Braille line (`dir="ltr"`, `aria-hidden`) and/or sign pictures (`aria-hidden`, real text kept visually hidden). Recomputes only when text or language changes.
- `braille.ts` (lazy): UEB grade 1 and Arabic grade 1 transliteration, tables cited in its header.
- `sign-tokens.ts` (lazy): word sign, fingerspelling or plain character; fetches `public/sign/manifest.json` once. Pictures, licences and missing words: `apps/web/public/sign/` (ATTRIBUTION.md, sources.json). Signs need a Deaf reviewer (docs/KNOWN_ISSUES.md).

Keyboard and Braille-display access (slice 3, decision D029; evidence `artifacts/perf/a11y-orbit-keyboard-2026-12-13`):
- `KeyboardNav.tsx` + `kb-nav.css` (always loaded, about 2 KB gzip): skip links, destination search (input + button list), route summary with Start route, directions region (Next/Previous/Repeat/Where am I), polite announcements, focus recovery after reset. Mounted first in `../WayfindingApp.tsx`, which supplies `goToStep`. Strings: `kb*` keys in `packages/i18n`. Hidden until focus is inside it. `IdleDialog.tsx` closes on Escape and restores focus.

The lift rule: `useLiftOnly()` is read by `../WayfindingApp.tsx`, which picks the shortest mapped lift (or no floor link at all).

Tests: `tests/unit/a11y-cards-model.test.ts`, `tests/integration/a11y-lift-rule.test.tsx`, `tests/integration/a11y-keyboard-nav.test.tsx`, `tests/unit/a11y-*.test.ts` (braille, sign-tokens included), `tests/integration/a11y-alt-text.test.tsx`, `tests/integration/a11y-quick-actions.test.tsx`. CSS token check: `tests/unit/a11y-css-tokens.test.ts`. Narrow screens and screens in the hand: `tests/integration/quick-narrow.test.tsx`, `low-reach-in-hand.test.tsx`.
- `lowReach` (D036): stored option (default off, one root attribute `data-a11y-low-reach`), switch under More options (Movement), set by the wheelchair card, and the quick-actions button label `lrAccess`. The mode itself lives in `components/low-reach/`; the old `reachMode` is separate.
