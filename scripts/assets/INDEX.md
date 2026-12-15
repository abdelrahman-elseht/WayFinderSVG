# scripts/assets

Generators for small static assets that must come from the project's own models, not from photos or hand drawing.

- `render-transition-icons.mjs` + `transition-icons-entry.ts`: draw the map's escalator and lift meshes (`apps/web/components/map-render/landmarkModels.ts`, default theme) from a fixed three-quarter view in headless Chromium and write `apps/web/public/transition/escalator.webp` and `elevator.webp` (640x400, transparent, about 7 and 17 KB). Used by the route-choice dialog (`TransitionChoiceDialog.tsx`, D049). Run `node scripts/assets/render-transition-icons.mjs` after the models change; set TEMP to a folder on E:.
