// Evidence: keyboard-only flow. No mouse is used after load: Tab to the button, Enter opens, Tab stays inside, Space toggles, Escape closes and returns focus.
import fs from 'node:fs';
import { open, sleep, OUT, L } from './lib.mjs';
const out = {};
for (const lang of ['en', 'ar']) {
  const s = await open({ lang }); const { page } = s; const r = { lang, steps: [] };
  const active = () => page.evaluate(() => { const e = document.activeElement; return { tag: e?.tagName, testid: e?.getAttribute('data-testid'), role: e?.getAttribute('role'), label: (e?.getAttribute('aria-label') || e?.textContent || '').trim().slice(0, 40), inPanel: !!e?.closest('[data-testid="a11y-panel"]') }; });
  let tabs = 0; for (; tabs < 150; tabs++) { await page.keyboard.press('Tab'); if ((await active()).testid === 'a11y-button') break; }
  r.tabsToReachButton = tabs + 1; r.steps.push({ step: 'focus on button', ...(await active()) });
  await page.keyboard.press('Enter'); await page.locator('[data-testid="a11y-panel"]').waitFor(); await sleep(200);
  r.expandedAfterEnter = await page.locator('[data-testid="a11y-button"]').getAttribute('aria-expanded'); r.focusAfterOpen = await active();
  // Tab through every control: focus must never leave the panel.
  const seen = []; let leaked = 0;
  for (let i = 0; i < 70; i++) { await page.keyboard.press('Tab'); const a = await active(); if (!a.inPanel) leaked++; seen.push(a.label); }
  r.tabbedControls = new Set(seen).size; r.focusLeftPanel = leaked;
  await page.keyboard.press('Shift+Tab'); r.shiftTabStaysInPanel = (await active()).inPanel;
  // Reach the "Larger buttons" switch by Tab and toggle it with Space.
  let found = false; for (let i = 0; i < 80 && !found; i++) { await page.keyboard.press('Tab'); const a = await active(); if (a.role === 'switch' && a.label.includes(L[lang].largeTargets)) found = true; }
  r.reachedSwitchByTab = found;
  await page.keyboard.press('Space'); await sleep(200);
  r.targetsAttrAfterSpace = await page.evaluate(() => document.documentElement.getAttribute('data-a11y-targets'));
  r.badgeAfter = await page.locator('[data-testid="a11y-badge"]').textContent();
  await page.keyboard.press('Escape'); await sleep(300);
  r.panelClosedAfterEscape = (await page.locator('[data-testid="a11y-panel"]').count()) === 0; r.focusReturnedToButton = (await active()).testid === 'a11y-button';
  await page.keyboard.press('Space'); await page.locator('[data-testid="a11y-panel"]').waitFor();
  r.reopenedWithSpace = true;
  // Reset all by keyboard.
  let reset = false; for (let i = 0; i < 90 && !reset; i++) { await page.keyboard.press('Tab'); if ((await active()).testid === 'a11y-reset') reset = true; }
  await page.keyboard.press('Enter'); await sleep(300);
  r.resetByKeyboard = reset && (await page.evaluate(() => document.documentElement.getAttribute('data-a11y-targets'))) === null;
  r.consoleErrors = s.errors; out[lang] = r; console.log(lang, JSON.stringify({ ...r, steps: undefined }));
  await s.close();
}
fs.writeFileSync(`${OUT}keyboard.json`, JSON.stringify(out, null, 2));
