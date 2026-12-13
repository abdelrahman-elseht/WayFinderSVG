import { readFileSync, writeFileSync } from 'node:fs';
const p = 'E:/tmp/waysvg/routing-copy/index.ts';
let s = readFileSync(p, 'utf8');
s = s.replace(/(const fingerprint = graphFingerprint\(graph\);\r?\n)/, "$1  (globalThis as any).__fp = ((globalThis as any).__fp ?? []).concat([fingerprint]);\n");
writeFileSync(p, s);
console.log('patched', s.split('__fp').length - 1);
