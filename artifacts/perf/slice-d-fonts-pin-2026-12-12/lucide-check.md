# lucide-react tree-shaking check

Method: compared named imports in apps/web (excluding FloorMap.tsx edits) against `createLucideIcon` icon definitions in an existing production client build (`apps/web/.next-perf-final/static/chunks`, built earlier today; no new build run).

- Distinct icons imported in source: 25
- Distinct icon definitions in the production chunks: 23 (the 3 "imported, not found" are alias names AlertTriangle = TriangleAlert, plus X and Square, whose definitions use another minified form; the single "in bundle, not imported" TriangleAlert is the alias target).
- The library ships ~1,500 icons; only the used ones are in the bundle.

Result: named imports already tree-shake (Next optimizes `lucide-react` imports by default, package has `sideEffects:false`). No unused icons in the bundle, so no per-icon import change made.
