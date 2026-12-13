# Braille and sign-language options (slice 2), 2026-12-13

Run: `next dev` on 127.0.0.1:3933, NEXT_DIST_DIR=.next-a11y, stores under E:\tmp\waysvg\a11y, software GL. Scripts in `scripts/` (shots, size). Shots in `shots/` (1920x1080, en and ar: 0-off, 1-braille, 2-signs, 3-both), results in `shots.json`, bytes in `size.json`.

## What was checked
- Unit: `tests/unit/a11y-braille.test.ts` (12), `tests/unit/a11y-sign-tokens.test.ts` (11, includes manifest file existence, 26 en + 30 ar letters, 4 KB cap), css tokens (5).
- Integration: `tests/integration/a11y-alt-text.test.tsx` (9): panel switches (labels <= 20 characters, announced "On"), reset all, idle reset, off = no fetch and no extra markup, Braille `dir="ltr"` and `aria-hidden`, signs with fingerspelling, failed manifest keeps plain text, captions keep the live region.
- Browser (shots.json): Braille on: 7 Braille lines (caption current, next, 4 steps plus destination), each `dir="ltr"` `aria-hidden="true"`; signs on: 7 sign blocks, 69 pictures, real text kept in `.alt-sr`; both off again: 0 leftover nodes. Console errors: 0 in en and ar. Sign requests 16 (en) and 20 (ar), 0 with status >= 400.
- typecheck, a11y-quick-actions (18), route-captions (4), i18n (21), a11y-settings-model, a11y-store: pass, each run alone.

## Asset sources
See `apps/web/public/sign/ATTRIBUTION.md` and `sources.json`.
- English letters: 26 pictures, Commons "Sign language A..Z.svg" (ASL one-handed alphabet), wpclipart.com, public domain. Letters a-g from the SVG, h-z from the 250 px Commons thumbnail of the same SVG (Commons returned HTTP 429 for the SVG downloads).
- Arabic letters: 30 cells cropped from the Commons chart by user ساندرا, CC BY-SA 4.0 (derivatives stay CC BY-SA 4.0).
- Word signs: none. Searched Commons for Arabic and Egyptian Sign Language word signs: only an ESL flag-style PNG (2 KB, not a sign), Armenian Sign Language videos and ASL alphabet sheets. No Egyptian word-sign picture with an open licence was found. WebSearch/Firecrawl were not used; the search was Commons API only.

## Missing signs (fingerspelled, need a Deaf reviewer or interpreter)
left, right, straight/continue, back/turn around, lift/elevator, stairs, escalator, floor, destination/arrive, start, here, enter (en and ar, listed in `manifest.json` `missingWords`). Because of this every sign line today is fingerspelling: a caption such as "Turn right." shows only the letters of "right".

## Unverified or open
- English fingerspelling is ASL, not Egyptian; Arabic cells are one Arabic sign alphabet chart, not checked against Egyptian Deaf usage. No Deaf reviewer has seen any picture.
- Arabic chart has no hamza-alone cell: shown as the plain character. Digits and punctuation have no pictures: shown as plain characters.
- Braille: mappings follow liblouis en-ueb-g1 / en-ueb-chardefs and ar-ar-g1-core (Mada Unified Arabic Braille). UEB "?" and quotation marks, "/" and Arabic tatweel are left out because the table entries are context-dependent or absent; they pass through as plain characters and count as unknown. Not read by a Braille reader or on an Orbit Reader 20 (the cells are `aria-hidden`; the display gets the real text). Contraction (grade 2) is not implemented. UEB capital passage indicator and the termination rules are not implemented (words only). Latin digits in Arabic text use the Arabic digit cells.
- Arabic wording of the two switches is a working translation, unreviewed.
- Per-step cost was not profiled; the conversion runs in `useMemo` on text and language only, so it repeats only on a step change. Braille cell font: Segoe UI Symbol (Windows kiosk) via `--font-braille`; not checked on another OS.
- With signs on, the text is visually hidden (kept for screen readers) as the brief asks; a hearing visitor sees only pictures. Room `signLanguageVideo` is unchanged and is still shown by the existing destination details.
- Sign pictures are loaded lazily per image; the first caption with signs on requests about 17 pictures (about 30 KB). Not measured on the real kiosk network.
