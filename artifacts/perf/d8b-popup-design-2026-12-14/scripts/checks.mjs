// Behaviour checks on the production build: console errors with the failing URLs, reduced-motion open (opacity only), focus into the card, Escape, focus back.
import { open, selectRoom, sleep } from './lib.mjs';
const out = {};
{
  const { page, errors, close } = await open({});
  const bad = []; page.on('response', r => { if (r.status() >= 400) bad.push(`${r.status()} ${r.url()}`); });
  await page.reload({ waitUntil: 'load' }); await sleep(1500);
  await selectRoom(page, 'G-36');
  const card = page.locator('[data-testid="room-details"]');
  out.focusInCard = await card.evaluate(el => el === document.activeElement);
  out.cardBox = await card.boundingBox();
  await page.keyboard.press('Escape'); await sleep(300);
  out.closedByEscape = (await card.count()) === 0;
  out.focusBackOnListItem = await page.evaluate(() => document.activeElement?.getAttribute('data-room-id') ?? document.activeElement?.tagName);
  out.badResponses = bad; out.consoleErrors = errors;
  await close();
}
for (const reduced of [false, true]) {
  const { page, close } = await open({ reduced });
  await page.locator('.mode-tabs button').nth(0).click();
  await page.locator('#room-search').fill('G-36');
  await page.evaluate(() => { window.__anim = []; new MutationObserver(() => { const p = document.querySelector('.room-popup-plate'); if (p && !window.__anim.length) { const c = getComputedStyle(p); window.__anim.push([c.animationName, c.animationDuration]); } }).observe(document.body, { subtree: true, childList: true, attributes: true }); });
  await page.locator('[data-room-id]').first().click();
  await page.locator('[data-testid="room-details"]').waitFor({ state: 'visible' });
  await sleep(500);
  const seen = await page.evaluate(() => { const p = document.querySelector('.room-popup[data-pop] .room-popup-plate'); const c = p && getComputedStyle(p); return { pop: !!document.querySelector('.room-popup[data-pop]'), name: c?.animationName, dur: c?.animationDuration, reducedAttr: document.querySelector('.room-popup')?.hasAttribute('data-reduced') }; });
  out[reduced ? 'reducedMotionOpen' : 'normalOpen'] = seen;
  await close();
}
console.log(JSON.stringify(out, null, 1));
