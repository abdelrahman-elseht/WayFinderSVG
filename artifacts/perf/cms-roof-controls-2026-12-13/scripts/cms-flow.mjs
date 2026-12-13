// Drives the CMS roof-name controls through the admin UI (Playwright), publishes to a throwaway content store (WAYFINDING_CONTENT_STORE on E:),
// and checks the kiosk map through the dev hook window.__roofNames. Admin credentials are read from apps/web/.env.local and never printed.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
const BASE = 'http://127.0.0.1:3923'; const OUT = path.resolve('../cms-flow'); fs.mkdirSync(path.join(OUT, 'video'), { recursive: true });
const env = Object.fromEntries(fs.readFileSync('F:/projects/WaySvgOpt/apps/web/.env.local', 'utf8').split(/\r?\n/).filter(l => l.includes('=')).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
// /cms is not behind the proxy challenge, so the Basic header is sent up front (the page checks it itself).
const extraHTTPHeaders = { Authorization: 'Basic ' + Buffer.from(`${env.WAYFINDING_ADMIN_USER}:${env.WAYFINDING_ADMIN_PASSWORD}`).toString('base64') };
const ROOM = 'G-05'; const ROOM_ID = 'B03-GF-G-05';
const results = []; let failed = 0; const sleep = ms => new Promise(r => setTimeout(r, ms));
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); if (!ok) failed++; console.log(ok ? 'PASS' : 'FAIL', name, detail); };
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
const cmsCtx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, extraHTTPHeaders, recordVideo: { dir: path.join(OUT, 'video'), size: { width: 960, height: 540 } } });
const kioskCtx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
const cms = await cmsCtx.newPage(); cms.setDefaultTimeout(120000);
const errors = []; cms.on('pageerror', e => errors.push(String(e)));

const kioskLabel = async lang => {
  const page = await kioskCtx.newPage(); page.setDefaultTimeout(120000);
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__roofNames?.labels().length > 5);
  if (lang === 'ar') { await page.locator('.language-button').click(); await page.waitForFunction(() => window.__roofNames?.language === 'ar'); }
  await page.waitForFunction(() => window.__roofNames.tiers === 3); await sleep(300);
  const all = await page.evaluate(() => [0, 1, 2].map(t => window.__roofNames.labels(t).map(l => ({ id: l.id, mode: l.mode, lines: l.lines.map(x => x.text), fontPlan: l.fontPlan, emPx: l.emPx, rotated: l.rotated, center: l.center, customInk: l.customInk }))));
  return { page, all, room: all[0].find(l => l.id === ROOM_ID) };
};
const roofFieldset = () => cms.locator('.cms-roof-text');
const selects = () => roofFieldset().locator('select');
const publish = async () => { await cms.getByRole('button', { name: 'Publish' }).click(); await cms.locator('.cms-status', { hasText: 'Published content is live' }).waitFor(); };
const previewLabel = async () => { await sleep(500); return cms.evaluate(id => { const l = window.__roofNames?.labels(0).find(x => x.id === id); return l && { mode: l.mode, lines: l.lines.map(x => x.text), fontPlan: l.fontPlan, rotated: l.rotated, customInk: l.customInk }; }, ROOM_ID); };
const shotForm = async name => { await cms.screenshot({ path: path.join(OUT, name + '.png') }); await cms.locator('.cms-block-preview').screenshot({ path: path.join(OUT, name + '-preview.png') }); await roofFieldset().screenshot({ path: path.join(OUT, name + '-roof-fieldset.png') }); };

// Baseline kiosk layout of every room, all tiers, both languages (before any edit).
const base = { en: await kioskLabel('en'), ar: await kioskLabel('ar') };
await base.en.page.screenshot({ path: path.join(OUT, 'kiosk-0-baseline-en.png') }); await base.ar.page.screenshot({ path: path.join(OUT, 'kiosk-0-baseline-ar.png') });
const baseJson = { en: JSON.stringify(base.en.all), ar: JSON.stringify(base.ar.all) };
check('baseline: G-05 has roof text at default zoom', base.en.room.mode !== 'none', JSON.stringify({ mode: base.en.room.mode, lines: base.en.room.lines, emPx: +base.en.room.emPx.toFixed(2) }));
await base.en.page.close(); await base.ar.page.close();

await cms.goto(BASE + '/cms?floorId=GF', { waitUntil: 'load' });
await cms.getByRole('button', { name: `Edit ${ROOM}` }).click();
await cms.waitForFunction(() => window.__roofNames?.labels().length);
const original = await previewLabel();
check('preview shows real roof text for the room (hook on the CMS page)', original && original.mode !== 'none', JSON.stringify(original));
check('preview layout equals the kiosk map layout at default zoom (mode, lines, font, orientation)', original.mode === base.en.room.mode && JSON.stringify(original.lines) === JSON.stringify(base.en.room.lines) && Math.abs(original.fontPlan - base.en.room.fontPlan) < 1e-6 && original.rotated === base.en.room.rotated);
check('old floating sticker is gone from the preview', await cms.locator('.cms-block-preview .map-label, .cms-block-sticker').count() === 0);
await shotForm('cms-1-default-en');

// R1: low-contrast colour, content=name, new en/ar sticker text.
await roofFieldset().locator('input[type=color]').fill('#cccccc');
const warn = (await roofFieldset().locator('#cms-roof-contrast').innerText()).replace(/\s+/g, ' ');
check('low-contrast colour shows ratios and a warning', /roof \d+\.\d\d:1/.test(warn) && /hover roof \d+\.\d\d:1/.test(warn) && /selected roof \d+\.\d\d:1/.test(warn) && /Warning: below 4\.5:1/.test(warn) && /Saving is still allowed/.test(warn), warn);
await selects().nth(0).selectOption('name');
const stickerBox = cms.locator('.cms-localized', { hasText: 'Visible map sticker label' });
await stickerBox.locator('textarea').nth(0).fill('Test Hall'); await stickerBox.locator('textarea').nth(1).fill('قاعة الاختبار');
const p1 = await previewLabel();
check('preview updates live: name only, new text, custom ink', p1.mode === 'name' && p1.lines[0] === 'Test Hall' && p1.customInk === '#cccccc', JSON.stringify(p1));
await shotForm('cms-2-lowcontrast-name-en');
await cms.locator('.cms-preview-heading select').selectOption('ar'); await sleep(700);
const p1ar = await previewLabel();
check('preview in Arabic uses the Arabic sticker text', p1ar.lines[0] === 'قاعة الاختبار', JSON.stringify(p1ar));
await shotForm('cms-3-lowcontrast-name-ar');
await cms.locator('.cms-preview-heading select').selectOption('en');
await cms.getByRole('button', { name: 'Save draft' }).click(); await cms.locator('.cms-status', { hasText: 'Draft saved safely' }).waitFor();
check('saving a low-contrast colour is allowed (draft saved)', !(await cms.locator('.cms-error').count()));
await publish();
let k = await kioskLabel('en'); const r1 = k.room; await k.page.screenshot({ path: path.join(OUT, 'kiosk-1-name-colour-text-en.png') });
check('kiosk en: sticker text, name-only, custom ink', r1.mode === 'name' && r1.lines[0] === 'Test Hall' && r1.customInk === '#cccccc', JSON.stringify(r1)); await k.page.close();
k = await kioskLabel('ar'); check('kiosk ar: Arabic sticker text', k.room.lines[0] === 'قاعة الاختبار', JSON.stringify(k.room)); await k.page.screenshot({ path: path.join(OUT, 'kiosk-1-name-colour-text-ar.png') }); await k.page.close();

// R2: code only.
await selects().nth(0).selectOption('code');
const p2 = await previewLabel(); check('preview: code only', p2.mode === 'code' && p2.lines.join() === ROOM, JSON.stringify(p2));
await publish(); k = await kioskLabel('en');
check('kiosk: code only', k.room.mode === 'code' && k.room.lines.join() === ROOM, JSON.stringify(k.room)); await k.page.screenshot({ path: path.join(OUT, 'kiosk-2-code-en.png') }); await k.page.close();

// R3: name + size larger.
await selects().nth(0).selectOption('name'); await selects().nth(1).selectOption('larger');
const p3 = await previewLabel(); check('preview: larger font than normal', p3.fontPlan > p1.fontPlan * 1.05, `${p1.fontPlan.toFixed(2)} -> ${p3.fontPlan.toFixed(2)}`);
await publish(); k = await kioskLabel('en');
check('kiosk: larger text (font ratio to normal)', k.room.fontPlan > r1.fontPlan * 1.05, `${r1.fontPlan.toFixed(2)} -> ${k.room.fontPlan.toFixed(2)} ratio ${(k.room.fontPlan / r1.fontPlan).toFixed(3)}`);
await k.page.screenshot({ path: path.join(OUT, 'kiosk-3-larger-en.png') }); await k.page.close();

// R4: hide.
await roofFieldset().getByLabel('Show name on the roof').uncheck();
const p4 = await previewLabel(); check('preview: hidden shows no roof text', p4.mode === 'none' && p4.lines.length === 0, JSON.stringify(p4));
await shotForm('cms-4-hidden-en'); await publish(); k = await kioskLabel('en');
check('kiosk: hidden room has no roof text', k.room.mode === 'none' && k.room.lines.length === 0, JSON.stringify(k.room));
await k.page.getByRole('button', { name: 'Browse' }).first().click(); await k.page.locator('#room-search').fill('Audit');
await k.page.locator('[data-room-id]').first().click(); await k.page.locator('.detail-card').waitFor();
check('hidden room stays in the directory and selectable', await k.page.locator('.detail-card').isVisible());
await k.page.screenshot({ path: path.join(OUT, 'kiosk-4-hidden-selected-en.png') }); await k.page.close();

// R5: reset to defaults, kiosk must equal the baseline for every room, tier and language.
await roofFieldset().getByRole('button', { name: /Reset roof name to defaults/ }).click();
await stickerBox.getByRole('button', { name: /Use source name/ }).count();
await cms.getByRole('button', { name: /Use source name/ }).click();
const p5 = await previewLabel(); check('preview after reset equals the original', JSON.stringify(p5) === JSON.stringify(original), JSON.stringify(p5));
await shotForm('cms-5-reset-en'); await publish();
for (const lang of ['en', 'ar']) { k = await kioskLabel(lang); check(`kiosk ${lang}: every room, all 3 tiers identical to the pre-edit baseline`, JSON.stringify(k.all) === baseJson[lang], `${k.all.reduce((s, t) => s + t.length, 0)} layouts`); if (lang === 'en') await k.page.screenshot({ path: path.join(OUT, 'kiosk-5-reset-en.png') }); await k.page.close(); }
check('no page errors in the CMS page', errors.length === 0, errors.join(' | ').slice(0, 300));
await cmsCtx.close(); await kioskCtx.close(); await browser.close();
fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ failed, results }, null, 1));
console.log(failed ? `FAILED ${failed}` : 'ALL PASS');
