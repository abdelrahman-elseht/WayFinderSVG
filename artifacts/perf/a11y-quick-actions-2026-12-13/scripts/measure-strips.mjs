import { open, startRoute, shot, sleep } from './lib.mjs';
const box = (page, sel) => page.evaluate(s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.x), r: Math.round(r.right), y: Math.round(r.y), b: Math.round(r.bottom) }; }, sel);
const state = async (page, label) => {
  const o = { label }; for (const [k, s] of [['stack', '.map-control-stack'], ['captions', '.route-captions'], ['scrubber', '.route-scrubber'], ['card', '.detail-card'], ['button', '.qa-button'], ['bottom', '.map-bottom']]) o[k] = await box(page, s);
  const overlap = (a, b) => a && b && a.x < b.r && b.x < a.r && a.y < b.b && b.y < a.b;
  o.overlaps = { captionsStack: overlap(o.captions, o.stack), scrubberStack: overlap(o.scrubber, o.stack), captionsCard: overlap(o.captions, o.card), captionsButton: overlap(o.captions, o.button), scrubberButton: overlap(o.scrubber, o.button), bottomButton: overlap(o.bottom, o.button) };
  console.log(JSON.stringify(o)); return o;
};
for (const lang of ['en', 'ar']) {
  const s = await open({ lang });
  await startRoute(s.page); await sleep(800);
  await state(s.page, `${lang}-selected`); await shot(s.page, `strips-${lang}-selected`);
  await s.page.locator('.details-toggle').click(); await sleep(500);
  await state(s.page, `${lang}-collapsed`);
  await s.page.locator('.detail-card .detail-top button, .detail-card [aria-label*=lose]').first().click().catch(() => {}); await sleep(400);
  await state(s.page, `${lang}-noselection`); await shot(s.page, `strips-${lang}-noselection`);
  await s.close();
}
