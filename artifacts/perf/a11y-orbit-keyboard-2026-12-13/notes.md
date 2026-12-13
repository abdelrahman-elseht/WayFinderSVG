# Slice 3: keyboard and Orbit Reader 20 access (D029)

Run: `next dev` on 127.0.0.1:3934, NEXT_DIST_DIR=.next-a11y, stores under E:\tmp\waysvg\a11y, Playwright Chromium (software GL), 1920x1080.
Scripts: `scripts/journey.mjs en|ar` (keyboard.press and keyboard.type only), `scripts/size.mjs`. Output: `journey-en.json`, `journey-ar.json` (focus name and role and live text at every step, accessible-name audit), `ax/*.yml` (ARIA snapshots), `shots/`, `test-output.txt`, `size.json`.

## Not verified without the device
Everything below needs a Windows machine with NVDA and a real Orbit Reader 20 on the kiosk. Playwright proves the page responds to the keys the display is expected to send; it does not prove what NVDA speaks or what the 20 cells show.
- Which Orbit keys send Tab, Shift+Tab, Enter and Escape under NVDA (research section 2 and 7 item 1).
- Whether dots typed on the Orbit land in the focused field (English and Arabic, each NVDA input table).
- What NVDA says and what the display shows for each live announcement, and whether the message timeout is long enough for "Step 3 of 7: ..." (7 item 5).
- Whether Up/Down in the match list work in NVDA focus mode or NVDA keeps them for browse mode (7 item 6; the button list also works with Tab).
- Whether the fixed panel, shown on focus, is useful to a sighted assistant on the 1920x1080 kiosk screen.
- Arabic strings were written by the agent and not reviewed by a native speaker.
- Autofocus on page load (research plan row 1) is deliberately not done; decide on the device.

## Manual checklist (NVDA + Orbit Reader 20, Chrome or Edge kiosk, USB HID)
1. NVDA Input Gestures: note the Orbit gestures for Tab, Shift+Tab, Enter, Escape (Space+dots 4-6, 1-3, Select, 1-5 expected). Result: ____
2. Load the kiosk. Press Tab once: display shows "Search destination", link. Press Select. NVDA says "Find destination, edit".
3. Type "audit" with the Braille keyboard (uncontracted English table). Field shows the text. NVDA announces "n matches".
4. Press Down: first match "Auditorium, G-05" is read. Up returns to the field. Escape empties the field.
5. Type again, Select on the match (or Tab to it, Select). Focus lands on "Auditorium, G-05. Route ready." Read it on the display.
6. Tab to "Start route", Select. NVDA says "Paused. Step 1 of N: ..." Check the full text fits or pans.
7. Tab to "Next step", Select three times. Each press speaks one new step and the display shows it. Check nothing is spoken twice and the map voice does not talk over NVDA.
8. Shift+Tab chord to "Previous step", Select. Then "Repeat step", "Where am I". Same step each time, same wording.
9. Shift+Tab back to the "Accessibility menu" skip link, Select, Select again to open the panel. Tab to a switch, Space. NVDA reads the new state. Escape closes the panel and focus returns to the round button.
10. Leave the kiosk alone. After 90 s the idle dialog appears and is read; Escape keeps the session. Leave it again: after the countdown focus is in the search field and NVDA says "Session reset".
11. Repeat 2 to 10 with the Arabic language button and Arabic input table (type "قاعة"). Check right-to-left reading and that digits and codes ("G-05") read in order.
12. Check every control name is short enough on 20 cells. Note any name that is cut and how panning feels.
