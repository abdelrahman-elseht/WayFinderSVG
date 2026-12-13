import { chromium } from 'playwright';
const b = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
const out = {};
for (const reduced of ['reduce', 'no-preference']) {
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 }, reducedMotion: reduced })).newPage();
  await p.goto('http://127.0.0.1:3927/', { waitUntil: 'load' });
  await p.getByRole('button', { name: 'Navigate' }).first().click();
  await p.selectOption('#destination-room', await p.$$eval('#destination-room option', os => os.find(o => /Lounge/.test(o.textContent)).value));
  await p.locator('.route-result.ok').waitFor();
  const t = p.locator('[data-testid="follow-view-toggle"]');
  const r = { disabled: await t.isDisabled(), note: await p.locator('#follow-view-note').count(), pressed0: await t.getAttribute('aria-pressed') };
  if (!r.disabled) { await t.focus(); await p.keyboard.press('Enter'); r.pressedAfterEnter = await t.getAttribute('aria-pressed'); }
  out[reduced] = r;
}
console.log(JSON.stringify(out)); await b.close();
