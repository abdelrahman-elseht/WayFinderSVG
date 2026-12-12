// Evidence script: which @fontsource files would page `/` request (unicode-range match), bytes, and used char set.
import fs from 'node:fs'; import path from 'node:path';
const root = process.cwd();
const out = process.argv[2] ?? 'artifacts/perf/slice-d-fonts-pin-2026-12-12';
const src = ['packages/i18n/src/index.ts','data/buildings/B03/GF.json','data/buildings/B03/01.json','data/buildings/B03/02.json',
  ...fs.readdirSync('apps/web/components').filter(f=>/\.tsx?$/.test(f)).map(f=>'apps/web/components/'+f),'apps/web/app/page.tsx'];
const cps = new Set();
for (const f of src) if (fs.existsSync(f)) for (const ch of fs.readFileSync(f,'utf8')) cps.add(ch.codePointAt(0));
// Scope text to runtime text: keep Arabic block chars and Latin; report non-ASCII others
const nonAscii = [...cps].filter(c=>c>127);
function parseCss(file, dir){
  const css = fs.readFileSync(file,'utf8'); const rules=[];
  for (const m of css.matchAll(/@font-face\s*\{([^}]*)\}/g)) {
    const b=m[1]; const fam=/font-family:\s*'?([^';]+)'?/.exec(b)[1]; const w=+/font-weight:\s*(\d+)/.exec(b)[1];
    const url=/url\(\.\/files\/([^)]+\.woff2)\)/.exec(b)[1]; const ur=/unicode-range:\s*([^;]+)/.exec(b)[1];
    const ranges=ur.split(',').map(s=>s.trim().replace('U+','').split('-').map(h=>parseInt(h,16))).map(([a,b])=>[a,b??a]);
    rules.push({fam,w,url,ranges,size:fs.statSync(path.join(dir,'files',url)).size});
  } return rules;
}
function report(label, rules){
  const hit = rules.filter(r=>[...cps].some(c=>r.ranges.some(([a,b])=>c>=a&&c<=b)));
  const tot = hit.reduce((s,r)=>s+r.size,0);
  return {label, files:hit.length, bytes:tot, list:hit.map(r=>`${r.fam} ${r.w} ${r.url} ${r.size}`)};
}
const mod='node_modules/@fontsource/';
const old=[...['400','500','600','700'].flatMap(w=>[parseCss(mod+`inter/${w}.css`,mod+'inter'),parseCss(mod+`noto-sans-arabic/${w}.css`,mod+'noto-sans-arabic')])].flat();
const res=[report('before: 8 static css',old)];
fs.writeFileSync(path.join(out,'font-files-before.json'),JSON.stringify({codepointsNonAscii:nonAscii.length,res},null,1));
console.log(JSON.stringify(res.map(r=>({label:r.label,files:r.files,bytes:r.bytes})),null,1)); console.log(res[0].list.join('\n'));
