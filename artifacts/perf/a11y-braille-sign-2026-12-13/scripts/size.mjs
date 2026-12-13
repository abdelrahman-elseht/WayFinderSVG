// Evidence only: gzip estimate of the always-loaded stub (AltText.tsx) versus the lazy chunk (AltRender + braille + sign-tokens), the lazy CSS,
// the manifest and the sign pictures. Modules are minified with rolldown; react, lucide-react, i18n and the store stay external (the kiosk bundle holds them).
import fs from 'node:fs'; import zlib from 'node:zlib'; import path from 'node:path';
import { rolldown } from 'rolldown';
const REPO = 'F:/projects/WaySvgOpt'; const OUT = new URL('../', import.meta.url).pathname.replace(/^\/(\w:)/, '$1');
const gz = b => zlib.gzipSync(Buffer.isBuffer(b) ? b : Buffer.from(b), { level: 9 }).length;
const bundle = async (input, external = []) => {
  const b = await rolldown({ input: path.join(REPO, input), external: [/^react/, /^@wayfinding\//, /a11y-store/, /\.css$/, ...external], logLevel: 'silent', transform: { define: { 'process.env.NODE_ENV': '"production"' } } });
  const { output } = await b.generate({ minify: true, format: 'esm' }); return output[0].code;
};
const A = 'apps/web/components/a11y/';
const rows = [];
const add = (name, group, code) => rows.push({ name, group, rawBytes: Buffer.byteLength(code), gzipBytes: gz(code) });
add('always loaded: AltText.tsx (switch + lazy import)', 'stub', await bundle(A + 'AltText.tsx', [/AltRender/]));
add('lazy JS: AltRender + braille + sign-tokens (fetched when Braille or Sign language turns on)', 'lazy', await bundle(A + 'AltRender.tsx'));
add('lazy JS: braille.ts alone', 'lazy-part', await bundle(A + 'braille.ts'));
add('lazy JS: sign-tokens.ts alone', 'lazy-part', await bundle(A + 'sign-tokens.ts'));
const css = fs.readFileSync(path.join(REPO, A + 'alt-text.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ');
add('lazy CSS: alt-text.css (comments and whitespace stripped)', 'lazy', css);
add('panel strings added to the lazy panel chunk (4 strings x 2 languages + section title)', 'lazy-part', "braille:'Show Braille',brailleHint:'Shows the directions as Braille cells on screen. Screen readers and Braille displays still read the normal text.',signs:'Sign language',signsHint:'Shows sign pictures instead of words: hand shapes spell out names letter by letter.',formats:'Braille and signs',braille:'عرض برايل',brailleHint:'يعرض الاتجاهات بخلايا برايل على الشاشة. يقرأ قارئ الشاشة وشاشة برايل النص العادي.',signs:'لغة الإشارة',signsHint:'يعرض صور الإشارة بدل الكلمات: تُهجّى الأسماء حرفاً حرفاً بأشكال اليد.',formats:'برايل والإشارة'");
const SIGN = path.join(REPO, 'apps/web/public/sign');
const manifestBytes = fs.readFileSync(path.join(SIGN, 'manifest.json'));
const files = ['en', 'ar'].flatMap(d => fs.readdirSync(path.join(SIGN, d)).map(f => ({ f: `${d}/${f}`, size: fs.statSync(path.join(SIGN, d, f)).size })));
const sizes = files.map(x => x.size);
const out = {
  note: 'Estimates from rolldown-minified modules, no production build run. Edits to existing files are small additive lines (AltText import and tags in RouteCaptions.tsx and WayfindingApp.tsx, 2 fields in settings-model.ts, one section in sections.tsx).',
  rows,
  manifest: { rawBytes: manifestBytes.length, gzipBytes: gz(manifestBytes), fetched: 'once, when Sign language first turns on' },
  signAssets: { count: files.length, totalBytes: sizes.reduce((a, b) => a + b, 0), maxBytes: Math.max(...sizes), minBytes: Math.min(...sizes), over4KB: files.filter(x => x.size > 4096).length, loaded: 'each picture only when its letter is on screen with Sign language on (loading="lazy")' },
  extraWorkWhenOff: 'AltText: two useSyncExternalStore booleans per rendered text and one fragment; no import, no fetch, no timers.',
};
fs.writeFileSync(path.join(OUT, 'size.json'), JSON.stringify(out, null, 1));
console.log(JSON.stringify({ rows: rows.map(r => [r.name.slice(0, 40), r.rawBytes, r.gzipBytes]), manifest: out.manifest, signAssets: out.signAssets }, null, 1));
