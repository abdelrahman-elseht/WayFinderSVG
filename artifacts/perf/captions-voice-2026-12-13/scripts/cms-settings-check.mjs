// Evidence only: CMS kiosk-direction switches (captions, voice) against a throwaway settings store and content store on E:.
// Kiosk: route played at 1920x1080, caption strip and mute button checked. CMS: switches off, saved and published, then back on.
// Admin credentials are read from apps/web/.env.local and never printed. Dev server: 127.0.0.1:3931 (started by the caller).
import { chromium } from 'playwright';
import fs from 'node:fs';

const BASE = 'http://127.0.0.1:3931';
const OUT = 'F:/projects/WaySvgOpt/artifacts/perf/captions-voice-2026-12-13/cms-check';
const STORE = 'E:/tmp/waysvg/cms-settings-check/settings/B03-kiosk.json';
const sleep = ms => new Promise(r => setTimeout(r, ms));
fs.mkdirSync(OUT, { recursive: true });

const env = Object.fromEntries(fs.readFileSync('F:/projects/WaySvgOpt/apps/web/.env.local', 'utf8').split(/\r?\n/)
  .filter(l => l.includes('=')).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
const auth = 'Basic ' + Buffer.from(`${env.WAYFINDING_ADMIN_USER}:${env.WAYFINDING_ADMIN_PASSWORD}`).toString('base64');

const results = { loginMethod: 'HTTP Basic header from apps/web/.env.local on /cms (same as roof-controls cms-flow)', checks: [], steps: {}, consoleErrors: { kiosk: [], cms: [] }, storeFile: {} };
const check = (name, ok, detail = '') => { results.checks.push({ name, ok: !!ok, detail }); console.log(ok ? 'PASS' : 'FAIL', name, detail); };
const storeNow = () => fs.existsSync(STORE) ? JSON.parse(fs.readFileSync(STORE, 'utf8')) : null;

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
const kioskCtx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
const cmsCtx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, extraHTTPHeaders: { Authorization: auth } });
const kiosk = await kioskCtx.newPage(); const cms = await cmsCtx.newPage();
kiosk.setDefaultTimeout(120000); cms.setDefaultTimeout(120000);
const listen = (page, list) => {
  page.on('console', m => { if (m.type() === 'error') list.push(m.text()); });
  page.on('pageerror', e => list.push('pageerror: ' + String(e)));
};
listen(kiosk, results.consoleErrors.kiosk); listen(cms, results.consoleErrors.cms);

const kioskLoad = async () => {
  await kiosk.goto(BASE + '/', { waitUntil: 'load' });
  await kiosk.waitForFunction(() => document.querySelector('[data-testid="floor-map"][data-drawing-ready="true"] canvas'));
};

// Same route as the existing captions scripts: "Lounge" from the default start, then play.
const kioskPlay = async () => {
  await kiosk.locator('.mode-tabs button').nth(0).click();
  await kiosk.locator('#room-search').fill('Lounge');
  await kiosk.locator('[data-room-id]').first().click();
  await kiosk.locator('.detail-actions .primary-button').first().click();
  await kiosk.locator('.route-result.ok').waitFor({ state: 'visible' });
  // The route starts playing by itself once it is planned; clicking then would pause it, so only start it when it is not playing.
  const autoStarted = await kiosk.waitForFunction(() => window.__playback?.phase() === 'playing', null, { timeout: 5000 }).then(() => true, () => false);
  if (!autoStarted) {
    await kiosk.locator('[data-testid="playback-toggle"]').click();
    await kiosk.waitForFunction(() => window.__playback?.phase() === 'playing');
  }
  results.autoStartSeen = (results.autoStartSeen ?? []).concat(autoStarted);
  await sleep(1500);
};

const observe = () => kiosk.evaluate(() => {
  const box = el => {
    if (!el) return null;
    const b = el.getBoundingClientRect(); const s = getComputedStyle(el);
    return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), top: Math.round(b.top), bottom: Math.round(b.bottom), visible: b.width > 0 && b.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' };
  };
  const cap = document.querySelector('[data-testid="route-captions"]');
  const mute = document.querySelector('[data-testid="voice-mute-toggle"]');
  return {
    phase: window.__playback?.phase?.(),
    captions: cap ? { box: box(cap), step: cap.dataset.step, current: document.querySelector('[data-testid="caption-current"]')?.textContent ?? '', next: document.querySelector('[data-testid="caption-next"]')?.textContent ?? null } : null,
    mute: mute ? { box: box(mute), pressed: mute.getAttribute('aria-pressed') } : null,
    playbackBar: box(document.querySelector('.playback-controls')),
    playbackToggle: box(document.querySelector('[data-testid="playback-toggle"]')),
    routeSteps: document.querySelectorAll('[data-testid="route-steps"] li').length,
  };
});

async function setSwitches(captionsOn, voiceOn) {
  for (const [id, want] of [['setting-captions', captionsOn], ['setting-voice', voiceOn]]) {
    if ((await cms.locator(`#${id}`).isChecked()) !== want) await cms.locator(`label[for="${id}"]`).click();
    check(`CMS switch ${id} set to ${want ? 'on' : 'off'} before saving`, (await cms.locator(`#${id}`).isChecked()) === want);
  }
}
async function saveAndPublish(label) {
  await cms.locator('[data-testid="settings-save"]').click();
  await cms.locator('[data-testid="settings-status"]:has-text("Draft saved")').waitFor();
  await cms.locator('[data-testid="settings-publish"]').click();
  await cms.locator('[data-testid="settings-status"]:has-text("Published. Open kiosks")').waitFor();
  results.storeFile[label] = storeNow();
}

// ---- Step 1: kiosk with default settings (no store file yet, so defaults apply).
results.steps.beforeAnyChange = { storeFileExisted: fs.existsSync(STORE) };
await kioskLoad();
await kioskPlay();
const on1 = await observe();
results.steps.kioskDefaults = on1;
await kiosk.screenshot({ path: `${OUT}/on.png` });
check('Kiosk default: caption strip visible with text', !!on1.captions?.box.visible && on1.captions.current.trim().length > 0, JSON.stringify(on1.captions));
check('Kiosk default: caption strip sits above the playback bar', !!on1.captions && on1.captions.box.bottom <= on1.playbackBar.top, JSON.stringify({ captionsBottom: on1.captions?.box.bottom, playbarTop: on1.playbackBar?.top, captionsBox: on1.captions?.box, playbarBox: on1.playbackBar }));
check('Kiosk default: mute button visible', !!on1.mute?.box.visible, JSON.stringify(on1.mute));

// ---- Step 2: CMS switches off, save draft, publish; kiosk reload plays with both off.
await cms.goto(BASE + '/cms?floorId=GF', { waitUntil: 'load' });
await cms.locator('[data-testid="kiosk-settings"]').waitFor();
const defaults = { captions: await cms.locator('#setting-captions').isChecked(), voice: await cms.locator('#setting-voice').isChecked() };
results.steps.cmsDefaults = defaults;
check('CMS loads and shows the kiosk switches on by default', defaults.captions && defaults.voice, JSON.stringify(defaults));
await setSwitches(false, false);
await saveAndPublish('afterOff');
check('CMS: both switches off, saved as draft and published', storeNow()?.published?.captionsEnabled === false && storeNow()?.published?.voiceEnabled === false, JSON.stringify(storeNow()));
await cms.screenshot({ path: `${OUT}/cms.png` });

await kiosk.reload({ waitUntil: 'load' });
await kiosk.waitForFunction(() => document.querySelector('[data-testid="floor-map"][data-drawing-ready="true"] canvas'));
await kioskPlay();
const off = await observe();
results.steps.kioskOff = off;
await kiosk.screenshot({ path: `${OUT}/off.png` });
check('Kiosk off: route playing (control for the absence checks)', off.phase === 'playing' && off.routeSteps > 0, JSON.stringify({ phase: off.phase, routeSteps: off.routeSteps }));
check('Kiosk off: caption strip absent', off.captions === null && (await kiosk.locator('[data-testid="route-captions"]').count()) === 0, JSON.stringify(off.captions));
check('Kiosk off: mute button absent', off.mute === null && (await kiosk.locator('[data-testid="voice-mute-toggle"]').count()) === 0, JSON.stringify(off.mute));

// ---- Step 3: CMS switches back on, save draft, publish; kiosk reload shows both again.
await cms.reload({ waitUntil: 'load' });
await cms.locator('[data-testid="kiosk-settings"]').waitFor();
await setSwitches(true, true);
await saveAndPublish('afterOn');
check('CMS: both switches on, saved as draft and published', storeNow()?.published?.captionsEnabled === true && storeNow()?.published?.voiceEnabled === true, JSON.stringify(storeNow()));

await kiosk.reload({ waitUntil: 'load' });
await kiosk.waitForFunction(() => document.querySelector('[data-testid="floor-map"][data-drawing-ready="true"] canvas'));
await kioskPlay();
const onAgain = await observe();
results.steps.kioskOnAgain = onAgain;
await kiosk.screenshot({ path: `${OUT}/on-again.png` });
check('Kiosk back on: caption strip visible with text', !!onAgain.captions?.box.visible && onAgain.captions.current.trim().length > 0, JSON.stringify(onAgain.captions));
check('Kiosk back on: mute button visible', !!onAgain.mute?.box.visible, JSON.stringify(onAgain.mute));

// ---- Console errors.
check('Kiosk console errors: 0', results.consoleErrors.kiosk.length === 0, JSON.stringify(results.consoleErrors.kiosk));
check('CMS console errors: 0', results.consoleErrors.cms.length === 0, JSON.stringify(results.consoleErrors.cms));

await kioskCtx.close(); await cmsCtx.close(); await browser.close();
results.passed = results.checks.every(c => c.ok);
results.summary = `${results.checks.filter(c => c.ok).length}/${results.checks.length} checks passed`;
fs.writeFileSync(`${OUT}/result.json`, JSON.stringify(results, null, 2));
console.log(results.summary);
