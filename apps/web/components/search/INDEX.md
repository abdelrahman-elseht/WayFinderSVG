# apps/web/components/search

The main screen's search field and the panel under it (kiosk; the phone's search is `../phone/PhoneSearch.tsx`, D171, which reuses `FloorDropdown`, `PlaceList`, `PlaceRow` and `useMore`). Decision D162.

- `PlaceSearch.tsx`: the closed field, "All places", opening, closing and the focus.
- `PlacePanel.tsx`: the open panel: field, which floors are listed, categories and places, results, the "Start: … · Change" line, offers and planning views.
- `FloorDropdown.tsx`: the floor choice in the field (a listbox). It filters the list only, never the map.
- `CategoryList.tsx`: the categories as one scrolling line of tabs.
- `PlaceList.tsx`, `PlaceGroups.tsx`: a category's own sub-categories and its places, grouped by floor.
- `PlaceThumb.tsx`: photo, else logo, else a piece of the floor drawing.
- `useMore.ts`: marks a scrolling box that has more below, for the soft fade.
- `useRoving.ts`: arrow, Home and End keys for a row with one Tab stop.
- `search.css`: the tokens and layout of the main screen, including the bottom row and the part of the map the view is framed in (`.map-free`, used by `../map-render/freeArea.ts`).

While a route is shown the search field is hidden and `../route-card/` takes the bottom of the screen.

Categories come from `../../lib/place-categories.ts`, the thumbnail's picture and crop from `../../lib/place-thumb.ts`.
