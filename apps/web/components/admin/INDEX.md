# components/admin

The Content studio (`/cms`) and the path editor (`/admin`).

- `CmsEditor.tsx`: the studio's frame: menu, header and interface language; save and publish of room content, the leave question.
- `colours/ColoursPage.tsx`: the Map colours page.
- `home/`: the first page (`HomePage.tsx`): next actions, what needs attention, what is not published.
- `rooms/`: the Rooms page (`RoomsPage.tsx`) and the fields of a room (`room-fields.ts`).
- `studio/`: the parts of the step pages: steps, rows, switches, the language pair, the sign-language video fields, the visitor card preview, `studio.css`.
- `preview/`: the preview before Publish (D169): `VisitorPreview.tsx` (dialog and frame), `PreviewApp.tsx` (the visitor app inside it, on draft data), their messages and context.
- `CmsTabs.tsx`, `cms-tab-ids.ts`: the side menu (a vertical tab list) and the page names.
- `CmsFields.tsx`: small shared parts: two-language label, text pair, upload zone.
- `bulk-fields.tsx`: editing several rooms at once: nothing is written until "Change N rooms"; Cancel, Undo.
- `leave-guard.tsx`, `navigate.ts`: the question before leaving with unsaved work.
- `KioskSettingsPanel.tsx`, `LowReachRoomsEditor.tsx`: the Kiosk page; the rooms Low reach steps through.
- `RoofTextControls.tsx`: the name on a room's roof.
- `useReorder.ts`: ordering a CMS list by dragging or with the arrow keys.
- `media-list/`: the pictures and videos of a room or shop (own `INDEX.md`).
- `venue/`: shops (`tabs/ShopsTab.tsx`, a step page), categories (`tabs/CategoriesTab.tsx`, `categories/`), points, ads, closures, offers, reports, venue settings.
- `NavigationEditor.tsx`, `AdminFloorView.tsx`: the map paths editor screen (D170) and its floor; `editor-model.ts`: its data logic; `paths/` (own `INDEX.md`): its parts. `FirstFloorReadOnly.tsx`: the older read-only view.
- `cms*.css` (frame and older pages), `studio/studio.css` (step pages), `two-steps.css`, `colours/colours.css`, `kiosk-settings.css`: studio styles; `editor.css`, `first-floor-read-only.css`: path editor styles.
