// Adds a `class` and `readers` note to every inventory path in fields.json, using the reader survey in readers.md.
import { readFileSync, writeFileSync } from 'node:fs';
const D = new URL('.', import.meta.url);
const f = JSON.parse(readFileSync(new URL('./fields.json', D), 'utf8'));
// Classes: runtime (browser reads it) | runtime-hard-gate (route safety/validation input, keep)
// | unused-browser (no browser reader; server validation or admin only; strip candidate)
// | admin-only (read only by admin editors) | browser-dead (read only on a path the public app never takes)
// | container (object/array parent, classified by its children)
const rules = [
  [/^graph\.(walls|navigableAreas)(\[|$)/, 'runtime-hard-gate', 'routing/geometry-safety.ts:68-101 (route validity); routing/index.ts:75-76; lib/multi-floor-navigation.ts:95-96 (floorConstraints)'],
  [/^graph\.(routingPolicy|metersPerUnit|calibrationStatus|status)$/, 'runtime', 'routing/index.ts:15,21-22,73,117-127,244'],
  [/^graph\.nodes\[\]\.adminReview/, 'admin-only', 'components/admin/NavigationEditor.tsx; admin/editor-model.ts; validate.ts (source only)'],
  [/^graph\.nodes(\[\])?($|\.)/, 'runtime', 'routing/index.ts:78-79,133,141-151; lib/multi-floor-navigation.ts:41-64; routing/visual-route.ts:94,123-125'],
  [/^graph\.edges/, 'runtime', 'routing/index.ts:82-83,141-174; routing/visual-route.ts:95,116,131; lib/multi-floor-navigation.ts:38,117-123'],
  [/^graph\.adminAuthoring/, 'server-only', 'lib/public-navigation-bundle.ts:16 (stripped before response)'],
  [/^floorData\.building\.id$/, 'runtime', 'components/WayfindingApp.tsx:49,84'],
  [/^floorData\.building/, 'unused-browser', 'validate.ts / registry.ts (building.name, floorIds used only for validation)'],
  [/^floorData\.floor\.(id|name|viewBox|mapAsset|buildingId)/, 'runtime', 'WayfindingApp.tsx:49,127,211,339,402; FloorMap.tsx:152-159; DestinationDetails.tsx:41'],
  [/^floorData\.floor\./, 'unused-browser', 'validate.ts (level, metersPerUnit, calibrationStatus)'],
  [/^floorData\.schemaVersion/, 'unused-browser', 'validate.ts'],
  [/^floorData\.rooms\[\]\.(provenance|geometryRef|availability|adminEndpointHistory)/, 'unused-browser', 'validate.ts / types.ts only (no browser reader); availability is not wired to any UI'],
  [/^floorData\.rooms\[\]\.displayFootprint\.(geometryStatus|provenance)/, 'unused-browser', 'validate.ts only; browser uses only displayFootprint.polygon (blockFootprint.ts:10)'],
  [/^floorData\.rooms\[\]\.displayFootprint/, 'runtime', 'components/blockFootprint.ts:10 (only when room.polygon is null)'],
  [/^floorData\.rooms\[\]\.(polygon|centroid|geometryStatus|navigationNote|navigationPartial)/, 'runtime', 'blockFootprint.ts:10; mapBlocks.ts:9-11; FloorMap.tsx:120,186-187; DestinationDetails.tsx:42-43; WayfindingApp.tsx:155'],
  [/^floorData\.rooms\[\]/, 'runtime', 'WayfindingApp.tsx:28,132,135,137,144,151,154; search/src/index.ts:57-63; MapLabelProjector.tsx:34-35'],
  [/^floorData\.kiosks/, 'runtime', 'WayfindingApp.tsx:41,112,146-147'],
  [/^floorData\.navigationDefaults/, 'runtime', 'WayfindingApp.tsx:42,149'],
  [/^floorData\.mapFeatures\[\]\.(id|polygon|geometryStatus)/, 'runtime', 'components/FloorMap.tsx:165; mapBlocks.ts:15-16; blockFootprint.ts:15-21'],
  [/^floorData\.mapFeatures\[\]/, 'unused-browser', 'validate.ts / types.ts only (kind, name, accessibility, connectedFloorIds, buildingId, floorId, provenance)'],
  [/^contents\[\]\.placeholder/, 'unused-browser', 'components/admin/CmsEditor.tsx:157 (admin checkbox); validate.ts:200'],
  [/^contents\[\]\.presentation\.colorGroupId/, 'browser-dead', 'mapBlocks.ts:12 -> color-groups.ts:27 with groups=[] (FloorMap.tsx:164 passes none); admin RoomBlockPreview.tsx:52'],
  [/^contents\[\]\.presentation\.(blockColor|stickerLabel)/, 'runtime', 'mapBlocks.ts:12; map-render/labelModel.ts:8-10; color-groups.ts:28'],
  [/^contents\[\]\.signLanguageVideo\.transcript/, 'runtime', 'RoomContentPresentation.tsx:8 (isPlaceholderVideo); SignLanguageDialog.tsx:46,90'],
  [/^contents\[\]\.signLanguageVideo/, 'runtime', 'WayfindingApp.tsx:138,140,404; DestinationDetails.tsx:33,40; RoomContentPresentation.tsx:6,19-21; SignLanguageDialog.tsx:46-90'],
  [/^contents\[\]/, 'runtime', 'WayfindingApp.tsx:137,142; RoomContentPresentation.tsx:16-18; DestinationDetails.tsx:36'],
  [/^graph$|^floorData$|^floorData\.floor$|^floorData\.building$|^floorData\.rooms\[\]\.displayFootprint$|^contents$|^floorData\.rooms$|^floorData\.mapFeatures$|^floorData\.kiosks$|^graph\.nodes$|^graph\.edges$/, 'container', 'classified by children'],
];
const cls = (path) => { for (const [re, c, r] of rules) if (re.test(path)) return { class: c, readers: r }; return { class: 'UNCLASSIFIED', readers: '' }; };
const summary = {};
for (const fl of Object.keys(f)) {
  for (const p of f[fl].paths) { Object.assign(p, cls(p.path)); }
  for (const p of f[fl].paths) { const k = p.class; summary[fl] ??= {}; summary[fl][k] = summary[fl][k] || { rawBytes: 0, n: 0 }; summary[fl][k].n++; }
  const leafOnly = f[fl].paths.filter(p => p.class !== 'container');
  for (const p of f[fl].paths) if (p.class === 'unused-browser' || p.class === 'admin-only' || p.class === 'browser-dead') { /* counted below by explicit sets */ }
}
writeFileSync(new URL('./fields.json', D), JSON.stringify(f, null, 2));
const unclassified = Object.values(f).flatMap(o => o.paths).filter(p => p.class === 'UNCLASSIFIED').map(p => p.path);
console.log('unclassified:', [...new Set(unclassified)].length, unclassified.slice(0, 20));
for (const fl of Object.keys(f)) {
  const counts = {};
  for (const p of f[fl].paths) if (p.class !== 'container') counts[p.class] = (counts[p.class] || 0) + 1;
  console.log(fl, counts);
}
