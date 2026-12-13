import fs from 'node:fs';
const EV = 'F:/projects/WaySvgOpt/artifacts/perf/door-roof-survey-2026-12-13';
const names = JSON.parse(fs.readFileSync('E:/tmp/waysvg/gf-names.json', 'utf8')).map(({ id, code, en, ar, category }) => ({ id, code, en, ar, category }));
const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Roof text canvas prototype (throwaway)</title>
<style>html,body{margin:0;background:#f6f7f2;font-family:"Segoe UI",sans-serif}#out{font:12px "Segoe UI";padding:4px 8px}</style>
</head><body>
<canvas id="c" width="1920" height="1080"></canvas>
<script>
// Throwaway prototype: canvas text for roof names. Font spec from the plan: 700 32px "Segoe UI".
const DATA = ${JSON.stringify(names)};
const FONT = '700 32px "Segoe UI"';
const ctx = document.getElementById('c').getContext('2d');
const results = { font: FONT, fontCheck: document.fonts.check(FONT), fallbackCheck: null, samples: {}, names: [] };
function measure(text, dir, font = FONT) { ctx.font = font; ctx.direction = dir; const m = ctx.measureText(text); ctx.direction = 'ltr'; return { width: +m.width.toFixed(2), ascent: +m.actualBoundingBoxAscent.toFixed(2), descent: +m.actualBoundingBoxDescent.toFixed(2) }; }
// Fallback check: a clearly different family must measure differently, proving "Segoe UI" is really used.
results.weightCheck = { arabic400: measure('المدخل الرئيسي', 'rtl', '400 32px "Segoe UI"').width, arabic700: measure('المدخل الرئيسي', 'rtl', '700 32px "Segoe UI"').width, latin400: measure('Vip Salon', 'ltr', '400 32px "Segoe UI"').width, latin700: measure('Vip Salon', 'ltr', '700 32px "Segoe UI"').width };
results.fallbackCheck = { segoe: measure('Vip Salon', 'ltr').width, monospace: measure('Vip Salon', 'ltr', '700 32px monospace').width };
// Draw samples: English, Arabic (direction rtl), both as plain and as they would sit on a foreshortened, rotated roof plane.
ctx.fillStyle = '#f6f7f2'; ctx.fillRect(0, 0, 1920, 1080);
ctx.fillStyle = '#223735'; ctx.font = FONT; ctx.textBaseline = 'alphabetic';
const sampleEn = 'Main Entrance', sampleAr = 'المدخل الرئيسي', sampleCode = 'G-01';
ctx.direction = 'ltr'; ctx.fillText(sampleEn, 60, 90);
ctx.direction = 'rtl'; ctx.textAlign = 'right'; ctx.fillText(sampleAr, 1860, 90); ctx.textAlign = 'left'; ctx.direction = 'ltr';
results.samples.en = measure(sampleEn, 'ltr'); results.samples.ar = measure(sampleAr, 'rtl');
// Roof-like sample: text drawn flat on a plane seen at the app camera elevation (about 53 degrees, vertical scale sin(53) = 0.80) and yawed by the camera azimuth (about 12.8 degrees).
const yaw = Math.atan(5 / 22), elev = Math.atan2(30, Math.hypot(5, 22));
const flatScale = Math.sin(elev);
ctx.save(); ctx.translate(120, 330); ctx.rotate(-yaw); ctx.scale(1, flatScale); ctx.fillStyle = '#156e5e'; ctx.font = FONT; ctx.fillText(sampleEn, 0, 0); ctx.restore();
ctx.save(); ctx.translate(1800, 330); ctx.rotate(-yaw); ctx.scale(1, flatScale); ctx.direction = 'rtl'; ctx.textAlign = 'right'; ctx.fillStyle = '#156e5e'; ctx.font = FONT; ctx.fillText(sampleAr, 0, 0); ctx.restore();
results.samples.flatScale = +flatScale.toFixed(4); results.samples.yawDeg = +(yaw * 180 / Math.PI).toFixed(2);
ctx.fillStyle = '#223735'; ctx.font = '400 16px "Segoe UI"'; ctx.direction = 'ltr';
ctx.fillText('Prototype (throwaway): canvas 700 32px "Segoe UI", direction rtl for Arabic. Lower row: roof-plane foreshortening 0.80, yaw 12.8 deg.', 60, 420);
// Measure every GF name in both languages (plus the room code in the same font).
for (const r of DATA) results.names.push({ id: r.id, code: r.code, category: r.category, en: { text: r.en, ...measure(r.en, 'ltr') }, ar: { text: r.ar, ...measure(r.ar, 'rtl') }, code32: measure(r.code, 'ltr') });
window.__results = results;
document.title = 'ready';
</script></body></html>`;
fs.mkdirSync(`${EV}/prototype`, { recursive: true });
fs.writeFileSync(`${EV}/prototype/index.html`, html);
console.log('wrote', `${EV}/prototype/index.html`, names.length, 'names');
