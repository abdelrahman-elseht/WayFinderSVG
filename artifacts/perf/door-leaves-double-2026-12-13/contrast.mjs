// node contrast.mjs : WCAG contrast of the door token (and the selected-room leaf shade) vs floor, corridor, category roofs, hover, selected roof.
import fs from 'node:fs';
const ch = v => { const s = v / 255; return s <= .03928 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4; };
const L = h => { const n = parseInt(h.slice(1), 16); return .2126 * ch((n >> 16) & 255) + .7152 * ch((n >> 8) & 255) + .0722 * ch(n & 255); };
const cr = (a, b) => { const [x, y] = [L(a), L(b)].sort((p, q) => q - p); return +((x + .05) / (y + .05)).toFixed(2); };
const roofs = { floorBacking: '#F5F9FA', corridorFlat: '#E5EBEF', classroom: '#D9ECE9', office: '#DDE8F4', laboratory: '#F0E4C9', service: '#E9DDBF', restroom: '#E8E0DC', other: '#DCEAF6', hoverRoof: '#AFCFCB', selectedRoof: '#0B356F' };
const out = {};
for (const [name, tok] of Object.entries({ door: '#3949AB', selectedShade: process.argv[2] ?? '#9FA8DA' })) out[name] = { token: tok, vs: Object.fromEntries(Object.entries(roofs).map(([k, v]) => [k, cr(tok, v)])) };
out.forcedColors = { door: '#000000', vsRoom_F2F2F2: cr('#000000', '#F2F2F2'), vsRoomSide_D6D6D6: cr('#000000', '#D6D6D6'), vsSelection_FFFFFF: cr('#000000', '#FFFFFF') };
fs.writeFileSync(new URL('./contrast.json', import.meta.url), JSON.stringify(out, null, 2)); console.log(JSON.stringify(out, null, 1));
