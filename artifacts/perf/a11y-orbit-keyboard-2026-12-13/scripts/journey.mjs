// Evidence only: keyboard-only journey (keyboard.press / keyboard.type, no mouse) for one language. Usage: node journey.mjs en|ar
// The Orbit Reader 20 under NVDA sends exactly these keys: Tab, Shift+Tab, Enter, Space, Escape, arrows, typed text.
import fs from 'node:fs';
import { chromium } from 'playwright';
const lang = process.argv[2] || 'en';
const BASE = 'http://127.0.0.1:3934/';
const OUT = new URL('../', import.meta.url).pathname.replace(/^\/(\w:)/, '$1');
const L = lang === 'ar'
  ? { query: 'قاعة المحاضرات', skipSearch: 'ابحث عن وجهة', skipAccess: 'قائمة سهولة الاستخدام', start: 'ابدأ المسار', next: 'الخطوة التالية', prev: 'الخطوة السابقة', repeat: 'كرر الخطوة', where: 'أين أنا', input: 'ابحث عن غرفة', reset: 'تمت إعادة الضبط' }
  : { query: 'auditorium', skipSearch: 'Search destination', skipAccess: 'Accessibility menu', start: 'Start route', next: 'Next step', prev: 'Previous step', repeat: 'Repeat step', where: 'Where am I', input: 'Find destination', reset: 'Session reset' };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const log = []; const errors = [];
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, reducedMotion: 'no-preference' });
const page = await context.newPage(); page.setDefaultTimeout(60000);
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); page.on('pageerror', e => errors.push(String(e)));
await page.goto(BASE, { waitUntil: 'load' });
await page.waitForFunction(() => document.querySelector('[data-testid="floor-map"][data-drawing-ready="true"] canvas'));
// Language is switched with the language button's own shortcut-free path: focus it with Tab presses is long, so set it with the keyboard on the button.
if (lang === 'ar') { await page.locator('[data-testid="language-toggle"]').focus(); await page.keyboard.press('Enter'); await page.evaluate(() => { document.body.tabIndex = -1; document.body.focus(); document.body.removeAttribute('tabindex'); }); }
const focus = () => page.evaluate(() => {
  const el = document.activeElement; if (!el || el === document.body) return { tag: 'BODY', role: '', name: '' };
  const label = el.id && document.querySelector(`label[for="${el.id}"]`)?.textContent;
  const name = el.getAttribute('aria-label') || label || el.textContent || '';
  const role = el.getAttribute('role') || ({ A: 'link', BUTTON: 'button', INPUT: 'textbox', SELECT: 'combobox', P: 'text', SECTION: 'region' })[el.tagName] || el.tagName.toLowerCase();
  return { tag: el.tagName, id: el.id, role, name: name.trim().replace(/\s+/g, ' '), pressed: el.getAttribute('aria-pressed'), expanded: el.getAttribute('aria-expanded'), checked: el.getAttribute('aria-checked') };
});
const liveText = () => page.evaluate(() => document.querySelector('[data-testid="kb-live"]')?.textContent ?? '');
const shot = name => page.screenshot({ path: `${OUT}shots/${lang}-${name}.png` });
async function step(action, key) { const f = await focus(); const live = await liveText(); log.push({ action, key, focus: f, live }); console.log(JSON.stringify({ action, focus: `${f.role}: ${f.name}`.slice(0, 90), live: live.slice(0, 80) })); }
async function press(key, action) { await page.keyboard.press(key); await sleep(120); await step(action || key, key); }
async function tabTo(name, { back = false, max = 25 } = {}) {
  for (let i = 0; i < max; i++) { await page.keyboard.press(back ? 'Shift+Tab' : 'Tab'); await sleep(60); const f = await focus(); if (f.name === name) { await step(`${back ? 'Shift+Tab' : 'Tab'} x${i + 1} to ${name}`, back ? 'Shift+Tab' : 'Tab'); return f; } }
  throw new Error(`could not reach "${name}"`);
}
// Accessible names from the browser's own accessibility tree.
async function axReport(label) {
  const cdp = await context.newCDPSession(page); const { nodes } = await cdp.send('Accessibility.getFullAXTree');
  const roles = new Set(['button', 'link', 'textbox', 'searchbox', 'combobox', 'checkbox', 'switch', 'radio', 'slider', 'tab', 'menuitem', 'spinbutton']);
  const items = nodes.filter(n => !n.ignored && roles.has(n.role?.value)).map(n => ({ role: n.role.value, name: n.name?.value ?? '', length: [...(n.name?.value ?? '')].length }));
  const unnamed = items.filter(i => !i.name.trim());
  const longest = [...items].sort((a, b) => b.length - a.length).slice(0, 8);
  const snap = await page.locator('body').ariaSnapshot();
  fs.writeFileSync(`${OUT}ax/${lang}-${label}.yml`, snap);
  const r = { label, interactive: items.length, unnamed: unnamed.length, over20: items.filter(i => i.length > 20).length, longest }; await cdp.detach(); return r;
}
const ax = [];

await sleep(500); await step('page loaded', '');
await press('Tab', 'Tab: first skip link'); await shot('01-skip-link');
ax.push(await axReport('initial'));
await press('Enter', 'Enter on "Search destination"');
await shot('02-search-focused');
await page.keyboard.type(L.query, { delay: 30 }); await sleep(250); await step('typed ' + L.query, 'type'); await shot('03-matches');
const count = await page.evaluate(() => document.getElementById('kb-count').textContent); log.push({ matchCountMessage: count }); console.log('count:', count);
await page.keyboard.press('ArrowDown'); await sleep(80); await step('ArrowDown into matches', 'ArrowDown');
await page.keyboard.press('ArrowUp'); await sleep(80); await step('ArrowUp back to input', 'ArrowUp');
await page.keyboard.press('Escape'); await sleep(80); const cleared = await page.evaluate(() => document.getElementById('kb-search-input').value); log.push({ escapeClearedTo: cleared }); await step('Escape clears', 'Escape');
await page.keyboard.type(L.query, { delay: 30 }); await sleep(250);
await page.keyboard.press('Enter'); await sleep(250); await step('Enter selects a match (one match: select; several: focus first)', 'Enter');
if ((await focus()).id !== 'kb-summary') { await page.keyboard.press('Enter'); await sleep(300); await step('Enter on first match', 'Enter'); }
await page.waitForFunction(() => document.querySelector('#kb-summary')?.textContent.match(/G-05/) && document.querySelectorAll('#kb-directions ol li').length > 0);
await sleep(300); await step('summary after route ready', ''); await shot('04-summary');
await tabTo(L.start); await press('Enter', 'Enter: Start route'); await shot('05-start-route');
ax.push(await axReport('route-ready'));
const total = await page.evaluate(() => document.querySelectorAll('#kb-directions ol li').length); log.push({ steps: total });
await tabTo(L.next); await shot('06-directions-controls');
for (let i = 0; i < 3; i++) await press('Enter', `Enter: Next step #${i + 1}`);
await shot('07-after-next');
await tabTo(L.prev); await press('Enter', 'Enter: Previous step');
await tabTo(L.repeat); await press('Enter', 'Enter: Repeat step');
await tabTo(L.where); await press('Enter', 'Enter: Where am I');
const sync = await page.evaluate(() => ({ phase: window.__playback.phase(), caption: window.__playback.caption(), current: document.querySelector('#kb-directions [aria-current="step"]')?.textContent, progress: Math.round(window.__playback.progress() * 1000) / 1000, scrubber: document.querySelector('[data-testid="route-scrubber-slider"]')?.getAttribute('aria-valuenow') }));
log.push({ playbackSync: sync }); console.log('sync', JSON.stringify(sync));
await shot('08-where-am-i');
// A11y menu: Shift+Tab back to the skip link, Enter, then Enter on the menu button.
await tabTo(L.skipAccess, { back: true }); await press('Enter', 'Enter on "Accessibility menu" skip link');
await press('Enter', 'Enter: open the accessibility panel'); await sleep(500); await shot('09-a11y-panel');
ax.push(await axReport('a11y-panel-open'));
let toggled = null;
for (let i = 0; i < 60 && !toggled; i++) { await page.keyboard.press('Tab'); await sleep(60); const f = await focus(); if (f.pressed !== null || (f.checked !== null && f.role !== 'radio')) { log.push({ beforeToggle: f }); await page.keyboard.press('Space'); await sleep(150); toggled = { before: f, after: await focus() }; await step('Space toggles ' + f.name, 'Space'); } }
log.push({ toggled }); console.log('toggled', JSON.stringify(toggled)); await shot('10-option-toggled');
await press('Escape', 'Escape closes panel'); const back = await focus(); log.push({ afterEscapePanelClosed: !(await page.locator('[data-testid="a11y-panel"]').count()), focusBack: back }); await shot('11-panel-closed');
// Idle: no keys. The dialog opens at 90 s; Escape keeps the session; then idle again until the reset.
const t0 = Date.now();
await page.waitForSelector('[data-testid="idle-dialog"]', { timeout: 130000 }); await step('idle warning shown', ''); await shot('12-idle-dialog');
const dlg = await focus(); log.push({ idleDialogFocus: dlg });
for (let i = 0; i < 4; i++) await page.keyboard.press('Tab'); await sleep(100); log.push({ idleTrapFocusAfter4Tabs: await focus() });
await page.keyboard.press('Escape'); await sleep(300); log.push({ idleEscape: { dialogGone: !(await page.locator('[data-testid="idle-dialog"]').count()), focus: await focus() } }); console.log('idle escape', JSON.stringify(log.at(-1)));
await page.waitForSelector('[data-testid="idle-dialog"]', { timeout: 130000 });
await page.waitForFunction(() => !document.querySelector('[data-testid="idle-dialog"]'), null, { timeout: 60000 }); await sleep(500);
await step('after idle reset', ''); await shot('13-after-idle-reset');
const after = await focus(); const liveAfter = await liveText();
ax.push(await axReport('after-reset'));
const result = { lang, idleSeconds: Math.round((Date.now() - t0) / 1000), focusAfterReset: after, liveAfterReset: liveAfter, expectedLive: L.reset, ok: after.id === 'kb-search-input' && liveAfter === L.reset, consoleErrors: errors.length, errors };
fs.writeFileSync(`${OUT}journey-${lang}.json`, JSON.stringify({ result, ax, log }, null, 1));
console.log('RESULT', JSON.stringify(result)); await context.close(); await browser.close();
