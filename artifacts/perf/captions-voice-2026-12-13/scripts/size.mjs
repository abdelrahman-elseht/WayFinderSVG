// Evidence only: estimates the client JS added by captions + voice (gzip). New modules are minified with rolldown (react, lucide, i18n and
// routePlayback stay external because they are already in the kiosk bundle); the WayfindingApp additions are bounded by the gzip of every
// changed line that mentions the new names (upper bound: those lines also hold old code). No production build is run.
import fs from 'node:fs'; import zlib from 'node:zlib'; import path from 'node:path';
import { rolldown } from 'rolldown';
const REPO = 'F:/projects/WaySvgOpt'; const OUT = new URL('../', import.meta.url).pathname.replace(/^\/(\w:)/, '$1');
const gz = (text) => zlib.gzipSync(Buffer.from(text), { level: 9 }).length;
const bundle = async (file, define = {}, absolute = false) => {
  const b = await rolldown({ input: absolute ? file : path.join(REPO, file), external: [/^react/, /^lucide-react/, /^@wayfinding\//, /routePlayback/, /\.css$/], logLevel: 'silent', transform: { define, jsx: { runtime: 'automatic' } } });
  const { output } = await b.generate({ minify: true, format: 'esm' }); return output[0].code;
};
const treeShaken = async (file, names) => {
  const entry = path.join('E:/tmp/waysvg', `size-entry-${path.basename(file)}.mjs`);
  fs.writeFileSync(entry, `export { ${names.join(', ')} } from ${JSON.stringify(path.join(REPO, file).replace(/\\/g, '/'))};\n`);
  return bundle(entry.replace(REPO + '/', ''), { 'process.env.NODE_ENV': '"production"' }, true);
};
async function minifyBody(blocks, jsx = [2, 3, 6]) {
  const file = 'E:/tmp/waysvg/size-app-blocks.tsx';
  fs.writeFileSync(file, `export function f(){\n${blocks.map((b, i) => jsx.includes(i) ? `  const j${i} = (<>${b}</>);` : `  ${b}`).join('\n')}\n}\n`);
  return bundle(file, { 'process.env.NODE_ENV': '"production"' }, true);
}
const stepsCode = await treeShaken('apps/web/lib/route-steps.ts', ['buildRouteSteps', 'planSteps', 'stretchParts', 'stepIndexAt']);
const capCode = await bundle('apps/web/components/RouteCaptions.tsx', { 'process.env.NODE_ENV': '"production"' });
// WayfindingApp additions: the real blocks are cut out of the file and minified as function bodies (identifiers stay free variables).
const appText = fs.readFileSync(path.join(REPO, 'apps/web/components/WayfindingApp.tsx'), 'utf8').replace(/\r\n/g, '\n');
const cut = (from, to) => { const i = appText.indexOf(from); const j = appText.indexOf(to, i); if (i < 0 || j < 0) throw new Error('marker ' + from); return appText.slice(i, j + to.length); };
const blocks = [
  cut('const routeSteps = useMemo', 'const playbackParts = useMemo(() => stretchParts(basePlaybackParts, stepPlan), [basePlaybackParts, stepPlan]);'),
  cut('stepsRef.current = routeSteps;', '}, []);'),
  cut('{settings.captionsEnabled &&', '/>}'),
  cut('{settings.voiceEnabled && <button', '</button>}'),
  "syncCaption(next, true); syncCaption(liveProgress.current, false); voicedIndexRef.current = completeImmediately ? captionIndexRef.current : -1; syncCaption(progress, false);",
  "useEffect(() => { if (playbackPhase === 'playing') return; syncCaption(liveProgress.current, false); }, [routeSteps, stepPlan, playbackPhase, playbackProgress, syncCaption]);",
  "<ol data-testid=\"route-steps\">{routeSteps.map((step, index) => <li key={`${step.nodeId}-${step.kind}-${index}`} aria-current={playbackPhase !== 'idle' && index === captionIndex ? 'step' : undefined}>{step.text[language]}</li>)}</ol>",
];
const appCode = await minifyBody(blocks);
// Code the change removed from WayfindingApp (from the file as read before editing): counted against the additions.
const removed = [
  "<ol>{route.instructions.map((instruction, index) => <li key={`${instruction.nodeId}-${index}`}>{instruction.type === 'arrival' && partialRoute ? t(language, 'mappedSegmentEnd') : destinationRoom?.navigationNote && ['arrival', 'destination-left', 'destination-right'].includes(instruction.type) ? t(language, instruction.type === 'destination-left' ? 'mappedApproachLeft' : instruction.type === 'destination-right' ? 'mappedApproachRight' : 'mappedApproachArrival') : instruction.text[language]}</li>)}</ol>",
  "const currentInstruction = transitionInstruction ?? (playbackPhase === 'complete' ? routeInstructions.at(-1) : routeInstructions[0]);",
  "useEffect(() => { if (journeyStarted && currentInstruction) audio.current?.speak(currentInstruction.text[language], language); }, [journeyStarted, currentInstruction, language]);",
];
const removedCode = await minifyBody(removed, [0]);
const i18n = fs.readFileSync(path.join(REPO, 'packages/i18n/src/index.ts'), 'utf8').split(/\r?\n/).filter(l => /^\s+(step[A-Z]\w*|voice[A-Z]\w*|captionsLabel|captionNext):/.test(l));
const css = fs.readFileSync(path.join(REPO, 'apps/web/app/kiosk.css'), 'utf8').split(/\r?\n/).filter(l => /route-captions|caption-/.test(l));
const parts = { 'route-steps.ts (minified)': stepsCode, 'RouteCaptions.tsx (minified)': capCode, 'WayfindingApp additions (minified blocks)': appCode, 'i18n strings en+ar (raw lines)': i18n.join('\n'), 'CSS (raw lines)': css.join('\n') };
const rows = Object.entries(parts).map(([name, text]) => ({ name, rawBytes: Buffer.byteLength(text), gzipBytes: gz(text) }));
const jsGz = rows.filter(r => !/CSS/.test(r.name)).reduce((n, r) => n + r.gzipBytes, 0);
// one gzip stream over all JS parts is smaller than the sum of separate streams: report both
const removedGz = gz(removedCode);
const joined = gz(Object.entries(parts).filter(([n]) => !/CSS/.test(n)).map(([, t]) => t).join('\n'));
const result = { budgetGzipBytes: 4096, rows, jsSumOfSeparateGzip: jsGz, jsOneStreamGzip: joined, removedFromAppGzip: removedGz, netJsSumOfSeparateGzip: jsGz - removedGz, netJsOneStreamGzip: joined - removedGz, cssGzip: rows.find(r => /CSS/.test(r.name)).gzipBytes, withinBudget: joined - removedGz <= 4096, note: 'estimate; new lucide icons add path data (about 150 B each, 9 icons if none were bundled yet: ArrowUp, ArrowUpLeft, Check, CornerUpLeft, CornerUpRight, Layers, MapPin, Navigation; ArrowUpRight and Volume2/VolumeX already used)' };
fs.writeFileSync(path.join(OUT, 'size.json'), JSON.stringify(result, null, 2)); console.log(JSON.stringify(result, null, 2));
