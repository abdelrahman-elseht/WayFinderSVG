# components/admin

The Content studio (`/cms`) and the path editor (`/admin`).

- `CmsEditor.tsx`: the studio: tabs, room list, fields, save and publish of room content.
- `CmsTabs.tsx`, `cms-tab-ids.ts`: the tab strip and the tab names.
- `CmsFields.tsx`: small shared parts: two-language label, text pair, upload zone.
- `bulk-fields.tsx`: editing several rooms at once: Apply, Cancel, Undo.
- `leave-guard.tsx`, `navigate.ts`: the question before leaving with unsaved work.
- `KioskSettingsPanel.tsx`, `LowReachRoomsEditor.tsx`: kiosk settings; the rooms Low reach steps through.
- `RoofTextControls.tsx`: the name on a room's roof.
- `useReorder.ts`: ordering a CMS list by dragging or with the arrow keys.
- `media-list/`: the pictures and videos of a room or shop (own `INDEX.md`).
- `venue/`: shops, categories (`tabs/CategoriesTab.tsx`, `categories/`), points, ads, closures, offers, reports, venue settings.
- `NavigationEditor.tsx`, `AdminFloorView.tsx`, `FirstFloorReadOnly.tsx`, `editor-model.ts`: the path editor.
- `cms*.css`, `kiosk-settings.css`: studio styles; `editor.css`, `admin-floor-view.css`, `first-floor-read-only.css`: path editor styles.
