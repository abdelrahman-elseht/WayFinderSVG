// Evidence only: CMS switches off then on change the kiosk (throwaway store E:/tmp/waysvg/captions/settings.json), mute button, keyboard use of the switches.
import fs from 'node:fs';
import path from 'node:path';
import { open, startRoute, watchCaptions, waitComplete, sleep, SETTINGS_FILE } from './lib.mjs';
const OUT = new URL('../', import.meta.url).pathname.replace(/^\/(\w:)/, '$1');
fs.rmSync(SETTINGS_FILE, { force: true });
const out = { steps: [] };
const note = (name, value) => { out.steps.push({ name, ...value }); console.log(name, JSON.stringify(value)); };
const storeJson = () => fs.existsSync(SETTINGS_FILE) ? JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8')) : null;

// 1. CMS: switch both off with the keyboard, save draft (kiosk unchanged), publish.
const cms = await open({ out: path.join(OUT, 'raw'), name: 'cms', video: true, path: 'cms', credentials: true });
const cp = cms.page;
await cp.locator('[data-testid="kiosk-settings"]').waitFor();
note('cms-defaults', { captions: await cp.locator('#setting-captions').isChecked(), voice: await cp.locator('#setting-voice').isChecked(), storeFile: storeJson() });
await cp.locator('#setting-captions').focus(); await cp.keyboard.press('Space');
await cp.keyboard.press('Tab'); await cp.keyboard.press('Space');
note('cms-toggled-by-keyboard', { captions: await cp.locator('#setting-captions').isChecked(), voice: await cp.locator('#setting-voice').isChecked() });
await cp.locator('[data-testid="settings-save"]').click(); await cp.locator('[data-testid="settings-status"]:has-text("Draft saved")').waitFor();
note('after-save-draft', { storeFile: storeJson() });
await cp.screenshot({ path: path.join(OUT, 'cms-settings-draft.png'), clip: { x: 0, y: 0, width: 1920, height: 420 } });
// the kiosk still shows captions (draft only)
const k0 = await open({ out: path.join(OUT, 'raw'), name: 'kiosk-draft' });
await startRoute(k0.page, 'gf', 'Lounge'); await sleep(800);
note('kiosk-with-draft-only', { captionsPresent: await k0.page.locator('[data-testid="route-captions"]').count(), muteButton: await k0.page.locator('[data-testid="voice-mute-toggle"]').count() });
await k0.close();
await cp.locator('[data-testid="settings-publish"]').click(); await cp.locator('[data-testid="settings-status"]:has-text("Published")').waitFor();
note('after-publish-off', { storeFile: storeJson() });
await cp.screenshot({ path: path.join(OUT, 'cms-settings-published-off.png'), clip: { x: 0, y: 0, width: 1920, height: 420 } });

// 2. Kiosk with both off: no caption strip, no mute button, no cue spoken.
const off = await open({ out: path.join(OUT, 'raw'), name: 'kiosk-off', video: true }); const op = off.page;
await startRoute(op, 'gf', 'Lounge'); await waitComplete(op); await sleep(500);
note('kiosk-switches-off', { captionsPresent: await op.locator('[data-testid="route-captions"]').count(), muteButton: await op.locator('[data-testid="voice-mute-toggle"]').count(),
  panelSteps: await op.locator('[data-testid="route-steps"] li').count(), cueSpeaks: (await op.evaluate(() => window.__ttsLog.filter(e => e.op === 'speak').map(e => e.text))), scrubberPresent: await op.locator('[data-testid="route-scrubber"]').count(), errors: off.errors });
await op.screenshot({ path: path.join(OUT, 'kiosk-switches-off.png') });
await off.close();

// 3. Switch both back on in the CMS and publish.
await cp.locator('#setting-captions').focus(); await cp.keyboard.press('Space'); await cp.keyboard.press('Tab'); await cp.keyboard.press('Space');
await cp.locator('[data-testid="settings-publish"]').click(); await cp.locator('[data-testid="settings-status"]:has-text("Published")').waitFor();
note('after-publish-on', { storeFile: storeJson(), cmsErrors: cms.errors });
await cms.close();

// 4. Kiosk with both on; mute button: pressed state, silent cues.
const on = await open({ out: path.join(OUT, 'raw'), name: 'kiosk-on-mute', video: true }); const np = on.page;
await startRoute(np, 'gf', 'Lounge');
const btn = np.locator('[data-testid="voice-mute-toggle"]');
note('kiosk-switches-on', { captionsPresent: await np.locator('[data-testid="route-captions"]').count(), muteButton: await btn.count(), pressed: await btn.getAttribute('aria-pressed') });
await waitComplete(np);
const before = await np.evaluate(() => window.__ttsLog.filter(e => e.op === 'speak').length);
await btn.click(); const pressed = await btn.getAttribute('aria-pressed');
// Replay: scrub to 0 and play again with the voice muted.
await np.locator('[data-testid="route-scrubber-slider"]').focus(); await np.keyboard.press('Home'); await sleep(300);
await np.evaluate(() => { window.__ttsLog.length = 0; });
await np.locator('[data-testid="playback-toggle"]').click(); await np.waitForFunction(() => window.__playback.phase() === 'complete'); await sleep(400);
const mutedLog = await np.evaluate(() => window.__ttsLog.map(e => ({ op: e.op, muted: e.muted, text: e.text })));
note('mute', { spokenBeforeMute: before, pressedAfterClick: pressed, afterMute: { speaks: mutedLog.filter(e => e.op === 'speak').length, allSilent: mutedLog.filter(e => e.op === 'speak').every(e => e.muted === true), log: mutedLog }, headerButtonPressed: await np.locator('.header-audio').getAttribute('aria-pressed') });
await btn.click(); note('unmute', { pressed: await btn.getAttribute('aria-pressed') });
await np.screenshot({ path: path.join(OUT, 'kiosk-on-mute.png') });
note('kiosk-errors', { errors: on.errors });
await on.close();
for (const n of ['cms', 'kiosk-off', 'kiosk-on-mute']) { const vdir = path.join(OUT, 'raw', `${n}-video`); const f = fs.readdirSync(vdir).find(x => x.endsWith('.webm')); fs.renameSync(path.join(vdir, f), path.join(OUT, `${n}.webm`)); fs.rmSync(vdir, { recursive: true }); }
fs.writeFileSync(path.join(OUT, 'cms-flow.json'), JSON.stringify(out, null, 2));
