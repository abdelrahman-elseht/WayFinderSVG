import { rolldown } from 'rolldown'; import zlib from 'node:zlib'; import fs from 'node:fs';
const b = await rolldown({ input: 'F:/projects/WaySvgOpt/apps/web/components/a11y/KeyboardNav.tsx', external: [/^react/, /^@wayfinding/, /\.css$/], jsx: { runtime: 'automatic' } });
const { output } = await b.generate({ minify: true, format: 'esm' });
const js = output[0].code; const g = x => zlib.gzipSync(x).length;
const css = fs.readFileSync('F:/projects/WaySvgOpt/apps/web/components/a11y/kb-nav.css');
const s = fs.readFileSync('F:/projects/WaySvgOpt/packages/i18n/src/index.ts', 'utf8'); const kb = s.split(/\r?\n/).filter(l => /^  kb[A-Z]/.test(l)).join('\n');
console.log(JSON.stringify({ componentJsGzipBytes: g(js), componentJsRawBytes: js.length, cssGzipBytes: g(css), stringsEnArGzipBytes: g(kb), stringsRawBytes: Buffer.byteLength(kb) }));
