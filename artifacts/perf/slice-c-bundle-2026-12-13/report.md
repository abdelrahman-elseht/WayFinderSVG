# Slice C report (2026-12-13)

Measured on production builds (Turbopack, `next build`, dist dir outside `.next`), 6x CPU, 1920x1080, cache off. Machine was shared with the follow-view agent; FollowCamera files existed for every build here (feature off by default), so all numbers were taken after its files appeared.

## 3D bundle (kiosk page)
| | before | after |
|---|---:|---:|
| 3D-bearing chunks, raw | 944,541 B (851,145 + 93,396) | 776,052 B (648,868 + 127,184) |
| 3D-bearing chunks, gzip | 252,818 B | 215,365 B |
| three + fiber + drei + three-stdlib bytes (source-map attribution) | 882,865 B (HEAD build, one 937,284 B chunk) | 562,432 B |
| all JS loaded by the page | 1,500,300 B raw / 421,789 B gzip | 1,331,811 B raw / 384,335 B gzip |
Raw chunk size -17.8%: the 25% line is met by library bytes (-36%), not by chunk size. Files: attr-before.json, attr-after.json, build-*.log.
Levers: stock Canvas replaced by KioskCanvas (about -19 KB total JS); `three` aliased to `three/src/Three.js` (about -145 KB); Turbopack experimental flags (RemoveUnusedExports/Imports/ScopeHoisting) gave 0 bytes, ModuleFragments panics the build: not kept. webpack was tried once: same total JS.
Remaining (module, size, importer): fiber events-*.esm.js 146.7 KB (fiber core, required by createRoot); three WebGLRenderer.js 31 KB, WebGLTextures 27 KB, WebGLProgram 16 KB, Material 11 KB, Object3D 11 KB, BufferGeometry 10 KB, WebGLPrograms 10 KB, WebGLState 10 KB, Matrix4 9 KB, WebXRManager 8 KB, WebGLUniforms 8 KB (all imported by WebGLRenderer / fiber); OrbitControls 13 KB (drei OrbitControls, FloorMap); three ExtrudeGeometry 6 KB + earcut 6 KB (BlockShape extrude); Line2 stack about 10 KB (RouteLine, BorderLine). Admin: RoomBlockPreview chunk 216,680 B raw (full three via stock Canvas), not requested by the kiosk page.

## Main thread at load (main-thread.json, main-thread-summary.json)
10 runs each, interleaved, 6x: before evaluate-script median 818 ms (min 515), compile 886 ms, long tasks 11 (sum 2233 ms, max 504 ms), map ready median 7.7 s; after evaluate 874 ms (min 597), compile 1064 ms, long tasks 12 (sum 2756 ms, max 679 ms), map ready 8.2 s. Run-to-run spread (map ready 4.7 to 15 s) is larger than any difference: no main-thread improvement demonstrated. An earlier 3-run set gave before 873/935 ms and after 645/784 ms (evaluate/compile) on a quieter machine; treat the gain as unproven.

## Floor bundle JSON parse (json-parse.json, json-parse-worker.json)
Parse of /api/navigation/<floor> at 6x: GF 21 ms (no long task), 02 32 ms (none), 01 52 to 58 ms with a 55 to 62 ms long task. A worker (fetch + parse, postMessage) still left 50 to 78 ms main-thread tasks on 01 (structured-clone receive). No worker added; no fields stripped.

## Behaviour
- ui-flow.mjs: 3 runs, 11/11 PASS each, exit 0 (ui-flow/). Run against `next dev` (port 3927), not the production build: the script needs `window.__roofNames`, which production does not ship (`process.env.NODE_ENV === 'production'` guard in RoofNames.tsx), so it hangs on a production build.
- CMS: cms-preview.png, block preview canvas renders on the production build (room G-05 row opens a block; no console errors).
- typecheck, validate:data (3 floors), test:data (31 rejection checks) exit 0. Vitest files one at a time, 64 tests passed: map-label-render 7, door-leaves 6, route-endpoint-pin-idle 2, app-state.qa 8, destination-details 7, multifloor-wayfinding 5, visual-playback.qa 2, cms-editor 13, route-endpoint-pin 14.
- sha-checks.log: 01 master.svg sha256 2f43...f8a restored after each build.
