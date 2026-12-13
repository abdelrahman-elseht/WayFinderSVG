// Evidence only: GF and cross-floor routes with captions on (en and ar), 1920x1080 video, caption vs arrow timing, scrub back, voice cue log, mute.
import fs from 'node:fs';
import path from 'node:path';
import { open, startRoute, watchCaptions, waitComplete, sleep, setSettings } from './lib.mjs';
const OUT = new URL('../', import.meta.url).pathname.replace(/^\/(\w:)/, '$1');
setSettings(true, true);
const results = {};
for (const [name, scenario, dest, lang] of [['gf-en', 'gf', 'Lounge', 'en'], ['gf-ar', 'gf', 'Lounge', 'ar'], ['cross-en', 'cross', 'F-31', 'en'], ['cross-ar', 'cross', 'F-31', 'ar']]) {
  const s = await open({ out: path.join(OUT, 'raw'), name, video: true, lang }); const { page } = s;
  await startRoute(page, scenario, dest);
  await watchCaptions(page);
  const plan = await page.evaluate(() => window.__playback.steps());
  await waitComplete(page); await sleep(600);
  const log = await page.evaluate(() => ({ cap: window.__capLog, tts: window.__ttsLog, duration: window.__playback.duration() }));
  await page.screenshot({ path: path.join(OUT, `${name}-complete.png`) });
  const ariaLive = await page.evaluate(() => { const el = document.querySelector('[data-testid="route-captions"]'); return el && { role: el.getAttribute('role'), live: el.getAttribute('aria-live'), dir: el.getAttribute('dir'), lang: el.getAttribute('lang') }; });
  const panel = await page.evaluate(() => [...document.querySelectorAll('[data-testid="route-steps"] li')].map(li => li.textContent));
  // Scrubbing back: caption must show an earlier step (keyboard Home then a drag to 30%).
  const finalText = await page.locator('[data-testid="caption-current"]').textContent();
  const slider = page.locator('[data-testid="route-scrubber-slider"]'); const box = await page.locator('.scrubber-track').boundingBox();
  await page.mouse.move(box.x + box.width * (lang === 'ar' ? 0.7 : 0.3), box.y + box.height / 2); await page.mouse.down(); await page.mouse.up(); await sleep(500);
  const scrubbedText = await page.locator('[data-testid="caption-current"]').textContent();
  const scrubbedIdx = await page.evaluate(() => window.__playback.caption());
  await page.screenshot({ path: path.join(OUT, `${name}-scrubbed.png`) });
  await slider.focus(); await page.keyboard.press('Home'); await sleep(400);
  const homeText = await page.locator('[data-testid="caption-current"]').textContent();
  const ttsAfterScrub = await page.evaluate(() => window.__ttsLog.filter(e => e.op === 'speak').length);
  await sleep(300);
  // Timing: caption change time vs the arrow's arrival at that step, and voice cues vs the estimates.
  const rows = plan.steps.map((st, i) => { const ev = log.cap.find(c => c.index === i); return { i, kind: st.kind, text: st[lang], arrivalMs: Math.round(st.nodeMs), plannedAnnounceMs: Math.round(plan.announceMs[i]), captionShownAtMs: ev ? Math.round(ev.atMs) : null, leadMs: ev ? Math.round(st.nodeMs - ev.atMs) : null, spoken: plan.spoken[i] }; });
  const speaks = log.tts.filter(e => e.op === 'speak');
  const t0 = log.cap[0]?.wall ?? 0;
  const voice = speaks.map(e => ({ text: e.text, atWallMs: Math.round(e.at - t0), muted: e.muted }));
  const overlaps = []; for (let i = 1; i < speaks.length; i++) { const prevIdx = plan.steps.findIndex(st => st[lang] === speaks[i - 1].text); const est = prevIdx >= 0 ? plan.speechMs[prevIdx] : 0; if (speaks[i].at - speaks[i - 1].at < est) overlaps.push({ a: speaks[i - 1].text, b: speaks[i].text, gapMs: Math.round(speaks[i].at - speaks[i - 1].at), estimatedSpeechMs: est }); }
  results[name] = { steps: plan.steps.length, panelMatchesCaptionSteps: JSON.stringify(panel) === JSON.stringify(plan.steps.map(x => x[lang])), ariaLive, rows, voice, voiceOverlapsVsEstimate: overlaps,
    scrub: { finalCaption: finalText, captionAfterDragTo30pct: scrubbedText, indexAfterDrag: scrubbedIdx, captionAfterHome: homeText, differsFromFinal: scrubbedText !== finalText, speaksDuringScrub: ttsAfterScrub - speaks.length },
    totalMs: log.duration, consoleErrors: s.errors };
  await s.close();
  const vdir = path.join(OUT, 'raw', `${name}-video`); const f = fs.readdirSync(vdir).find(x => x.endsWith('.webm')); fs.renameSync(path.join(vdir, f), path.join(OUT, `${name}.webm`)); fs.rmSync(vdir, { recursive: true });
  console.log(name, JSON.stringify({ steps: plan.steps.length, voice: voice.length, overlaps: overlaps.length, errors: s.errors.length, scrub: results[name].scrub }));
}
fs.writeFileSync(path.join(OUT, 'captions-run.json'), JSON.stringify(results, null, 2));
