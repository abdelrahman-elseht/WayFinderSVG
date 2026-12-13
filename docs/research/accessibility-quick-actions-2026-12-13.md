# Accessibility quick-actions panel: research (2026-12-13)

Scope: research only. No application code or other project file was changed. Sources were checked on 2026-12-13 through search results and one page fetch attempt. Nothing here has been run on the kiosk hardware or with assistive technology.

## Summary

1. The app already has the core pieces: captions, voice with mute, a high-contrast palette and forced-colors path, reduced-motion handling, keyboard use, an accessible-only route filter, and a sign-language video field.
2. Missing for a quick panel: text scale, map zoom presets, a visitor-level caption and motion toggle, an idle-reset timer with extension (none exists in code), a reset-all control, and a staff help route.
3. Must-do before shipping: idle reset with warning and extension (WCAG 2.2.1), a text-size scale, 44 px targets, and per-visitor settings that never leave the browser session.
4. Do not offer colour-blindness "correction" filters. The evidence says they do not restore discrimination, and a full-page filter costs GPU and CPU on a weak PC. Use non-colour cues instead.
5. Do not offer OpenDyslexic as a default. A 2013 study found it no better than standard fonts and less preferred than Verdana or Helvetica. Spacing changes are cheaper and safer.
6. Braille on screen does not help blind visitors. Real options are a refreshable display through a screen reader on the kiosk PC, a QR code that sends the route to the visitor's own phone, and embossed Braille output made with liblouis tables.
7. Sign language: recorded ESL signer clips for fixed phrases and the most-visited destinations are the realistic route. Avatars and automatic text-to-sign are not recommended now. Deaf ESL users must review the content.
8. Overlay widgets are criticised for not making sites compliant, adding barriers, and collecting sensitive data. The FTC took action against accessiBe in 2025. Build the panel into the app, with no third-party script and no compliance claims.
9. Placement is an open decision: the corners that are reachable collide with route captions, the playback scrubber and the room detail card. Measure the real mount height and screen size, then choose.
10. Needs content, hardware or people, not just code: signer videos, a Deaf reviewer, a Braille display, a tactile map, a headphone jack, a staff help point, and a confirmed mount height.

## 1. What exists in the code (checked)

- Route captions: `apps/web/components/RouteCaptions.tsx` (role status, aria-live polite). Timed from `apps/web/lib/route-steps.ts` (decision D026, `docs/DECISIONS.md`).
- Captions and voice switches: `captionsEnabled` and `voiceEnabled` in `apps/web/lib/kiosk-settings-store.ts`. These are building-level CMS switches, not per visitor. Unknown keys are rejected, and a corrupt store falls back to defaults.
- Voice mute: `muted` state in `apps/web/components/WayfindingApp.tsx` (line ~147). The live status region announces "muted".
- Reduced motion: `prefers-reduced-motion` checked in `WayfindingApp.tsx` (around lines 309 to 421) and in `apps/web/app/globals.css`. Route playback and the follow camera respect it.
- Contrast: `prefers-contrast: more` and `forced-colors` rules in `apps/web/app/kiosk.css`. `highContrastMapPalette` in `apps/web/components/palette.ts`.
- Accessible-only route filter: `accessibleOnly` state. Unknown-access links are excluded (decision D013, D003).
- Sign language: `signLanguageVideo` is used in `RoomContentPresentation.tsx`, `DestinationDetails.tsx` and `SignLanguageDialog.tsx`. Video supports `<track kind="captions">`. The CMS can upload video and poster (`apps/web/components/admin/CmsEditor.tsx`).
- Zoom: a `zoom` state exists (`WayfindingApp.tsx` line ~147). I did not confirm a visible control for it.
- Playback: stop and scrubber exist (decision D025). The scrubber track is 64 px and the thumb 44 px. Mode tabs are 44 px minimum height in `kiosk.css`.
- Font: system font only (`--font-ui`, decision D017). No web fonts are shipped.
- Sizes: many fixed pixel sizes in `kiosk.css` (for example 14 px and 28 px caption text). A text-size option needs a root scale variable.
- Missing: no idle or inactivity timer was found in `WayfindingApp.tsx`. No mount height was found in `docs/DEPLOYMENT.md`.

## 2. Option catalogue

Cost is an estimate: S is under one day of code, M is one to three days, L is more than three days or depends on content or hardware. Perf is the expected effect on a weak-CPU Windows kiosk.

### 2a. Vision

| Option | Who it helps | Evidence / standard | Kiosk value | Cost in our stack | Perf impact |
|---|---|---|---|---|---|
| Text size scale (100, 125, 150, 200%) | Low vision, older visitors, seated distance | WCAG 1.4.4 Resize Text (AA), 1.4.10 Reflow (AA), https://w3.org/tr/wcag22/ . Exact 1.4.4 wording not checked this run. | High | M. Fixed px sizes need one root scale variable. Canvas room labels (decision D021) need one re-layout per scale change. | Low |
| Map zoom presets (in, out, fit, reset) | Low vision, motor | WCAG 2.5.7 Dragging Movements (AA) requires a non-drag option. Scrubber already has tap and keys (D025). | High | S. A zoom state exists; a visible control must be built. | Low |
| High-contrast mode (UI and map) | Low vision, glare | WCAG 1.4.3 contrast (AA), 1.4.11 non-text contrast (AA). Existing `prefers-contrast` and `forced-colors` rules and `highContrastMapPalette`. | High | S. Switch CSS variables and the map palette together. | Low. Material colour swap, no geometry rebuild if colours are per material. |
| Dark mode | Some low-vision visitors, glare | No WCAG requirement. Preference evidence not checked. | Low to med | M to L. Second palette for map and roofs. Roof ink is tuned for contrast (D018, D021). | Low |
| OS magnifier and colour filters (instructions only) | Low vision | Windows accessibility flyout and keys: https://support.microsoft.com/en-us/windows/keyboard-shortcuts-for-accessibility-021bcb62-45c8-e4ef-1e4f-41b8c1fc87fd . Source describes Windows 11; kiosk PC is Windows 10 per the environment, so verify. | Med, only if OS keys work in kiosk mode | S, signage or instructions only | None |

### 2b. Colour vision deficiency (CVD)

| Option | Who it helps | Evidence / standard | Kiosk value | Cost | Perf impact |
|---|---|---|---|---|---|
| Colour "correction" filter (full-page recolouring) | CVD visitors | Recolouring methods exist as research prototypes (Jefferson and Harvey, https://ueaeprints.uea.ac.uk/id/eprint/21765/ ). A 2020 Granada modelling study (https://www.ugr.es/en/about/news/ugr-scientists-prove-no-glasses-can-enable-colour-blind-people-perceive-new-colours ) and a 2022 Scientific Reports study (https://www.ncbi.nlm.nih.gov/pmc/articles/PMC9249763/ ) found compensation filters do not restore discrimination. | Low. Not recommended. | M | High on weak GPU, from a full-page SVG filter |
| Colour simulation (protanopia, deuteranopia) for visitors | Designers and QA, not visitors | Simulators show how a design looks to CVD viewers; they are not a fix. Same 2022 study. | Low for visitors. Useful in QA. | S for QA | None |
| Non-colour cues (text labels, dashed or patterned route, icons, category names) | All CVD visitors | WCAG 1.4.1 Use of Color (A): https://w3.org/tr/wcag22/ | High | S to M. Route line and category colours need review. | Low |

### 2c. Hearing

| Option | Who it helps | Evidence / standard | Kiosk value | Cost | Perf impact |
|---|---|---|---|---|---|
| Voice guidance on and mute (exists) | Deaf and hard-of-hearing visitors, noisy lobby | Captions carry the same content. Mute exists in `WayfindingApp.tsx`. | High | Exists | None |
| Captions on and off per visitor, caption size | Deaf and hard-of-hearing visitors | Route captions exist (D026). `captionsEnabled` is building-level only. | High | S for a visitor toggle. M if it must persist. | Low |
| Speech rate control | Cognitive, hearing, non-native readers | No standard. Browser speech rate is a property. Caution: timing estimates in D026 (2.5 words per second) must follow the chosen rate. | Med | S, plus timing rework | Low |
| Private audio jack or Bluetooth headset | Blind, hard-of-hearing, noise | The European Accessibility Act self-service requirements include personal headset support, per https://accessible.org/eaa-self-service-terminals/ (secondary source). | High | Hardware | None |
| Induction loop | Hearing-aid users with a telecoil | Standard not checked this run. | Med | Hardware and install | None |

### 2d. Motor and reach

| Option | Who it helps | Evidence / standard | Kiosk value | Cost | Perf impact |
|---|---|---|---|---|---|
| Larger targets, at least 44 px | Motor, tremor | WCAG 2.2 2.5.8 Target Size Minimum (AA) is 24 px with spacing, https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum . 2.5.5 Target Size Enhanced (AAA) is 44 px, https://www.w3.org/WAI/WCAG22/Understanding/target-size-enhanced . | High | S. Mode tabs and scrubber are already at 44 px or more. | None |
| Reach mode, lower or movable panel | Wheelchair users, short stature | US ADA 2010 section 308: unobstructed forward reach 15 to 48 inches, per https://www.access-board.gov/ada/guides/chapter-3-operable-parts/ . The 36-inch figure in my notes was not verified. | High | M for layout. Placement zone is cheaper (see section 6). | None |
| Idle reset with warning and extension | Motor, cognitive, slow readers | WCAG 2.2.1 Timing Adjustable (A) covers operator-set session timers, https://www.w3.org/WAI/WCAG22/Understanding/timing-adjustable.html . 2.2.6 Timeouts (AAA) is narrower, https://www.w3.org/WAI/WCAG21/Understanding/timeouts.html . | High, required if any reset exists | S to M. No idle timer exists yet. | None |
| Keyboard and single-tap alternatives for drag | Motor, keyboard users | WCAG 2.1.1 Keyboard (A), 2.5.7 Dragging Movements (AA). Scrubber already has tap and keys (D025). | High | S | None |
| Step-free routes only (accessible-only filter) | Wheelchair, stroller | Existing filter excludes unknown links (D013). Label must say "confirmed step-free links only", since access is unknown for most links (D003). | High | S, surface the existing filter | Low |
| Staff help point | Everyone, especially where the kiosk cannot be fully accessible | USU guidance: if a kiosk cannot be fully accessible, give another way to the same information, https://www.usu.edu/accessibility/resources/kiosk-and-interactive-displays.php . | High | Hardware and people | None |

### 2e. Cognitive and reading

| Option | Who it helps | Evidence / standard | Kiosk value | Cost | Perf impact |
|---|---|---|---|---|---|
| Reduce motion (in-app toggle) | Vestibular, cognitive | Reduced motion already honoured through the media query. In-app toggle needs a visitor setting. WCAG 2.3.3 Animation from Interactions (AAA). | High | S | Positive, less per-frame work |
| Pause or stop route playback | Cognitive, anxious visitors | WCAG 2.2.2 Pause, Stop, Hide (A) for auto-moving content. Stop and scrubber exist (D025). | High | S, mostly exists | None |
| Simplified directions panel (large step list) | Cognitive, low literacy, language learners | The shared step list (D026) already exists. Easy-read guidance: EU Publications Office guide, https://op.europa.eu/documents/d/accessibility/easy-to-read-guidelines . W3C COGA note is supplemental, not required by WCAG, https://www.w3.org/TR/2021/NOTE-coga-usable-20210429/ . | High | S. Show existing steps in larger text. | None |
| Route-only view (hide map labels and roof text) | Cognitive, clutter | Per-room roof text controls exist (D022). | Med | S to M | Low to med |
| OpenDyslexic font | Dyslexia | Rello and Baeza-Yates, ASSETS 2013, DOI 10.1145/2513383.2513447 (copy: https://typeset.io/pdf/good-fonts-for-dyslexia-2debffz8dl.pdf ). OpenDyslexic was no better than standard fonts and was significantly less preferred than Verdana and Helvetica. Summary: https://editingresearch.byu.edu/2020/05/28/which-fonts-are-best-for-dyslexia/ . | Low. Not recommended. | S, but D017 (system font only) needs a user decision | None |
| Letter, word and line spacing (WCAG 1.4.12 Text Spacing, AA) | Dyslexia, low vision | 1.4.12 from general knowledge, exact wording not checked this run. | Med | S | None |
| Easy-read mode (separate content per room) | Intellectual disability, low literacy | Content task, not a CSS option. Guidance above. | Med | L | None |

### 2f. Language

| Option | Who it helps | Evidence / standard | Kiosk value | Cost | Perf impact |
|---|---|---|---|---|---|
| English and Arabic switch with RTL (exists) | Arabic and English readers | Project spec (`docs/PROJECT_SPEC.md`) | High | Exists | None |
| Arabic voice check and fallback notice | Arabic readers who rely on voice | Microsoft lists Arabic voices Hoda and Naayf (https://support.microsoft.com/en-us/Accessibility/windows/narrator/appendix-a-supported-languages-and-voices ). Whether the browser exposes them was not verified. `docs/KNOWN_ISSUES.md` already warns that Arabic voice depends on the machine. | High | S. Check `speechSynthesis.getVoices()` and show a text-only notice if no Arabic voice. | None |

### 2g. Deaf and deafblind

| Option | Who it helps | Evidence / standard | Kiosk value | Cost | Perf impact |
|---|---|---|---|---|---|
| Recorded ESL signer clips (fixed phrases and destinations), captioned | Deaf ESL users | Human signers preferred over avatars in the reviewed studies (section 3). `signLanguageVideo` exists in the data model and UI. | High | L. Filming, Deaf reviewer, captions. | Med. Short clips, one at a time, poster image, `preload="metadata"`, no autoplay. |
| ESL signing avatar | Deaf users | Hansen et al. 2018 (DOI 10.1093/deafed/eny008): Deaf participants preferred human signers. Dutch study: avatar sentence comprehension lower than human. | Low to med. Not recommended now. | L | High. 3D avatar competes with the WebGL map. |
| Automatic text-to-sign for ESL | Deaf users | No reliable ESL system found. | Low | n/a | n/a. Not recommended. |
| Flashing or strobing arrival alerts | None. Harmful to photosensitive visitors. | WCAG 2.3.1 Three Flashes (A). | Do not add | n/a | n/a |

### 2h. Session and general

| Option | Who it helps | Evidence / standard | Kiosk value | Cost | Perf impact |
|---|---|---|---|---|---|
| Reset all (visitor settings back to defaults) | Everyone, shared kiosk | Design requirement, no external standard. | High | S | None |
| Per-visitor settings kept only in the page session | Privacy for everyone | Overlay critique and privacy rules (section 4). | High | S. Use `sessionStorage` or memory. Do not reuse the building-level store. | None |

## 3. Braille

Can a screen show Braille? No, not usefully for blind visitors. Unicode braille characters (U+2800 to U+28FF, https://www.unicode.org/charts/PDF/U2800.pdf ) are shapes that a sighted reader can see. A blind reader needs a refreshable display connected to a screen reader. Whether a page's Braille characters reach the display depends on the screen reader and its translation table. A Braille Authority document recommends a no-translation option so characters pass through unchanged, https://brailleauthority.org/sites/default/files/2025-02/The%20No%20translation%20Option%20in%20Screen%20Readers%20For%20Posting.pdf . Putting Unicode Braille on screen therefore adds nothing for blind visitors and may add noise for screen-reader users.

Real options:

1. Refreshable display via a screen reader on the kiosk PC. NVDA (free) or Narrator. The page must expose correct names, roles and live regions to the browser accessibility tree. Test with a display, first in computer Braille and then in the default table. Needs one display per kiosk or a staff-operated station. Hardware and money.
2. Visitor's own device. A QR code or short link that sends the route to the visitor's phone. The phone's own screen reader and Braille display then read the route in the visitor's settings. This is the highest value for the cost. Caveats: the kiosk is a local or network app, not offline (`docs/DEPLOYMENT.md`), so the visitor's phone must reach it; encode only room IDs in the link, never personal data.
3. Arabic Braille tables. liblouis has a generic Arabic Grade 1 table (https://chromium.googlesource.com/external/liblouis-github/+/8feddb491c1ae78031e8954abdce585f8ed56b47/tables/ar-ar-g1.utb ). A Grade 2 table is referenced in liblouis tests (https://nest-open-source.googlesource.com/manifest_repos/liblouis-github/+/refs/heads/main/tests/braille-specs/ar-ar-g2.yaml ), but I did not check the table itself. MADA reports its own Grade 2 system differs from the unified Arabic Braille and the older liblouis tables (https://braille.mada.org.qa/the-most-prominent-developments-of-arabic-braille/?lang=en ). Choose the table with Egyptian Braille readers, not by default.
4. Transcript to Braille. Generate a Braille file from the route text on the server with liblouis, then emboss it on a printer at reception. Needs an embosser and staff. Output is for printing, not the screen.
5. Tactile map or embossed signage. Requires a survey of the floor and a tactile printer or a specialist. Any tactile map must follow the project evidence rules: no invented geometry or dimensions. Not researched further in this run.

## 4. Sign language (Egyptian Sign Language, ESL)

Context:
- A national sign-language dictionary is reported as finished, with about 18,700 signs filmed across 17 governorates. Only one report was found and its release status is unclear (https://www.egyptindependent.com/?p=2839595 ). Another report describes a Ministry of Solidarity plan to standardise sign language (https://www.scenenow.com/Buzz/Ministry-of-Solidarity-to-Standardise-Sign-Language-Across-Egypt ). Ask the Ministry or an Egyptian Deaf organisation which signs are standard before filming.
- Reports differ on official recognition of ESL. Treat any legal claim as unverified.
- Attempts to unify Arabic sign languages into one form were not viable, per a search summary. Target ESL, not a pan-Arabic sign language.
- No study evaluating an ESL avatar with the Deaf community was found. Evaluations of avatars in other sign languages are the nearest evidence.

Evidence on avatars versus human signers:
- Hansen et al. 2018 (math items, 31 Deaf participants): participants preferred the human-signed version; performance did not differ clearly (https://doi.org/10.1093/deafed/eny008 ).
- Dutch Sign Language hospital study: individual signs were recognised almost as often from an avatar as from a human, but sentence comprehension and clarity were substantially lower for the avatar (source found via search; exact venue not verified).
- Quandt et al. 2022 (ASL, 191 users including 83 Deaf): the motion-capture avatar was rated more positively than the other avatar; the study focused on attitudes, not measured comprehension (https://www.frontiersin.org/articles/10.3389/fpsyg.2022.730917 ).
- German Sign Language AR avatar (2025): users liked adjustable settings, but comprehensibility stayed low.

Recommended approach:
1. Recorded ESL signer clips, one per fixed phrase: turns, lift, stairs, escalator, "you have arrived", and "step-free route not confirmed". These phrases repeat across every route, so the content set is small. Use one clip per phrase; do not stitch clips into sentences without Deaf reviewer approval (judgement, not sourced).
2. One clip per destination for the most-visited rooms. Measure visits first to choose them. Use the existing `signLanguageVideo` field with captions tracks.
3. Involve Deaf ESL users as reviewers and paid testers. Record consent and filming arrangements with the community.
4. Avatars: a pilot only, after clips exist, and only if Deaf testers ask for it.
5. Automatic text-to-sign: not recommended.
6. A remote interpreter by video call is a common public-service option. Not researched in this run.

Performance: the room content video uses `preload="metadata"`. Keep clips short, use posters, and play one at a time. Do not autoplay.

## 5. Overlay pitfalls, and how a kiosk-native panel avoids them

What overlays are and why they are criticised:
- The Overlay Fact Sheet (https://github.com/IntrepidRealist/overlayfactsheet ) argues against overlays. My attempt to fetch the live site timed out, so signatory counts are not verified. Sources mention counts from hundreds to more than a thousand, with the most recent count from a vendor blog and not independently verified.
- Commonly cited points, from university and advocacy sources: overlays do not make a site WCAG compliant (https://www.washington.edu/accesstech/websites/overlays/ , https://accessibility.asu.edu/articles/overlays ); they can add barriers of their own (https://go.forrester.com/blogs/whats-wrong-with-quick-fix-products-for-digital-accessibility/ ); automatic alt text is often poor; and they raise privacy concerns because disability data is sensitive. Some sources say users block overlays. The testparty.ai list is vendor-run, so treat it as secondary.
- Legal: the FTC announced a $1 million action against accessiBe (January 2025, final order April 2025). The final order bars WCAG compliance claims without substantiation and bars deceptive reviews (https://www.ftc.gov/news-events/news/press-releases/2025/04/ftc-approves-final-order-requiring-accessibe-pay-1-million ). Check the current status on the FTC site before relying on it.

Pitfalls to avoid, and what the kiosk does instead:

1. No third-party script. The panel is part of the kiosk app and is tested with the app's own checks.
2. No compliance claims or badges. Describe what the kiosk offers and what it does not verify (for example, access status of links).
3. Change the app's own CSS variables and palette, not the DOM of the page. Never rewrite content.
4. Settings must not break the app. The route, map and captions work with defaults. A setting cannot hide the route.
5. Per-visitor, session-only settings. Store them in `sessionStorage` or memory. Do not write them to the server. `kiosk-settings-store.ts` is building-level and shared by all visitors; do not reuse it for visitor settings.
6. Reset per visitor. "Reset all" and an idle reset both return to defaults. No setting carries to the next visitor.
7. Idle reset must warn and allow extension (WCAG 2.2.1). The USDA accessibility test procedure lists checks for a timeout alert, including keeping the alert visible for a set time (https://help.nfc.usda.gov/publications/Accessibility_Test_Procedure/67660.htm ). Confirm the exact duration against the current text.
8. Reachable. Button and panel controls sit inside the reach zone (section 6). Keyboard and screen-reader use work.
9. Focus and dialog behaviour: a real button with `aria-expanded` and `aria-controls`. Focus moves into the panel on open, Escape closes it, and focus returns to the button.
10. RTL. Mirror the corner, the panel layout and directional icons (arrows). Do not mirror the map, room codes or numbers.
11. No analytics on which settings a visitor chooses. No logs of disability-related choices.

## 6. Examples

- Apple Accessibility Shortcut (https://support.apple.com/en-us/HT204390 ): one triple-click entry point. With one feature selected it toggles it; with several selected it opens a menu. This is the closest model for our single floating button.
- Windows accessibility flyout (Win+A on Windows 11, source above): Magnifier, colour filters, Narrator, mono audio, live captions, sticky keys. Shows the pattern of a short list of OS features, with no deep settings.
- Kiosk vendor guidance (https://kiosk.com/wp-content/uploads/kiosk-ada-design-guidelines.pdf ): font-size step buttons with a maximum size. Vendor material, treat as a starting point.
- ACRP companion resource (https://crp.trb.org/acrpwebresource14/?p=126 ): signage contrast and font size guidance, pointing to ICC A117.1-2017 section 703.7.
- USU kiosk guidance (https://www.usu.edu/accessibility/resources/kiosk-and-interactive-displays.php ): give another route to the same information when the kiosk cannot be fully accessible.
- Not verified: Heathrow, Dubai and Smithsonian quick menus. I found no source describing their quick-action panels, so they are not used here.

Regulation context (inference, not legal advice):
- US: the Access Board's kiosk rulemaking was at the advance-notice stage in 2022 (https://boia.org/blog/us-access-board-considers-new-accessibility-rules-for-self-service-kiosks ). No kiosk-specific technical standard in force was found.
- EU: the European Accessibility Act covers self-service terminals from 28 June 2025 (https://www.consilium.europa.eu/en/policies/accessibility-goods-services/ ). This does not apply to a kiosk in Egypt directly, but it is a useful benchmark. Version of EN 301 549 is disputed in sources; check the Official Journal before citing.
- Egypt: Law No. 10 of 2018 requires public facilities and their surroundings to be adapted, and covers the built and digital environment (https://ncw.gov.eg/Images/PdfRelease/Law%20No%2010%20of%202018%20For%20Rights%20o-122020403910677.pdf ). Executive instructions are in Arabic only and were not reviewed. Human Rights Watch reported poor implementation in June 2026 (https://hrw.org/news/2026/06/01/egypt-barriers-to-work-for-people-with-disabilities ).

## 7. Recommendation

### Priority list

Must (before the panel ships):
- Idle reset with a warning and extension (WCAG 2.2.1). Reset all. Per-visitor, session-only settings.
- Text-size scale, with one root variable and a check that canvas labels and captions follow it.
- High-contrast toggle that switches UI and map palette together.
- Reduce-motion toggle; pause and stop for route playback.
- Captions on and off per visitor; caption size.
- Voice on and mute (already there); speech rate only if timing is recalculated.
- Arabic voice check with a text-only notice when no Arabic voice exists.
- 44 px targets for every panel control. Keyboard and focus behaviour as in section 5.
- Staff help point (needs people, not code).

Should:
- Map zoom presets with a visible control.
- Simplified directions in larger text (reuse D026 step list).
- Route only view, hiding map labels.
- Step-free routes filter with honest wording.
- "Send route to phone" QR code, room IDs only, generated locally with no external CDN.
- Letter, word and line spacing, in place of a special font.
- Headphone jack or Bluetooth for private audio (hardware).
- Recorded ESL clips for the phrase set (section 4, step 1).

Later:
- Dark mode.
- Easy-read content per room.
- ESL clips for the most-visited destinations (section 4, step 2).
- Tactile map and embossed signage.
- Transcript-to-Braille embossing at reception.
- Remote interpreter by video call (needs research).

Not recommended:
- Colour-correction filters for visitors.
- OpenDyslexic as default.
- Unicode Braille on screen.
- Third-party accessibility overlay or widget.
- Automatic text-to-sign.
- Avatar as the primary sign-language output.
- Haptic feedback (no hardware).
- Flashing arrival alerts.

### Placement and behaviour (decision needed)

- Size: a button at least 72 px square on a 1080p landscape screen, with a visible label in English and Arabic. The 72 px figure is a design choice above the 44 px AAA size, not a standard.
- Position is the open decision. The corners reachable from a seated visitor collide with existing elements: route captions sit at the bottom start (`kiosk.css` line 47, bottom 152 px), the scrubber sits at the bottom of the map (D025), and the room detail card occupies the right column (about 280 to 330 px). The header end is always visible but may sit above reach. Prototype two options after measuring the real mount height and screen size, then pick one.
- Reach: place controls between about 380 mm and 1220 mm from the floor for unobstructed forward reach, per the ADA section 308 range (verify the wording). No mount height was found in the repo docs; confirm on site.
- RTL: mirror the corner (bottom-end side), panel layout and directional icons. Keep the map and numbers unchanged.
- Session: settings in `sessionStorage` or memory. Reset on "Reset all" and on idle timeout. Idle warning before reset, with extension.
- Performance: no new library. Use native buttons and a dialog element. No CSS filters on the page. Closed panel does no per-frame work. The client JS budget (D026) is already over 4096 B gzip (4765 B), so the panel must be small or the budget must be revisited.

### What needs content, hardware or people (not just code)

- Signer clips: ESL Deaf reviewer, filming, captions, and the Ministry or community's standard signs.
- Braille display: a refreshable display and a screen reader on the kiosk PC, or a staff station.
- Tactile map or embossed signage: a survey, a tactile printer, and a specialist.
- Headphone jack or Bluetooth for private audio.
- Staff help point.
- Induction loop (if chosen).
- Confirmed mount height and reach zone on site.
- Mobile route link reachable from visitor phones (network decision).

### Test plan (not run)

Per the project rules, browser tests need your approval first. Proposed checks:
- Keyboard only, both languages.
- NVDA and Narrator on Windows, with a Braille display if available.
- 200% and 400% scale; forced-colours mode; reduced-motion emulation.
- Idle reset with warning, extension and reset-all.
- 1080p and 4K landscape; weak-CPU throttling for panel open and map redraw.
- Arabic RTL layout and mirroring.
- Evidence: screenshots at named viewports, recordings for motion, and a count of focus-order and label failures.

## 8. Gaps and unverified items

- Overlay Fact Sheet live site timed out; signatory counts unverified.
- WCAG 1.4.4, 1.4.10, 1.4.12 and 1.4.1 wording taken from general knowledge or summaries; check the W3C text before citing.
- ADA 36-inch figure not found; only the 15 to 48 inch unobstructed forward reach was confirmed.
- No idle timer exists in the code; no mount height in the repo docs.
- Browser exposure of Arabic Windows voices not tested.
- Heathrow, Dubai and Smithsonian quick menus not verified.
- Liblouis Arabic Grade 2 table contents not checked.
- Quandt 2022 URL is the Frontiers record matched by search; check authors and venue.
- EN 301 549 version status disputed in sources.
- Hearing induction loop and EAA headset details taken from secondary sources.

## 9. Sources

- W3C WCAG 2.2 (WCAG 2.2 recommendation): https://w3.org/tr/wcag22/
- W3C Target Size (Minimum): https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum
- W3C Target Size (Enhanced): https://www.w3.org/WAI/WCAG22/Understanding/target-size-enhanced
- W3C Timing Adjustable: https://www.w3.org/WAI/WCAG22/Understanding/timing-adjustable.html
- W3C Timeouts (2.2.6): https://www.w3.org/WAI/WCAG21/Understanding/timeouts.html
- W3C COGA Making Content Usable (Note): https://www.w3.org/TR/2021/NOTE-coga-usable-20210429/
- US Access Board, Chapter 3 Operable Parts: https://www.access-board.gov/ada/guides/chapter-3-operable-parts/
- US Access Board kiosk rulemaking (BOIA summary): https://boia.org/blog/us-access-board-considers-new-accessibility-rules-for-self-service-kiosks
- USDA accessibility test procedure: https://help.nfc.usda.gov/publications/Accessibility_Test_Procedure/67660.htm
- EU Publications Office easy-to-read guidelines: https://op.europa.eu/documents/d/accessibility/easy-to-read-guidelines
- EAA self-service terminals (secondary): https://accessible.org/eaa-self-service-terminals/
- Council of the EU, accessibility of goods and services: https://www.consilium.europa.eu/en/policies/accessibility-goods-services/
- EN 301 549 v4.1.0 draft (ETSI): https://www.etsi.org/deliver/etsi_en/301500_301599/301549/04.01.00_20/en_301549v040100ev.pdf
- Rello and Baeza-Yates, Good Fonts for Dyslexia (copy): https://typeset.io/pdf/good-fonts-for-dyslexia-2debffz8dl.pdf
- BYU Editing Research summary of the dyslexia font study: https://editingresearch.byu.edu/2020/05/28/which-fonts-are-best-for-dyslexia/
- Jefferson and Harvey, Accommodating colour blind computer users (UEA): https://ueaeprints.uea.ac.uk/id/eprint/21765/
- University of Granada, 2020 colour filter modelling: https://www.ugr.es/en/about/news/ugr-scientists-prove-no-glasses-can-enable-colour-blind-people-perceive-new-colours
- Scientific Reports 2022, coloured filters and colour deficiency: https://www.ncbi.nlm.nih.gov/pmc/articles/PMC9249763/
- Unicode Braille Patterns chart: https://www.unicode.org/charts/PDF/U2800.pdf
- Braille Authority, no-translation option in screen readers: https://brailleauthority.org/sites/default/files/2025-02/The%20No%20translation%20Option%20in%20Screen%20Readers%20For%20Posting.pdf
- liblouis Arabic Grade 1 table: https://chromium.googlesource.com/external/liblouis-github/+/8feddb491c1ae78031e8954abdce585f8ed56b47/tables/ar-ar-g1.utb
- liblouis Arabic Grade 2 test spec: https://nest-open-source.googlesource.com/manifest_repos/liblouis-github/+/refs/heads/main/tests/braille-specs/ar-ar-g2.yaml
- MADA, developments in Arabic Braille: https://braille.mada.org.qa/the-most-prominent-developments-of-arabic-braille/?lang=en
- Egypt Independent, national sign-language dictionary report: https://www.egyptindependent.com/?p=2839595
- Ministry of Solidarity sign-language standardisation plan (report): https://www.scenenow.com/Buzz/Ministry-of-Solidarity-to-Standardise-Sign-Language-Across-Egypt
- Egyptian Streets, sign language day: https://egyptianstreets.com/2025/09/23/sign-language-day-brings-attention-to-egyptians-deaf-rights
- Hansen et al. 2018, Journal of Deaf Studies and Deaf Education: https://doi.org/10.1093/deafed/eny008
- Quandt et al. 2022, Frontiers in Psychology: https://www.frontiersin.org/articles/10.3389/fpsyg.2022.730917
- Sign language avatar evaluation (2025 preprint): https://arxiv.org/pdf/2508.05358
- Overlay Fact Sheet (repository): https://github.com/IntrepidRealist/overlayfactsheet
- University of Washington, overlays: https://www.washington.edu/accesstech/websites/overlays/
- ASU, caution about overlays: https://accessibility.asu.edu/articles/overlays
- Forrester, quick-fix products: https://go.forrester.com/blogs/whats-wrong-with-quick-fix-products-for-digital-accessibility/
- FTC, accessiBe final order (April 2025): https://www.ftc.gov/news-events/news/press-releases/2025/04/ftc-approves-final-order-requiring-accessibe-pay-1-million
- Adrian Roselli, FTC and accessiBe: https://adrianroselli.com/2025/01/ftc-catches-up-to-accessibe.html
- Apple, Accessibility Shortcut: https://support.apple.com/en-us/HT204390
- Microsoft, Windows accessibility keyboard shortcuts: https://support.microsoft.com/en-us/windows/keyboard-shortcuts-for-accessibility-021bcb62-45c8-e4ef-1e4f-41b8c1fc87fd
- Microsoft, Narrator supported languages and voices: https://support.microsoft.com/en-us/Accessibility/windows/narrator/appendix-a-supported-languages-and-voices
- USU, kiosk and interactive displays: https://www.usu.edu/accessibility/resources/kiosk-and-interactive-displays.php
- Kiosk vendor ADA design guidelines: https://kiosk.com/wp-content/uploads/kiosk-ada-design-guidelines.pdf
- ACRP companion resource: https://crp.trb.org/acrpwebresource14/?p=126
- Egypt Law No. 10 of 2018 (NCW English translation): https://ncw.gov.eg/Images/PdfRelease/Law%20No%2010%20of%202018%20For%20Rights%20o-122020403910677.pdf
- Cairo governorate summary of the law: https://cairo.gov.eg/en/news/news-eng/2021/393d63def3a24d0ca533edbebbd1b73d
- Human Rights Watch, Egypt, June 2026: https://hrw.org/news/2026/06/01/egypt-barriers-to-work-for-people-with-disabilities
- Project files cited: `apps/web/components/WayfindingApp.tsx`, `apps/web/components/RouteCaptions.tsx`, `apps/web/lib/kiosk-settings-store.ts`, `apps/web/lib/route-steps.ts`, `apps/web/components/palette.ts`, `apps/web/app/kiosk.css`, `apps/web/app/globals.css`, `apps/web/components/RoomContentPresentation.tsx`, `docs/DECISIONS.md`, `docs/KNOWN_ISSUES.md`, `docs/DEPLOYMENT.md`.
