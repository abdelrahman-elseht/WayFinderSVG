// Turns E:/tmp/waysvg/collected-cms.json (from collect.mjs) into fit-counts.json, overflow-check.json and contrast.json.
import fs from 'node:fs';
const OUT = new URL('..', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1');
const data = JSON.parse(fs.readFileSync('E:/tmp/waysvg/collected-cms.json', 'utf8'));
const palette = fs.readFileSync('F:/projects/WaySvgOpt/apps/web/components/palette.ts', 'utf8');
const ch = v => { const s = v / 255; return s <= .03928 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4; };
const lum = hex => { const n = parseInt(hex.slice(1), 16); return .2126 * ch(n >> 16 & 255) + .7152 * ch(n >> 8 & 255) + .0722 * ch(n & 255); };
const contrast = (x, y) => { const [hi, lo] = [lum(x), lum(y)].sort((p, q) => q - p); return (hi + .05) / (lo + .05); };
const INKS = [palette.match(/ink: '(#[0-9A-F]{6})'/)[1], '#FFFFFF', '#000000'];
const inkFor = c => INKS.find(i => contrast(i, c) >= 4.5) ?? [...INKS].sort((p, q) => contrast(q, c) - contrast(p, c))[0];
const inside = (p, poly) => { let r = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; const cr = (p[0] - xi) * (yj - yi) - (p[1] - yi) * (xj - xi); if (Math.abs(cr) < 1e-6 * Math.hypot(xj - xi, yj - yi) && p[0] >= Math.min(xi, xj) - 1e-6 && p[0] <= Math.max(xi, xj) + 1e-6 && p[1] >= Math.min(yi, yj) - 1e-6 && p[1] <= Math.max(yi, yj) + 1e-6) return true; if ((yi > p[1]) !== (yj > p[1]) && p[0] < (xj - xi) * (p[1] - yi) / (yj - yi) + xi) r = !r; } return r; };
const fit = {}; const overflow = { rule: 'every glyph quad corner of every text line lies inside (or on) its block footprint polygon (the polygon the renderer used)', results: {}, totalQuads: 0, totalOutside: 0 };
const colors = new Map();
for (const [key, d] of Object.entries(data)) {
  fit[key] = { canvas: d.canvas, atlas: d.stats, tiers: {} };
  d.tiers.forEach((labels, t) => {
    const counts = { name: 0, wrapped: 0, 'name-code': 0, code: 0, none: 0 }; const none = []; const minEm = []; let quads = 0, outside = 0; const bad = [];
    for (const l of labels) {
      counts[l.mode]++; if (l.mode === 'none') none.push(`${l.code}`); else minEm.push(l.emPx);
      colors.set(l.color, (colors.get(l.color) ?? 0) + 1);
      for (const line of l.lines) for (const c of line.quad) { quads++; if (!inside(c, l.polygon)) { outside++; bad.push(l.id); } }
    }
    fit[key].tiers[t] = { blocks: labels.length, counts, none, minEmPx: minEm.length ? +Math.min(...minEm).toFixed(2) : null, maxEmPx: minEm.length ? +Math.max(...minEm).toFixed(2) : null };
    overflow.results[`${key}|tier${t}`] = { cornersChecked: quads, outside, blocks: [...new Set(bad)] };
    overflow.totalQuads += quads; overflow.totalOutside += outside;
  });
}
fs.writeFileSync(`${OUT}/fit-counts.json`, JSON.stringify(fit, null, 1));
fs.writeFileSync(`${OUT}/overflow-check.json`, JSON.stringify(overflow, null, 1));
const sel = palette.match(/selection: '(#[0-9A-F]{6})'/)[1], hov = palette.match(/hover: '(#[0-9A-F]{6})'/)[1];
const all = [...new Set([...colors.keys(), ...[...palette.matchAll(/classroom: '(#\w+)'|office: '(#\w+)'|laboratory: '(#\w+)'|service: '(#\w+)'|restroom: '(#\w+)'|circulation: '(#\w+)'|other: '(#\w+)'/g)].map(m => m.slice(1).find(Boolean)), sel, hov])];
const rows = all.map(c => ({ roof: c, ink: inkFor(c), ratio: +contrast(inkFor(c), c).toFixed(2), pass: contrast(inkFor(c), c) >= 4.5, role: c === sel ? 'selected roof' : c === hov ? 'hover roof' : 'block roof (palette)' }));
fs.writeFileSync(`${OUT}/contrast.json`, JSON.stringify({ rule: 'WCAG 2.x contrast ratio of ink over flat roof colour (unlit palette value); required >= 4.5', inks: INKS, roofColoursUsedOnFloors: Object.fromEntries(colors), rows, minRatio: Math.min(...rows.map(r => r.ratio)) }, null, 1));
for (const [k, v] of Object.entries(fit)) console.log(k, JSON.stringify(v.tiers[0].counts), 'none:', v.tiers[0].none.join(','), 'em', v.tiers[0].minEmPx, '-', v.tiers[0].maxEmPx);
console.log('outside corners', overflow.totalOutside, '/', overflow.totalQuads, 'min contrast', Math.min(...rows.map(r => r.ratio)));
