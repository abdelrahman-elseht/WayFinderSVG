// Gives GF room G-05 a custom dark-red roof-text colour via the CMS UI (throwaway store on E:), then checks the kiosk roof text colour
// unselected / hovered / selected by pixel sampling at 3x zoom, and screenshots the CMS roof-text fieldset.
import { chromium } from 'playwright';
import fs from 'node:fs'; import path from 'node:path';
const BASE = 'http://127.0.0.1:3925'; const OUT = path.resolve('..'); const SHOTS = path.join(OUT, 'screenshots');
const env = Object.fromEntries(fs.readFileSync('F:/projects/WaySvgOpt/apps/web/.env.local', 'utf8').split(/\r?\n/).filter(l => l.includes('=')).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
const extraHTTPHeaders = { Authorization: 'Basic ' + Buffer.from(`${env.WAYFINDING_ADMIN_USER}:${env.WAYFINDING_ADMIN_PASSWORD}`).toString('base64') };
const ROOM = 'G-05'; const ROOM_ID = 'B03-GF-G-05'; const RED = '#8b0000';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
const cmsCtx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, extraHTTPHeaders });
const cms = await cmsCtx.newPage(); cms.setDefaultTimeout(120000);
await cms.goto(BASE + '/cms?floorId=GF', { waitUntil: 'load' });
await cms.getByRole('button', { name: `Edit ${ROOM}` }).click();
const fs_ = cms.locator('.cms-roof-text');
await fs_.locator('input[type=color]').fill(RED); await sleep(500);
const warnText = (await fs_.locator('#cms-roof-contrast').innerText()).replace(/\s+/g, ' ');
const noteText = (await fs_.locator('#cms-roof-selected-note').innerText());
await fs_.screenshot({ path: path.join(SHOTS, 'cms-roof-fieldset-dark-red.png') });
await fs_.locator('input[type=color]').fill('#cccccc'); await sleep(400);
const warnLow = (await fs_.locator('#cms-roof-contrast').innerText()).replace(/\s+/g, ' ');
await fs_.screenshot({ path: path.join(SHOTS, 'cms-roof-fieldset-low-contrast-warning.png') });
await fs_.locator('input[type=color]').fill(RED);
await cms.getByRole('button', { name: 'Publish' }).click(); await cms.locator('.cms-status', { hasText: 'Published content is live' }).waitFor();
await cmsCtx.close();

const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
const page = await ctx.newPage(); page.setDefaultTimeout(120000);
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.waitForFunction(() => window.__roofNames?.labels().length > 5);
await page.waitForFunction(() => window.__roofNames.tiers === 3);
const info = await page.evaluate(id => ({ customInk: window.__roofNames.labels(0).find(l => l.id === id).customInk, zoom: window.__roofNames.zoom() }), ROOM_ID);
// zoom 3x toward the room: wheel over its projected centre
const pos = await page.evaluate(id => window.__roofNames.project(id), ROOM_ID);
await page.mouse.move(pos.x, pos.y);
const zoomTo3x = async () => {
for (let i = 0; i < 40 && (await page.evaluate(() => window.__roofNames.zoom())) < info.zoom * 3; i++) { await page.mouse.wheel(0, -20); await sleep(80); }
await sleep(800);
// pan so the room is centred: drag by the offset between its projected centre and the middle of the map area
let p = await page.evaluate(id => window.__roofNames.project(id), ROOM_ID);
await page.mouse.move(900, 600); await page.mouse.down(); await page.mouse.move(900 + (1000 - p.x) / 2, 600 + (560 - p.y) / 2, { steps: 8 }); await page.mouse.move(900 + (1000 - p.x), 600 + (560 - p.y), { steps: 8 }); await page.mouse.up(); await sleep(1000);
};
await zoomTo3x();
const z = await page.evaluate(() => window.__roofNames.zoom());
const pos2 = await page.evaluate(id => window.__roofNames.project(id), ROOM_ID);
const box = { x: Math.max(0, Math.round(pos2.x - 150)), y: Math.max(0, Math.round(pos2.y - 80)), width: 300, height: 160 };
// dominant text colour = pixels farthest from the roof colour (most common colour in the crop is the roof)
const sample = async name => {
  const file = path.join(SHOTS, name + '.png'); await page.screenshot({ path: file, clip: box });
  const b64 = fs.readFileSync(file).toString('base64');
  return page.evaluate(async src => {
    const img = new Image(); img.src = 'data:image/png;base64,' + src; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data; const counts = new Map();
    for (let i = 0; i < d.length; i += 4) { const k = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2]; counts.set(k, (counts.get(k) || 0) + 1); }
    const [roof] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
    const rr = roof >> 16, rg = (roof >> 8) & 255, rb = roof & 255; let best = null, bd = -1;
    for (const [k, n] of counts) { if (n < 6) continue; const dist = Math.hypot((k >> 16) - rr, ((k >> 8) & 255) - rg, (k & 255) - rb); if (dist > bd) { bd = dist; best = k; } }
    const hex = k => '#' + k.toString(16).padStart(6, '0').toUpperCase();
    return { roof: hex(roof), text: hex(best) };
  }, b64);
};
const results = { room: ROOM_ID, customColour: RED.toUpperCase(), labelCustomInk: info.customInk, zoomBefore: info.zoom, zoomAfter: z, cms: { warningWithDarkRed: warnText, selectedNote: noteText.replace(/\s+/g, ' '), warningWithLowContrast: warnLow } };
await page.mouse.move(5, 5); await sleep(400);
results.unselected = await sample('kiosk-3x-unselected');
await page.mouse.move(pos2.x + 60, pos2.y + 40); await sleep(500); // hover over the block (not its text centre)
results.hover = await sample('kiosk-3x-hover');
await page.mouse.move(5, 5); await sleep(300);
await page.mouse.click(pos2.x + 60, pos2.y + 40); await page.locator('.detail-card').waitFor(); await sleep(1500); await zoomTo3x();
const pos3 = await page.evaluate(id => window.__roofNames.project(id), ROOM_ID); box.x = Math.max(0, Math.round(pos3.x - 150)); box.y = Math.max(0, Math.round(pos3.y - 80)); await page.mouse.move(5, 5); await sleep(1200);
results.zoomSelected = await page.evaluate(() => window.__roofNames.zoom());
results.selected = await sample('kiosk-3x-selected');
await page.screenshot({ path: path.join(SHOTS, 'kiosk-3x-selected-full.png') });
// idle invalidates over 2 s and draw calls
await sleep(1500);
const f0 = await page.evaluate(() => window.__roofNames.renderFrames()); await sleep(2000); const f1 = await page.evaluate(() => window.__roofNames.renderFrames());
results.idleFramesIn2s = f1 - f0;
results.drawCalls = await page.evaluate(() => window.__roofNames.drawCalls());
fs.writeFileSync(path.join(OUT, 'colours.json'), JSON.stringify(results, null, 1));
console.log(JSON.stringify(results, null, 1));
await browser.close();
