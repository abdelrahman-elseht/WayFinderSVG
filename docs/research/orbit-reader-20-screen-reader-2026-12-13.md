# Orbit Reader 20 with a Windows screen reader: operating the kiosk without touch

Date: 2026-12-13. Scope: how a blind visitor can drive the wayfinding kiosk (Windows, Chrome/Edge kiosk, English/Arabic) from an Orbit Reader 20 (20 cells, 8-dot keyboard, navigation pad, panning rockers) under NVDA, with Narrator and JAWS as alternatives.

Status: research only. No device, browser or screen-reader test was run. Every key mapping below is taken from a source; anything not found in a source is marked Unverified.

Source quality tags:
- [Official] NV Access user guide or command reference (api.nvaccess.org), read directly.
- [Orbit 2019/2020] Orbit Reader 20 guides tech.aph.org/or20 (last updated April 2019) and Orbit Research v2.9 (2020). These are old.
- [Mirror] Third-party copy of NVDA docs (mintlify.com). Check against the official guide.
- [Snippet] Search-result text only, page not opened.
- Unverified: not confirmed by any source read here.

Not read: Orbit Reader 20 guide v2.2 and v2.12 (2026), and the APH quick reference card. The PDF and DOCX copies returned binary data that this tool could not parse. The newest Orbit guide may change the NVDA, Narrator and key details below. Check it first.

## Summary

1. Use NVDA (free) with the Orbit in USB HID mode. NVDA's docs list the "Baum/Humanware/APH/Orbit" driver family, and the 2019 Orbit guide says NVDA 2017.1 or later recognises the Orbit Reader 20 automatically. NVDA works with HID only, not Serial, and Bluetooth is not a documented NVDA path.
2. Narrator: USB or serial only, Bluetooth not supported. Orbit support is labelled beta in the 2019 guide and needs Refreshabraille 18 emulation. Not suitable as the primary reader.
3. JAWS: 2019 guide says supported through a driver for JAWS 17, 18 and 2018. JAWS is commercial. Its pricing was not checked.
4. Routing: the Orbit v2.9 guide lists no cursor routing keys in its hardware or NVDA sections. NVDA's device table still lists routing for this driver family. Treat routing as absent until tested on the device.
5. Keys that matter most under NVDA: navigation pad arrows (move by line or character), Select (Enter), panning rockers (scroll), and chords Space+dot 4+6 (Tab), Space+dot 1+3 (Shift+Tab), Space+dot 1+5 (Escape). Dot 7 erases, dot 8 translates and presses Enter. Chord conflicts exist between sources (Section 2).
6. Arabic: liblouis ships ar-ar-g1 (grade 1) and ar-ar-comp8 (8-dot computer braille). NVDA has separate input and output table settings. Whether these exact tables appear in NVDA's dropdown was not confirmed.
7. Web app: avoid single-letter shortcuts. NVDA browse mode uses letters (H, K, F, T, N) for navigation. Use native buttons, Tab order, a combobox or button list for matches, and a focusable step region. Do not depend on live-region speech, because NVDA braille messages time out.
8. Kiosk: NVDA must already be running, because the Orbit cannot press Ctrl+Alt+N before NVDA starts. Start NVDA at sign-in and lock configuration. Secure-mode details are unverified.
9. Main risk: the Orbit and NVDA key sources conflict (Escape, Enter, routing). Test every chord on the physical device before the key plan is final.
10. Next step (needs user approval before running any device or browser test): build a test checklist and run it on the Orbit with NVDA and Chrome in kiosk mode.

## 1. Connection to Windows screen readers

| Reader | Orbit 20 support | Connection | Bluetooth | Cost | Assessment |
|---|---|---|---|---|---|
| NVDA | Yes, via the Baum/Humanware/APH/Orbit driver. Recognised from NVDA 2017.1 ([Orbit 2019](https://tech.aph.org/or20/), [Official](https://api.nvaccess.org/documentation/userGuide.html)) | USB HID only; "NVDA works in HID (Orbit) only, not Serial" ([Orbit v2.9](https://www.orbitresearch.com/wp-content/uploads/2020/08/Orbit-Reader-20-User-Guide-v2.9.htm)) | Not documented for NVDA. Bluetooth pairing creates a serial COM port ([Orbit 2019](https://tech.aph.org/or20/)), which NVDA does not use. Unverified on device. | Free. NV Access says NVDA "can be downloaded free of charge" ([NV Access](https://www.nvaccess.org/download/)) | Recommended |
| Narrator | Beta. Requires Refreshabraille 18 emulation and "Baum" as manufacturer in Narrator braille settings ([Orbit 2019](https://tech.aph.org/or20/)) | USB or serial. Microsoft: "Bluetooth support is not available when using your braille display with Narrator" ([Microsoft, chapter on braille](https://support.microsoft.com/windows/chapter-8-using-narrator-with-braille-3e5f065b-1c9d-6eb2-ec6d-1d07c9e94b20), [Snippet]) | No | Built into Windows | Not suitable as primary. The 2019 guide's beta steps may be outdated. |
| JAWS | Yes through a driver, JAWS 17, 18 and 2018 per 2019 guide. Older JAWS needs RB18 emulation ([Orbit 2019](https://tech.aph.org/or20/)) | HID or Serial | Not documented | Commercial | Not evaluated further. Adds licence cost to a kiosk. |

Connection facts:
- USB modes on the Orbit: HID (recommended), Serial, Mass Storage ([Orbit 2019](https://tech.aph.org/or20/)).
- HID switch: Space + dots 2 and 7 on the Orbit shows "Remote HID mode" ([Orbit 2019](https://tech.aph.org/or20/), Windows PCs / USB section).
- The Orbit guide says USB is "faster" and charges the unit. It also says Bluetooth "Manage Connections": "Each time you wake up the host device, it takes over the Orbit Reader." ([Orbit 2019](https://tech.aph.org/or20/)). A paired visitor device could take over a kiosk display. Keep Bluetooth off on the kiosk PC. Unverified on device.
- Reliability: USB HID with NVDA is the path that both the NVDA docs and the Orbit guide name. It is also the only one that matches the NVDA driver family listing.

## 2. Key mapping under NVDA

### 2a. Orbit hardware keys (from the Orbit v2.9 guide)
- Navigation pad: Up, Down, Left, Right and Select ([Orbit v2.9](https://www.orbitresearch.com/wp-content/uploads/2020/08/Orbit-Reader-20-User-Guide-v2.9.htm), section 9.1).
- Two panning rocker keys, one at each end of the display (section 9.2).
- Six braille input keys along the top edge, plus Dot 7 and Dot 8 flanking the Space bar (section 9.1).
- Space bar, used as a modifier. "On a braille keyboard, Space is often used as a modifier" (section 6).
- The guide lists no cursor routing keys (section 8, features list; no routing text anywhere in the guide).

### 2b. Mapping under NVDA (NVDA command reference, Baum/Humanware/APH/Orbit column)
Source: [NVDA 2026.3.2 Commands Quick Reference](https://api.nvaccess.org/documentation/km/keyCommands.html) [Official].

| Function | Orbit gesture (NVDA column) | Note |
|---|---|---|
| Scroll back | d2 | Panning rocker, per Orbit guide section 9.2. Physical mapping of d2 unverified. |
| Scroll forward | d5 | As above |
| Previous line | d1 | No physical key named in source. Unverified. |
| Next line | d3 | As above. Unverified. |
| Route to braille cell (cursor routing) | routing | Conflicts with the Orbit guide, which lists no routing keys. Likely not present on the OR20. Unverified on device. |
| Enter | select (joystick) | Consistent with Orbit guide NVDA table (Select = Enter) |
| Shift+Tab | Space + dot 1 + dot 3 | Same in Standard HID column |
| Tab | Space + dot 4 + dot 6 | Same |
| Alt | Space + dot 1 + dot 3 + dot 4 (Space + m) | Same |
| Escape | Space + dot 1 + dot 5 (Space + e) | Same |
| Windows | Space + dot 3 + dot 4 | Same |
| Say all | Space + dots 1 to 6 | Same |
| Toggle braille tether | Not listed for Orbit | NVDA+Control+T (see 2d) |

Orbit guide NVDA table ([Orbit 2019](https://tech.aph.org/or20/), NVDA section): Move up one line = Up Arrow; Move down one line = Down Arrow; Move left one character = Left Arrow; Move right one character = Right Arrow; Enter = Select.

### 2c. Chords in the Orbit JAWS section (conflict with NVDA table)
The Orbit 2019 guide's JAWS section gives Enter = Space + dot 8, Tab = Space + dots 4 and 5, Shift+Tab = Space + dots 1 and 2, Escape = Space + dots 1, 3, 5 and 6 ([Orbit 2019](https://tech.aph.org/or20/)). The NVDA table gives Tab = Space + dots 4 and 6, Shift+Tab = Space + dots 1 and 3, Escape = Space + dots 1 and 5. These are different. The Orbit JAWS chords may belong to JAWS keyboard layouts, not NVDA. For NVDA, follow the NVDA table and confirm on the device.

### 2d. NVDA braille keyboard input and reading gestures
- Braille input (any dots, [Official](https://api.nvaccess.org/documentation/userGuide.html)): dot 7 erases the last character; dot 8 translates and presses Enter; dot 7 and 8 together translate without Enter. Contracted input inserts a word on space or Enter, uncontracted inserts each character at once (Official).
- Modifier toggles: control, alt, shift, windows and NVDA can be toggled from the braille keyboard to emulate shortcuts, for example toggle Control then type F for Control+F ([Official](https://api.nvaccess.org/documentation/userGuide.html)). This is the only way to reach Ctrl+Alt+N or NVDA+Shift+Space from the Orbit, and only after NVDA is running.
- Braille mode: NVDA+Alt+T. Tether braille: NVDA+Control+T ([Official](https://api.nvaccess.org/documentation/km/keyCommands.html)). Auto scroll: NVDA+Alt+K (toggle), NVDA+Alt+L (faster), NVDA+Alt+J (slower). Auto scroll is disabled by default ([Official](https://api.nvaccess.org/documentation/userGuide.html)).
- NVDA modifier: Insert by default. Caps Lock or Insert may be set ([Official quick start](https://api.nvaccess.org/documentation/userGuide.html)).
- Typing text into a focused field: Not confirmed for the Orbit. Expected from the NVDA docs that braille keys enter text in edit fields (Orbit guide section 15 says "Text is entered by typing braille in the Edit Box", but that is the Orbit's own edit box, not NVDA). Unverified on device.

## 3. Arabic braille

- liblouis Arabic tables: ar-ar-g1 is a plain grade 1 table with no abbreviations ([liblouis tests](https://nest-open-source.googlesource.com/manifest_repos/liblouis-github/+/refs/heads/main/tests/braille-specs/ar-ar-g1.yaml), [liblouis source](https://git.stg.centos.org/source-git/liblouis/blob/c8s/f/tables/ar-ar-g1.utb)).
- ar-ar-comp8 is an 8-dot Arabic computer braille table, developed by Mada Center in Qatar. It can enter and show Latin letters without switching tables, and numbers are marked with dot 8 rather than a number sign ([Mada](https://braille.mada.org.qa/8-dot-arabic-computer-braille-reference/?lang=en), [liblouis source](https://nest-open-source.googlesource.com/manifest_repos/liblouis-github/+/refs/heads/main/tables/ar-ar-comp8.utb)). Its test spec runs both input and output directions ([liblouis tests](https://nest-open-source.googlesource.com/manifest_repos/liblouis-github/+/refs/heads/main/tests/braille-specs/ar-ar-comp8.yaml)).
- NVDA settings: output and input tables are separate. Output "Automatic" picks a table from NVDA's language ([Official](https://api.nvaccess.org/documentation/userGuide.html)). Input has no automatic language switch in any source read. Unverified.
- Whether NVDA's dropdown lists ar-ar-g1 and ar-ar-comp8 by these names: Unverified. Check in the installed NVDA version.
- Dot 8 conflict: in 8-dot computer braille, dot 8 is a data bit. In NVDA's braille input gestures dot 8 presses Enter. With an 8-dot input table, typing a character that uses dot 8 may press Enter. Unverified; test.
- Bidi and RTL cursor routing: no NVDA-specific source found. A Mozilla bug discusses logical versus visual order in bidi caret movement ([Mozilla bug 345321](https://bugzilla.mozilla.org/show_bug.cgi?id=345321), [Snippet]). Routing in mixed text may land on the wrong character. Inference, unverified.
- Recommendation: test Arabic and English on the device with the two table options, and choose one input table for the whole kiosk.

## 4. Web app practices for a braille-only operator

### 4a. Browse mode versus focus mode
- NVDA switches to focus mode when focus moves into an editable field and back to browse mode for non-editable content. Escape also returns to browse mode ([Mirror: NVDA browse mode](https://www.mintlify.com/nvaccess/nvda/features/browse-mode), [Snippet]).
- Single-letter navigation (H headings, K links, F form fields, T tables, N non-linked text) works in browse mode. NVDA+Shift+Space turns it off so letter keys reach the page ([Mirror: navigation](https://www.mintlify.com/nvaccess/nvda/user-guide/navigation), [Snippet]). The official guide says the full list is in its Browse Mode section ([Official](https://api.nvaccess.org/documentation/userGuide.html)).
- Consequence: single-letter app shortcuts will collide with browse mode. Do not use them.

### 4b. Combobox search with live suggestions
- The APG editable combobox with list autocomplete (manual selection) uses role="combobox" on the input, aria-expanded, aria-controls, aria-autocomplete="list", a listbox popup and option children. Use aria-activedescendant so focus stays in the input ([APG combobox](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/)).
- Keys in APG: Down Arrow moves into the popup (no auto-select with manual selection). Up Arrow optional. Enter accepts the selected suggestion. Escape closes the popup and keeps the text. Tab leaves the combobox; the popup is out of the Tab sequence ([APG](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/)).
- Caution: aria-activedescendant support on Braille displays through NVDA: Unverified. Test.
- Fallback that avoids the combobox risk: show matches as a list of native buttons in Tab order. Select presses the button. This is slower to scan but simpler, and works with Tab chords.

### 4c. Step changes and live regions
- Polite or assertive does not decide braille display. A 2026 test with NVDA 2024.1 and Firefox 126 showed both polite and assertive regions as assertive in the braille emulator ([Roselli 2026](https://adrianroselli.com/2026/01/live-region-support.html)). Emulator results, not a physical display. Results also varied across JAWS, VoiceOver and Orca ([Roselli](https://adrianroselli.com/2026/01/live-region-support.html)).
- NVDA message display: "Show messages" with "Use timeout" and a "Message Timeout (sec)" field ([Official](https://api.nvaccess.org/documentation/userGuide.html)). Mirror says the default is 4 seconds, range 1 to 20 ([Mirror: braille settings](https://www.mintlify.com/nvaccess/nvda/configuration/braille-settings)). Mirror also lists a conflicting mode name. The default and range are unverified against the official guide.
- A message that expires cannot be reviewed later ([Soueidan](https://www.sarasoueidan.com/blog/accessible-notifications-with-aria-live-regions-part-1/), [Snippet]).
- Design rule for the app: keep the current step text in the DOM, in a focusable element that the visitor can reach with Tab or review. Use a polite live region only as an extra cue. Do not rely on it alone.
- Known NVDA gap: NVDA ignores a live region while aria-busy is set and does not speak it when the busy state clears ([Mozilla bug 1682063](https://bugzilla.mozilla.org/show_bug.cgi?id=1682063), [Snippet]). Avoid aria-busy on the step region.

### 4d. Other practices (general practice; no source fetched for this section)
- Do not use role="application" on the page. It stops browse mode and arrow keys.
- Use native buttons and links. Avoid click handlers on divs.
- Heading structure and landmarks (main, nav, region) for skipping.
- Label text short. The Orbit shows 20 cells. Keep each label and step line under about 20 characters where possible, and expect panning for longer text.
- Avoid accesskey. It collides with NVDA and browser shortcuts and is not reliably announced.
- Visible focus indicator on every control, tested in both languages. RTL order of Tab must match the visual order in Arabic.

## 5. Kiosk setup under NVDA

- NVDA can be installed or run as portable. Secure mode is ineffective for portable copies ([NVDA users list](https://groups.google.com/a/nvaccess.org/g/nvda-users/c/SCbERm4ez-o), [Snippet]). Use the installed copy for the kiosk.
- Start at sign-in: the installer option "Use NVDA during sign-in" is enabled by default for fresh installs ([Official](https://api.nvaccess.org/documentation/userGuide.html)). The General settings option "Start NVDA after I sign in" also exists ([Official](https://api.nvaccess.org/documentation/userGuide.html)).
- Start shortcut: Control+Alt+N starts NVDA if that shortcut was enabled at install ([Official](https://api.nvaccess.org/documentation/userGuide.html)). The Orbit cannot press it unless NVDA is already running. Use auto-start.
- Quit: the kiosk must stop a visitor from exiting NVDA. Secure mode and configuration control are the candidate methods. Details below are unverified; no source read here names the exact quit-blocking setting.
- Secure mode: NV Access says secure mode can be forced with a system-wide parameter from 2023.2 ([NVDA users list](https://groups.google.com/a/nvaccess.org/g/nvda-users/c/SCbERm4ez-o), [Snippet]). Unverified. Confirm in the installed version.
- Configuration location: the -c switch sets the config folder. The long form --config-path is also reported ([NVDA users list](https://groups.google.com/a/nvaccess.org/g/nvda-users/c/SCbERm4ez-o), [Snippet]). Unverified. Confirm with the NVDA command-line options section.
- Silent start-on-logon switch --enable-start-on-logon exists in a 2017 commit ([Snippet, GitHub commit](https://app.semanticdiff.com/gh/nvaccess/nvda/commit/4be15f17b4b1bd4d1e51aa14cb4b91fcc63939e9)). Unverified for current versions.
- Debug logging: a security advisory says debug logging can be enabled in secure mode with --debug-logging ([GHSA](https://github.com/nvaccess/nvda/security/advisories/GHSA-354r-wr4v-cx28), [Snippet]). Do not pass that flag on the kiosk.
- Configuration profiles: the guide has a "Triggers" section and "Activating a profile using input gestures" ([Official](https://api.nvaccess.org/documentation/userGuide.html)). Use a profile for the kiosk app if needed. Whether a profile can switch on app focus is unverified.

Braille settings to set, with sources:
- Output table: "Automatic" follows NVDA's language. Set to Arabic or English table, or keep Automatic and test ([Official](https://api.nvaccess.org/documentation/userGuide.html)).
- Input table: set uncontracted for search typing. Contracted input inserts words only on space or Enter, which makes typed names harder to check ([Official](https://api.nvaccess.org/documentation/userGuide.html)).
- Tether: "automatically" follows focus and caret by default ([Official](https://api.nvaccess.org/documentation/userGuide.html)).
- Show selection: enabled by default ([Official](https://api.nvaccess.org/documentation/userGuide.html)).
- Read by paragraph: disabled by default ([Official](https://api.nvaccess.org/documentation/userGuide.html)).
- Show messages and Message Timeout: set so step messages stay on the display long enough. Exact values Unverified.

Switch-on by a visitor:
- NVDA: Control+Alt+N if NVDA is not running ([Official](https://api.nvaccess.org/documentation/userGuide.html)). The kiosk should start NVDA already, so the visitor does not need this shortcut.
- Narrator: Windows key + Control + Enter toggles Narrator ([Microsoft](https://support.microsoft.com/en-us/help/4026461/windows-10-keyboard-shortcut-for-narrator), [Snippet]). Windows key + Control + N opens Narrator settings ([Snippet]).
- A hardware trigger for the visitor is not covered by any source. Option to design, not verified.

## 6. Proposed key plan

Assumes NVDA auto-starts, USB HID mode, uncontracted Arabic or English input table, Chrome or Edge kiosk. "Orbit" column is the NVDA interpretation (Section 2). Items marked (verify) must be tested on the device.

| Task | Orbit input (NVDA) | Web app must provide |
|---|---|---|
| Land on search | Page load focuses the search field (app) | Autofocus on search, announced by name |
| Type destination | Dots 1 to 6 (uncontracted) | Editable field; no single-letter shortcuts |
| Read matches | Up / Down arrows (verify: focus mode passes arrows to page) | Match list as buttons in Tab order, or combobox if verified (Section 4b) |
| Pick a match | Select (Enter) | Button activation |
| Start route | Tab to "Start route", Select | Visible, labelled button; reachable by Tab |
| Next step | Tab to "Next step", Select | Button; step text in a focusable region |
| Previous step | Shift+Tab to "Previous step", Select (verify: chord) | Button |
| Repeat step | Tab to "Repeat step", Select | Button that re-announces the current step |
| Where am I | Tab to "Where am I", Select; or Say all (Space + dots 1 to 6) | Button or region with the current step, route status and step number |
| Read step text | Panning rockers; or review arrows (verify) | Keep text short; long text panned |
| Open accessibility menu | Tab to button, Select | Menu reachable by Tab, labelled in EN and AR |
| Reset | Tab to button, Select | Button with plain-language label |
| Cancel or close popup | Escape (Space + dot 1 + dot 5, NVDA table; Orbit JAWS table says dots 1, 3, 5, 6) | Escape closes menus and popups |
| Tab backwards | Shift+Tab (Space + dot 1 + dot 3) | Logical focus order |

What the web app must implement:
- Every action reachable by Tab, Shift+Tab, Enter (Select), arrows where a list is used, and Escape.
- No single-letter shortcuts. No role="application".
- Step text kept in a focusable element. Live region as an extra cue only.
- Labels under about 20 characters, longer text available by panning.
- Bilingual labels and RTL order checked in Arabic.

What NVDA must have configured:
- Start at sign-in, secure or locked configuration, Braille output and input tables, tether to focus, message timeout, Windows logon option. Items marked Unverified in Section 5.

Not decided here: whether to give the visitor a hardware trigger to start NVDA, and whether to use the combobox pattern. Both need device tests.

## 7. Tests needed before the key plan is final

Ask the user before running these (device and browser tests need approval):
1. Confirm HID mode and which keys send which NVDA commands on the physical Orbit, using NVDA's Input Gestures dialog to see the names.
2. Confirm whether the Orbit has cursor routing keys.
3. Test Tab, Shift+Tab, Escape and Enter chords in Chrome with NVDA.
4. Type English and Arabic into the search field with each input table option.
5. Check message timeout and whether each step change is shown on the display.
6. Test the combobox with aria-activedescendant against the button-list fallback.
7. Check the latest Orbit Reader 20 guide (v2.2 or v2.12) for NVDA, Narrator and routing text.

## Unverified items (summary)
- Orbit Reader 20 cursor routing keys (absent per v2.9 guide; NVDA table lists routing for the family).
- Physical mapping of NVDA d1, d2, d3, d5 to Orbit keys.
- Chord conflicts for Escape, Tab and Enter between NVDA and the Orbit JAWS section.
- Whether dots type directly into an NVDA-focused edit field on the Orbit.
- NVDA Arabic table names in the dropdown; input table switching by language; dot 8 conflict with 8-dot tables; bidi routing.
- NVDA message timeout default and range (mirror says 4 seconds, 1 to 20).
- Secure mode flag, forceSecureMode, config path flag, start-on-logon flag and debug logging behaviour in the installed NVDA version.
- Narrator Orbit beta status in current Windows builds.
- JAWS pricing and current Orbit support.
- Aria-activedescendant behaviour on braille through NVDA.
- Whether Bluetooth can be used with NVDA for Orbit.

## Sources

Orbit Reader 20:
- [Orbit Reader 20 User Guide, tech.aph.org/or20 (2019)](https://tech.aph.org/or20/)
- [Orbit Reader 20 User Guide v2.9 (2020)](https://www.orbitresearch.com/wp-content/uploads/2020/08/Orbit-Reader-20-User-Guide-v2.9.htm)
- [Orbit Reader 20 User Guide v2.2 (2026, not parsed)](https://www.orbitresearch.com/wp-content/uploads/2026/08/Orbit-Reader-20-User-Guide-v2.2.pdf)

NVDA:
- [NVDA 2026.3.2 User Guide](https://api.nvaccess.org/documentation/userGuide.html)
- [NVDA 2026.3.2 Commands Quick Reference](https://api.nvaccess.org/documentation/km/keyCommands.html)
- [NVDA download (NV Access)](https://www.nvaccess.org/download/)
- [NVDA users list: config path and secure mode](https://groups.google.com/a/nvaccess.org/g/nvda-users/c/SCbERm4ez-o)
- [NVDA security advisory GHSA-354r-wr4v-cx28](https://github.com/nvaccess/nvda/security/advisories/GHSA-354r-wr4v-cx28)
- [NVDA braille settings (mirror)](https://www.mintlify.com/nvaccess/nvda/configuration/braille-settings)
- [NVDA navigation (mirror)](https://www.mintlify.com/nvaccess/nvda/user-guide/navigation)
- [NVDA browse mode (mirror)](https://www.mintlify.com/nvaccess/nvda/features/browse-mode)

Narrator:
- [Microsoft Narrator with braille (chapter 8)](https://support.microsoft.com/windows/chapter-8-using-narrator-with-braille-3e5f065b-1c9d-6eb2-ec6d-1d07c9e94b20)
- [Microsoft Narrator keyboard shortcut](https://support.microsoft.com/en-us/help/4026461/windows-10-keyboard-shortcut-for-narrator)
- [Microsoft Appendix C supported braille displays](https://support.microsoft.com/vi-vn/windows/appendix-c-supported-braille-displays-65c40265-8aa6-9b53-9bc8-8a7a87e5dd8a)

Arabic braille:
- [liblouis ar-ar-g1 test spec](https://nest-open-source.googlesource.com/manifest_repos/liblouis-github/+/refs/heads/main/tests/braille-specs/ar-ar-g1.yaml)
- [liblouis ar-ar-g1 table](https://git.stg.centos.org/source-git/liblouis/blob/c8s/f/tables/ar-ar-g1.utb)
- [liblouis ar-ar-comp8 table](https://nest-open-source.googlesource.com/manifest_repos/liblouis-github/+/refs/heads/main/tables/ar-ar-comp8.utb)
- [liblouis ar-ar-comp8 test spec](https://nest-open-source.googlesource.com/manifest_repos/liblouis-github/+/refs/heads/main/tests/braille-specs/ar-ar-comp8.yaml)
- [Mada 8-dot Arabic computer braille reference](https://braille.mada.org.qa/8-dot-arabic-computer-braille-reference/?lang=en)
- [Mozilla bug 345321, bidi caret](https://bugzilla.mozilla.org/show_bug.cgi?id=345321)

Web and ARIA:
- [WAI-ARIA APG combobox pattern](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/)
- [MDN combobox role](https://developer.mozilla.org/docs/Web/Accessibility/ARIA/Reference/Roles/combobox_role)
- [MDN ARIA screen reader implementors guide](https://developer.mozilla.org/en-US/docs/Accessibility/ARIA/ARIA_Screen_Reader_Implementors_Guide)
- [Adrian Roselli, live region support (Jan 2026)](https://adrianroselli.com/2026/01/live-region-support.html)
- [Sara Soueidan, accessible notifications with live regions](https://www.sarasoueidan.com/blog/accessible-notifications-with-aria-live-regions-part-1/)
- [Mozilla bug 1682063, live regions and aria-busy](https://bugzilla.mozilla.org/show_bug.cgi?id=1682063)
