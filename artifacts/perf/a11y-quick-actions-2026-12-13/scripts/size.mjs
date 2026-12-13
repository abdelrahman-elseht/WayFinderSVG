// Evidence only: gzip estimate of the always-loaded stub versus the lazy chunks. Modules are minified with rolldown (react, lucide-react, i18n,
// palette stay external because the kiosk bundle already holds them); the edits to existing files are bounded by the gzip of the added lines of the git diff
// (an upper bound: some of those lines also hold old code). No production build is run.
import fs from 'node:fs'; import zlib from 'node:zlib'; import path from 'node:path'; import { execSync } from 'node:child_process';
import { rolldown } from 'rolldown';
const REPO = 'F:/projects/WaySvgOpt'; const OUT = new URL('../', import.meta.url).pathname.replace(/^\/(\w:)/, '$1');
const gz = text => zlib.gzipSync(Buffer.from(text), { level: 9 }).length;
const bundle = async (input, external = []) => {
  const b = await rolldown({ input: path.join(REPO, input), external: [/^react/, /^lucide-react/, /^@wayfinding\//, /palette/, /\.css$/, ...external], logLevel: 'silent', transform: { define: { 'process.env.NODE_ENV': '"production"' }, jsx: { runtime: 'automatic' } } });
  const { output } = await b.generate({ minify: true, format: 'esm' }); return output[0].code;
};
const A = 'apps/web/components/a11y/';
const lazy = [/QuickActionsPanel/, /ReadingMask/, /IdleDialog/, /colour-modes/];
const rows = [];
const add = (name, code, group) => rows.push({ name, group, rawBytes: Buffer.byteLength(code), gzipBytes: gz(code) });
add('stub: QuickActions + a11y-store + settings-model + ink-invert', await bundle(A + 'QuickActions.tsx', lazy), 'stub');
// Lazy chunks (shared strings.ts and settings-model are counted once in the union below).
add('lazy: panel (shell + sections + controls + strings)', await bundle(A + 'QuickActionsPanel.tsx', [/a11y-store/, /settings-model/]), 'lazy');
add('lazy: reading mask', await bundle(A + 'ReadingMask.tsx', [/settings-model/]), 'lazy');
add('lazy: idle dialog', await bundle(A + 'IdleDialog.tsx'), 'lazy');
add('lazy: colour modes (matrices, palettes, filter markup; only with a contrast or colour mode)', await bundle(A + 'colour-modes.ts'), 'lazy');
const union = (await Promise.all(['QuickActionsPanel', 'ReadingMask', 'IdleDialog'].map(n => bundle(A + n + '.tsx', [/a11y-store/, /settings-model/])))).join('\n');
const unionColour = union + await bundle(A + 'colour-modes.ts');
// Edits to existing files: added lines only.
const edited = ['apps/web/components/WayfindingApp.tsx', 'apps/web/components/FloorMap.tsx', 'apps/web/components/map-render/RoofNames.tsx', 'apps/web/components/map-render/roofInk.ts', 'apps/web/components/map-render/DoorLeaves.tsx', 'apps/web/components/map-render/RouteLine.tsx', 'apps/web/components/RouteEndpointPin.tsx', 'apps/web/lib/route-steps.ts', 'packages/audio/src/index.ts', 'packages/i18n/src/index.ts'];
let added = '';
for (const f of edited) { const d = execSync(`git diff -U0 -- ${f}`, { cwd: REPO, encoding: 'utf8', maxBuffer: 1 << 26 }); added += d.split('\n').filter(l => l.startsWith('+') && !l.startsWith('+++')).map(l => l.slice(1)).join('\n') + '\n'; }
const diffRows = { name: 'edits to existing files (added lines, raw text; upper bound)', rawBytes: Buffer.byteLength(added), gzipBytes: gz(added) };
const css = f => { const t = fs.readFileSync(path.join(REPO, A + f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' '); return { name: f + ' (comments and whitespace stripped)', rawBytes: Buffer.byteLength(t), gzipBytes: gz(t) }; };
const stub = rows.find(r => r.group === 'stub');
const summary = {
  stubJsGzip: stub.gzipBytes, editsGzipUpperBound: diffRows.gzipBytes, alwaysLoadedJsGzipEstimate: stub.gzipBytes + diffRows.gzipBytes,
  alwaysLoadedCssGzip: css('a11y-modes.css').gzipBytes, kioskCssFixGzipNote: 'strip end rules in kiosk.css: about 150 B',
  lazyJsGzipUnion: gz(union), lazyJsPlusColourGzipUnion: gz(unionColour), lazyCssGzip: css('a11y-panel.css').gzipBytes,
  note: 'Stub = what every visitor downloads whether or not the panel is opened. Lazy = fetched on first open (panel, ~one request), first reading aid, first idle warning, or first contrast/colour mode.',
};
fs.writeFileSync(path.join(OUT, 'size.json'), JSON.stringify({ summary, rows: [...rows, diffRows, css('a11y-modes.css'), css('a11y-panel.css')] }, null, 2));
console.log(JSON.stringify(summary, null, 2));
