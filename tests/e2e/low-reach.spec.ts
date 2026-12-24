// Ownership: browser evidence for Low reach mode (D036): reach check (every focusable visible element inside the strip), room stepping
// coverage on GF, 01 and 02, a pointer-only and a keyboard-only journey, the CMS strip height, the screenshot set and the pad/stepping video.
// Run with tests/e2e/low-reach.playwright.config.ts against a kiosk started with THROWAWAY stores (WAYFINDING_NAVIGATION_STORE, _CONTENT_STORE,
// _MEDIA_STORE, _SETTINGS_STORE under E:\tmp\waysvg) and WAYFINDING_ADMIN_USER=test-admin / WAYFINDING_ADMIN_PASSWORD=test-password.
// Env: QA_BASE_URL, D9_OUT (evidence folder), D9_SETTINGS_STORE (the kiosk's settings store file, for the CMS test).
import fs from 'node:fs';
import { isListedDestination } from '../../apps/web/lib/listing-visibility';
import path from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { switchLanguage } from './main-screen';

const OUT = path.resolve(process.env.D9_OUT || 'artifacts/perf/d9-low-reach-2026-12-14');
const SETTINGS_STORE = process.env.D9_SETTINGS_STORE || 'E:\\tmp\\waysvg\\stores\\kiosk-settings.json';
fs.mkdirSync(OUT, { recursive: true });
const shot = async (page: Page, name: string) => { const file = path.join(OUT, name); fs.mkdirSync(path.dirname(file), { recursive: true }); await page.screenshot({ path: file }); };
const writeJson = (name: string, value: unknown) => fs.writeFileSync(path.join(OUT, name), `${JSON.stringify(value, null, 2)}\n`);
const floorRooms = (floor: string) => (JSON.parse(fs.readFileSync(path.resolve(`data/buildings/B03/${floor}.json`), 'utf8')).rooms as { id: string; code: string; category: string; public: boolean; buildingId: string; name: { en: string } }[]).filter(room => room.public && room.buildingId === 'B03');
// Changing rooms follow the restroom switch (D057).
const DEFAULT_STEPPED = ['laboratory', 'restroom', 'office', 'changing'];
const steppedByDefault = (floor: string) => floorRooms(floor).filter(room => isListedDestination(room) && DEFAULT_STEPPED.includes(room.category));
/** The rooms the Rooms list offers: public rooms minus the corridors, stairs, lobbies, storage, IT and service rooms of D061. */
const publicRooms = (floor: string) => floorRooms(floor).filter(isListedDestination).length;

type Taps = { name: string; ok: boolean }[];
type PlaybackHook = { phase: () => string; progress: () => number };
const phase = (page: Page) => page.evaluate(() => (window as unknown as { __playback: PlaybackHook }).__playback.phase());
const progress = (page: Page) => page.evaluate(() => (window as unknown as { __playback: PlaybackHook }).__playback.progress());
const live = (page: Page) => page.getByTestId('live-status').innerText();
/** Floor buttons in the strip's bottom row (find and Move the map), by position (GF, 01, 02), so the spec does not depend on the floor id strings. */
const floorButton = (page: Page, index: number) => page.getByTestId('low-reach-strip').locator('[data-testid="floor-switch"] button').nth(index);
/** The strip shows one view at a time (D167): these go to "find a place" and to "Move the map" from wherever the strip is. */
const view = (page: Page) => page.getByTestId('low-reach-strip').getAttribute('data-view');
async function toFind(page: Page) {
  if (await view(page) === 'place') await page.getByTestId('lr-room-card').locator('.rp-close').click();
  if (await view(page) === 'move' || await view(page) === 'offers') await page.getByTestId('lr-back').click();
  if (await view(page) === 'way') await page.getByTestId('route-end').or(page.getByTestId('route-toggle').and(page.getByRole('button', { name: /Done|تم/ }))).first().click();
}
async function toMove(page: Page) {
  if (await view(page) === 'place') await page.getByTestId('lr-room-card').locator('.rp-close').click();
  if (await view(page) !== 'move') await page.getByTestId('lr-move').click();
}

async function open(page: Page, stored: Record<string, unknown> = {}, language: 'en' | 'ar' = 'en') {
  await page.addInitScript(value => { if (value) sessionStorage.setItem('wayfinding.a11y.v1', JSON.stringify(value)); }, Object.keys(stored).length ? stored : null);
  const errors: string[] = [];
  page.on('console', message => { if (message.type() === 'error' && !message.location().url.endsWith('/favicon.ico')) errors.push(message.text()); });
  page.on('response', response => { if (response.status() >= 400 && !response.url().endsWith('/favicon.ico')) errors.push(`HTTP ${response.status()} ${response.url()}`); });
  page.on('pageerror', error => errors.push(String(error)));
  await page.goto('/', { waitUntil: 'networkidle' });
  await expect(page.getByTestId('floor-map')).toHaveAttribute('data-drawing-ready', 'true', { timeout: 30000 });
  if (language === 'ar') { await switchLanguage(page); await expect(page.locator('html')).toHaveAttribute('dir', 'rtl'); }
  return errors;
}

/** Every focusable, enabled, visible element and whether the part of it that is visible and hit-testable lies inside the strip. */
async function reach(page: Page, label: string) {
  return page.evaluate(name => {
    const strip = document.querySelector('[data-testid="low-reach-strip"]') as HTMLElement | null;
    const box = strip?.getBoundingClientRect();
    const selector = 'a[href],button,input,select,textarea,summary,[tabindex],[role="slider"],[role="switch"]';
    const exceptions: Record<string, unknown>[] = []; const inside: string[] = []; const N = 9;
    for (const el of Array.from(document.querySelectorAll<HTMLElement>(selector))) {
      if ((el as HTMLButtonElement).disabled) continue;
      if (el.getAttribute('tabindex') !== null && Number(el.getAttribute('tabindex')) < 0 && !/^(A|BUTTON|INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 3 || r.height < 3 || !el.checkVisibility()) continue;
      const x0 = Math.max(r.left, 0), x1 = Math.min(r.right, innerWidth), y0 = Math.max(r.top, 0), y1 = Math.min(r.bottom, innerHeight);
      if (x1 <= x0 || y1 <= y0) continue;
      let minI = N, maxI = -1, minJ = N, maxJ = -1;
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
        const hit = document.elementFromPoint(x0 + (x1 - x0) * (i + .5) / N, y0 + (y1 - y0) * (j + .5) / N);
        if (hit && (hit === el || el.contains(hit))) { minI = Math.min(minI, i); maxI = Math.max(maxI, i); minJ = Math.min(minJ, j); maxJ = Math.max(maxJ, j); }
      }
      if (maxI < 0) continue;
      const visible = { left: x0 + (x1 - x0) * minI / N, right: x0 + (x1 - x0) * (maxI + 1) / N, top: y0 + (y1 - y0) * minJ / N, bottom: y0 + (y1 - y0) * (maxJ + 1) / N };
      const label2 = (el.getAttribute('aria-label') || el.textContent || el.getAttribute('data-testid') || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 48);
      const ok = !!box && visible.left >= box.left - 1 && visible.right <= box.right + 1 && visible.top >= box.top - 1 && visible.bottom <= box.bottom + 1;
      if (ok) inside.push(label2); else exceptions.push({ element: `${el.tagName.toLowerCase()}${el.className ? `.${String(el.className).split(' ')[0]}` : ''}`, name: label2, visible });
    }
    return { state: name, viewport: { width: innerWidth, height: innerHeight }, strip: box ? { top: box.top, bottom: box.bottom, left: box.left, right: box.right, heightPercent: Math.round(box.height / innerHeight * 1000) / 10 } : null, visibleEnabledInteractive: inside.length + exceptions.length, insideStrip: inside.length, exceptions };
  }, label);
}
const reachLog: Awaited<ReturnType<typeof reach>>[] = [];
async function checkReach(page: Page, label: string) {
  const result = await reach(page, label); reachLog.push(result);
  expect(result.strip, `${label}: strip exists`).not.toBeNull();
  expect(result.exceptions, `${label}: elements outside the strip`).toEqual([]);
  expect(result.visibleEnabledInteractive).toBeGreaterThan(5);
}

async function tap(page: Page, locator: Locator, taps?: Taps) {
  await locator.scrollIntoViewIfNeeded();
  const box = (await locator.boundingBox())!; const strip = (await page.getByTestId('low-reach-strip').boundingBox())!;
  const ok = box.x >= strip.x - 1 && box.y >= strip.y - 1 && box.x + box.width <= strip.x + strip.width + 1 && box.y + box.height <= strip.y + strip.height + 1;
  taps?.push({ name: (await locator.getAttribute('data-testid')) ?? (await locator.innerText()).slice(0, 30), ok });
  expect(ok, 'tap target inside the strip').toBe(true);
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}
const goHere = (page: Page) => page.getByTestId('lr-room-card').getByRole('button', { name: 'Go there', exact: true });
async function selectRoomByStepping(page: Page, query: string, taps?: Taps) {
  await toFind(page);
  const search = page.getByTestId('lr-search'); await tap(page, search, taps); await search.fill(query);
  await tap(page, page.getByTestId('lr-move'), taps);
  await tap(page, page.getByTestId('step-next'), taps);
  await expect.poll(() => live(page)).toContain('Highlighted');
  await tap(page, page.getByTestId('step-select'), taps);
  await expect(page.getByTestId('lr-room-card')).toBeVisible();
}

test.describe.configure({ mode: 'default' });

test('reach check: every visible focusable element is inside the strip (1920x1080 en and ar, 1080x1920 en)', async ({ browser }) => {
  for (const config of [{ width: 1920, height: 1080, language: 'en' as const }, { width: 1920, height: 1080, language: 'ar' as const }, { width: 1080, height: 1920, language: 'en' as const }]) {
    const context = await browser.newContext({ viewport: { width: config.width, height: config.height } });
    const page = await context.newPage(); const tag = `${config.width}x${config.height}-${config.language}`;
    const errors = await open(page, { lowReach: true }, config.language);
    await checkReach(page, `${tag} idle`);
    await page.getByTestId('lr-search').fill(config.language === 'ar' ? 'الاستراحة' : 'Lounge');
    await page.locator('[data-testid="lr-room-list"] [data-room-id]').first().click();
    await expect(page.getByTestId('lr-room-card')).toBeVisible();
    await checkReach(page, `${tag} room selected`);
    await page.getByTestId('lr-room-card').getByRole('button').filter({ hasText: /Go there|اذهب/ }).first().click();
    await expect.poll(() => phase(page)).toMatch(/playing|complete/);
    await checkReach(page, `${tag} route playing`);
    await page.getByTestId('lr-move').click();
    await checkReach(page, `${tag} move the map`);
    await page.getByTestId('lr-back').click();
    await page.getByTestId('a11y-button').click();
    await expect(page.getByTestId('a11y-panel')).toBeVisible();
    await checkReach(page, `${tag} a11y panel open`);
    await page.keyboard.press('Escape');
    expect(errors, 'console errors').toEqual([]);
    await context.close();
  }
  // Cross-floor: the lift or escalator question stands in the card, in the strip.
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await context.newPage(); await open(page, { lowReach: true });
  await floorButton(page, 1).click();
  await expect(floorButton(page, 1)).toHaveAttribute('aria-pressed', 'true');
  await page.locator('[data-testid="lr-room-list"] [data-room-id]').first().click();
  await goHere(page).click();
  await expect(page.getByTestId('way-choice')).toBeVisible();
  await page.waitForTimeout(500);
  await checkReach(page, '1920x1080-en lift or escalator asked');
  await context.close();
  const total = reachLog.reduce((sum, item) => sum + item.visibleEnabledInteractive, 0); const inside = reachLog.reduce((sum, item) => sum + item.insideStrip, 0);
  writeJson('reach-check.json', { total, insideStrip: inside, percent: Math.round(inside / total * 10000) / 100, exceptionsCount: reachLog.reduce((sum, item) => sum + item.exceptions.length, 0), states: reachLog });
  fs.writeFileSync(path.join(OUT, 'reach-check-summary.txt'), `${reachLog.map(item => `${item.state}: ${item.insideStrip}/${item.visibleEnabledInteractive} inside the strip (${item.strip?.heightPercent}% of height), exceptions ${item.exceptions.length}`).join('\n')}\nTOTAL ${inside}/${total} (${Math.round(inside / total * 10000) / 100}%)\n`);
  expect(inside).toBe(total);
});

test('room stepping reaches every room on GF, 01 and 02', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await context.newPage(); await open(page, { lowReach: true });
  const report: Record<string, unknown> = {};
  for (const [index, floor] of ['GF', '01', '02'].entries()) {
    const listed = publicRooms(floor); const expected = steppedByDefault(floor).length;
    await toFind(page);
    if (index > 0) { await tap(page, floorButton(page, index)); }
    await expect(floorButton(page, index)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('lr-count')).toHaveText(`${listed} rooms`);
    await tap(page, page.getByTestId('lr-move'));
    const positions = new Set<number>(); const names = new Set<string>(); let total = 0;
    for (let i = 0; i < expected; i++) {
      await page.getByTestId('step-next').click();
      await expect.poll(async () => /(\d+) of (\d+)\./.exec(await live(page))?.[1]).toBe(String(i + 1));
      const match = /(\d+) of (\d+)\./.exec(await live(page))!; positions.add(Number(match[1])); total = Number(match[2]);
      names.add((await page.getByTestId('step-readout').innerText()).trim());
    }
    await page.getByTestId('step-next').click();
    await expect.poll(async () => /(\d+) of/.exec(await live(page))?.[1]).toBe('1');
    report[floor] = { roomsInDirectory: listed, expectedSteppedByDefaults: expected, directoryTotal: total, reachedBySteps: positions.size, distinctReadouts: names.size, wrapsToFirst: true };
    expect(positions.size).toBe(expected); expect(total).toBe(expected);
    await shot(page, `stepping/${floor}-after-full-lap.png`);
  }
  writeJson('stepping-report.json', report);
  await context.close();
});

test('pointer-only journey inside the strip: toggle, step, select, Go there, cross-floor stairs/lift, scrub, toggle off', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await context.newPage(); const errors = await open(page); const taps: Taps = [];
  const dir = 'flow-pointer'; let n = 0; const step = async (name: string) => shot(page, `${dir}/${String(++n).padStart(2, '0')}-${name}.png`);
  await step('mode-off');
  const toggle = page.getByTestId('low-reach-toggle'); const toggleBox = (await toggle.boundingBox())!;
  expect(toggleBox.y + toggleBox.height / 2).toBeGreaterThan(1080 * 0.55); expect(toggleBox.x).toBeLessThan(1920 / 2);
  await page.mouse.click(toggleBox.x + toggleBox.width / 2, toggleBox.y + toggleBox.height / 2);
  await expect(page.getByTestId('low-reach-strip')).toBeVisible(); await step('toggle-on');
  await selectRoomByStepping(page, 'Extended Reality Studio', taps); await step('stepped-and-selected-card-docked');
  await tap(page, goHere(page), taps);
  await expect.poll(() => phase(page)).toMatch(/playing|complete/);
  await step('route-playing-same-floor');
  await tap(page, page.getByTestId('route-end').or(page.getByTestId('route-toggle')).first(), taps);
  // Cross floor: first floor, a room, Go there, choose how to cross.
  await toFind(page);
  await page.getByTestId('lr-search').fill('');
  await tap(page, floorButton(page, 1), taps);
  await expect(floorButton(page, 1)).toHaveAttribute('aria-pressed', 'true');
  await tap(page, page.getByTestId('lr-move'), taps); await tap(page, page.getByTestId('step-next'), taps); await tap(page, page.getByTestId('step-select'), taps);
  await tap(page, goHere(page), taps);
  const dialog = page.getByTestId('way-choice'); await expect(dialog).toBeVisible(); await page.waitForTimeout(500); await step('lift-or-escalator-in-the-card');
  const options = dialog.locator('.rp-way:not([disabled])');
  const optionCount = await options.count(); expect(optionCount).toBeGreaterThan(0);
  const strip = (await page.getByTestId('low-reach-strip').boundingBox())!;
  for (let i = 0; i < optionCount; i++) { const box = (await options.nth(i).boundingBox())!; expect(box.y).toBeGreaterThanOrEqual(strip.y - 1); expect(box.y + box.height).toBeLessThanOrEqual(strip.y + strip.height + 1); }
  await tap(page, options.last(), taps);
  await expect.poll(() => phase(page)).toMatch(/playing|paused|complete/);
  await expect(page.getByTestId('route-scrubber-slider')).toBeVisible(); await step('cross-floor-route');
  const slider = page.getByTestId('route-scrubber-slider'); const sliderBox = (await slider.boundingBox())!;
  expect(sliderBox.y).toBeGreaterThanOrEqual(strip.y);
  await page.mouse.move(sliderBox.x + sliderBox.width * .1, sliderBox.y + sliderBox.height / 2); await page.mouse.down();
  await page.mouse.move(sliderBox.x + sliderBox.width * .6, sliderBox.y + sliderBox.height / 2, { steps: 12 }); await page.mouse.up();
  taps.push({ name: 'scrub drag', ok: true });
  await page.waitForTimeout(600);
  expect(Math.abs((await progress(page)) - .6)).toBeLessThan(.15); await step('scrubbed-to-60-percent');
  await tap(page, page.getByTestId('low-reach-toggle'), taps);
  await expect(page.getByTestId('low-reach-strip')).toHaveCount(0); await step('toggle-off');
  writeJson('flow-pointer-taps.json', { tapsAllInsideStrip: taps.every(item => item.ok), count: taps.length, taps });
  expect(taps.every(item => item.ok)).toBe(true);
  expect(errors).toEqual([]);
  await context.close();
});

test('keyboard-only journey: same flow with Tab, Enter, Space and arrow keys', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await context.newPage(); const errors = await open(page); const log: { target: string; tabs: number; focusRing: boolean }[] = [];
  const dir = 'flow-keyboard'; let n = 0; const step = async (name: string) => shot(page, `${dir}/${String(++n).padStart(2, '0')}-${name}.png`);
  const focused = (handle: Awaited<ReturnType<Locator['elementHandle']>>) => handle!.evaluate(element => element === document.activeElement);
  const tabTo = async (target: Locator, name: string, max = 120) => {
    const handle = await target.elementHandle(); expect(handle, `${name} exists`).not.toBeNull();
    for (let tabs = 1; tabs <= max; tabs++) {
      await page.keyboard.press('Tab');
      if (await focused(handle)) {
        const ring = await handle!.evaluate(element => { // The route's progress line rings its thumb, not its 56 px touch area (D164).
        const style = getComputedStyle(element.closest('.lr-search') ?? element.querySelector('.scrubber-thumb') ?? element); return (style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2) || style.boxShadow !== 'none'; });
        log.push({ target: name, tabs, focusRing: ring }); expect(ring, `${name} shows a focus ring`).toBe(true); return;
      }
    }
    throw new Error(`${name} not reachable with Tab within ${max} presses`);
  };
  await step('mode-off');
  await tabTo(page.getByTestId('low-reach-toggle'), 'toggle'); await page.keyboard.press('Enter');
  await expect(page.getByTestId('low-reach-strip')).toBeVisible(); await step('toggle-on');
  await tabTo(page.getByTestId('lr-search'), 'search'); await page.keyboard.type('Extended Reality Studio');
  await tabTo(page.getByTestId('lr-move'), 'move the map'); await page.keyboard.press('Enter');
  await tabTo(page.getByTestId('step-next'), 'next room'); await page.keyboard.press('Space');
  await expect.poll(() => live(page)).toContain('Highlighted');
  await tabTo(page.getByTestId('step-select'), 'select room'); await page.keyboard.press('Enter');
  await expect(page.getByTestId('lr-room-card')).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.activeElement?.id)).toBe('room-details'); await step('card-focused');
  await tabTo(goHere(page), 'go here'); await page.keyboard.press('Enter');
  await expect.poll(() => phase(page)).toMatch(/playing|complete/); await step('route-playing');
  // The pad by keyboard: Enter on a pad button moves the camera one step.
  await tabTo(page.getByTestId('lr-move'), 'move the map again'); await page.keyboard.press('Enter');
  const pose = () => page.evaluate(() => (window as unknown as { __pad: { pose: () => { zoom: number } } }).__pad.pose());
  const before = await pose();
  await tabTo(page.getByTestId('pad-zoom-in'), 'zoom in'); await page.keyboard.press('Enter');
  await expect.poll(async () => (await pose()).zoom).toBeGreaterThan(before.zoom * 1.1);
  // Cross floor by keyboard.
  await tabTo(page.getByTestId('lr-back'), 'back from the pad'); await page.keyboard.press('Enter');
  await expect(page.getByTestId('low-reach-strip')).toHaveAttribute('data-view', 'way');
  await tabTo(page.getByTestId('route-end'), 'end'); await page.keyboard.press('Enter');
  await page.getByTestId('lr-search').fill('');
  await tabTo(floorButton(page, 1), 'floor 01'); await page.keyboard.press('Enter');
  await expect(floorButton(page, 1)).toHaveAttribute('aria-pressed', 'true');
  await tabTo(page.getByTestId('lr-move'), 'move the map 3'); await page.keyboard.press('Enter');
  await tabTo(page.getByTestId('step-next'), 'next room 01'); await page.keyboard.press('Enter');
  await tabTo(page.getByTestId('step-select'), 'select 01'); await page.keyboard.press('Enter');
  await tabTo(goHere(page), 'go here 01'); await page.keyboard.press('Enter');
  const dialog = page.getByTestId('way-choice'); await expect(dialog).toBeVisible(); await step('lift-or-escalator');
  const option = dialog.locator('.rp-way:not([disabled])').first(); await tabTo(option, 'first way');
  await page.keyboard.press('Enter');
  await expect(dialog).toHaveCount(0);
  await tabTo(page.getByTestId('route-scrubber-slider'), 'scrubber');
  await page.keyboard.press('Home'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('PageUp');
  await page.waitForTimeout(500); expect(await progress(page)).toBeGreaterThan(.05); await step('scrubbed-by-keyboard');
  const toggleHandle = await page.getByTestId('low-reach-toggle').elementHandle();
  for (let i = 0; i < 150 && !(await focused(toggleHandle)); i++) await page.keyboard.press('Shift+Tab');
  expect(await focused(toggleHandle)).toBe(true);
  await page.keyboard.press('Space');
  await expect(page.getByTestId('low-reach-strip')).toHaveCount(0); await step('toggle-off');
  writeJson('flow-keyboard-focus.json', { allFocusRings: log.every(item => item.focusRing), steps: log });
  expect(errors).toEqual([]);
  await context.close();
});

test('CMS: strip height saved as draft, then published, and the kiosk uses it', async ({ browser }) => {
  fs.rmSync(SETTINGS_STORE, { force: true });
  const kiosk = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const kioskPage = await kiosk.newPage(); await open(kioskPage, { lowReach: true });
  const heightPct = async (page: Page) => Math.round(((await page.getByTestId('low-reach-strip').boundingBox())!.height) / 1080 * 1000) / 10;
  expect(await heightPct(kioskPage)).toBeCloseTo(45, 0);
  const admin = await browser.newContext({ viewport: { width: 1440, height: 1000 }, extraHTTPHeaders: { Authorization: `Basic ${Buffer.from('test-admin:test-password').toString('base64')}` } });
  const cms = await admin.newPage(); await cms.goto('/cms?tab=kiosk', { waitUntil: 'domcontentloaded' });
  await cms.getByTestId('kiosk-row-height').click(); const field = cms.getByTestId('setting-low-reach-height'); await expect(field).toHaveValue('45');
  await field.fill('72'); await expect(cms.getByTestId('settings-save')).toBeDisabled(); await expect(cms.getByTestId('settings-publish')).toBeDisabled();
  await field.fill('36'); await cms.getByTestId('settings-save').click(); await expect(cms.getByTestId('settings-status')).toContainText('Draft saved');
  await shot(cms, 'cms/01-draft-saved.png');
  await kioskPage.reload({ waitUntil: 'networkidle' }); await expect(kioskPage.getByTestId('low-reach-strip')).toBeVisible();
  expect(await heightPct(kioskPage), 'the draft does not change the kiosk').toBeCloseTo(45, 0);
  await cms.getByTestId('settings-publish').click(); await expect(cms.getByTestId('settings-status')).toContainText('Published');
  await shot(cms, 'cms/02-published.png');
  await kioskPage.reload({ waitUntil: 'networkidle' }); await expect(kioskPage.getByTestId('low-reach-strip')).toBeVisible();
  const published = await heightPct(kioskPage); expect(published).toBeCloseTo(36, 0);
  await shot(kioskPage, 'cms/03-kiosk-at-36-percent.png');
  const stored = JSON.parse(fs.readFileSync(SETTINGS_STORE, 'utf8'));
  writeJson('cms-strip-height.json', { store: 'throwaway settings store', before: 45, draftEntered: 36, kioskPercentAfterDraft: 45, kioskPercentAfterPublish: published, stored });
  expect(stored.published.lowReachStripHeight).toBe(36); expect(stored.draft.lowReachStripHeight).toBe(36);
  await admin.close(); await kiosk.close();
  fs.rmSync(SETTINGS_STORE, { force: true });
});

test('screenshot set: 1920x1080 en and ar, plus 1080x1920 portrait', async ({ browser }) => {
  for (const language of ['en', 'ar'] as const) {
    const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
    const page = await context.newPage(); await open(page, {}, language);
    const dir = `screenshots/${language}`; const query = language === 'ar' ? 'ستوديو الواقع الممتد' : 'Extended Reality Studio';
    await shot(page, `${dir}/01-mode-off.png`);
    await page.getByTestId('low-reach-toggle').click(); await expect(page.getByTestId('low-reach-strip')).toBeVisible(); await page.waitForTimeout(800);
    await shot(page, `${dir}/02-mode-on-idle.png`);
    await page.getByTestId('lr-search').fill(query);
    await page.getByTestId('lr-move').click(); await page.getByTestId('step-next').click(); await page.waitForTimeout(700);
    await shot(page, `${dir}/03-room-stepped.png`);
    await page.getByTestId('step-select').click(); await page.waitForTimeout(900);
    await shot(page, `${dir}/04-card-docked.png`);
    await page.getByTestId('lr-room-card').getByRole('button').filter({ hasText: /Go there|اذهب/ }).first().click();
    await expect.poll(() => phase(page)).toMatch(/playing|complete/);
    await page.waitForTimeout(700); await shot(page, `${dir}/05-route-playing.png`);
    await page.getByTestId('a11y-button').click(); await expect(page.getByTestId('a11y-panel')).toBeVisible(); await page.waitForTimeout(500);
    await shot(page, `${dir}/06-a11y-panel-open.png`);
    await context.close();
    for (const [name, stored] of [['07-high-contrast', { lowReach: true, contrast: 'high' }], ['08-text-size-up', { lowReach: true, textSize: 3 }]] as const) {
      const variant = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
      const variantPage = await variant.newPage(); await open(variantPage, stored as unknown as Record<string, unknown>, language);
      await variantPage.getByTestId('lr-search').fill(query); await variantPage.locator('[data-testid="lr-room-list"] [data-room-id]').first().click(); await variantPage.waitForTimeout(900);
      await shot(variantPage, `${dir}/${name}.png`); await variant.close();
    }
  }
  const portrait = await browser.newContext({ viewport: { width: 1080, height: 1920 } });
  const page = await portrait.newPage(); await open(page, { lowReach: true });
  await page.getByTestId('lr-search').fill('Lounge'); await page.locator('[data-testid="lr-room-list"] [data-room-id]').first().click(); await page.waitForTimeout(900);
  await shot(page, 'screenshots/portrait-1080x1920-card-docked.png');
  await portrait.close();
});

test('video: the pad moves the map and room stepping, recorded in headed Chrome on the GPU', async ({ browser }) => {
  const videoDir = path.join(OUT, 'video-raw'); fs.rmSync(videoDir, { recursive: true, force: true });
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, recordVideo: { dir: videoDir, size: { width: 1920, height: 1080 } } });
  const page = await context.newPage(); await open(page, { lowReach: true });
  await page.getByTestId('lr-move').click(); await page.waitForTimeout(600);
  const hold = async (id: string, ms: number) => { const box = (await page.getByTestId(id).boundingBox())!; await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down(); await page.waitForTimeout(ms); await page.mouse.up(); await page.waitForTimeout(500); };
  await page.getByTestId('pad-zoom-in').click(); await page.waitForTimeout(500); await page.getByTestId('pad-zoom-in').click(); await page.waitForTimeout(600);
  await page.getByTestId('pad-right').click(); await page.waitForTimeout(500); await hold('pad-left', 1600); await hold('pad-up', 1000);
  await page.getByTestId('pad-rotate-left').click(); await page.waitForTimeout(500); await page.getByTestId('pad-rotate-left').click(); await page.waitForTimeout(600);
  await hold('pad-rotate-right', 1400); await hold('pad-zoom-out', 1200); await page.getByTestId('pad-home').click(); await page.waitForTimeout(900);
  for (let i = 0; i < 7; i++) { await page.getByTestId('step-next').click(); await page.waitForTimeout(650); }
  await page.getByTestId('step-previous').click(); await page.waitForTimeout(650);
  await page.getByTestId('step-select').click(); await page.waitForTimeout(1200);
  await context.close();
  const files = fs.readdirSync(videoDir).filter(name => name.endsWith('.webm'));
  expect(files.length).toBe(1);
  fs.renameSync(path.join(videoDir, files[0]), path.join(OUT, 'pad-and-stepping.webm'));
  fs.rmSync(videoDir, { recursive: true, force: true });
});

const DIR = 'curation';
async function walk(page: Page, count: number) {
  const seen: { code: string; name: string }[] = [];
  for (let i = 0; i < count; i++) {
    await page.getByTestId('step-next').click();
    await expect.poll(async () => /(\d+) of (\d+)\./.exec(await live(page))?.[1]).toBe(String(i + 1));
    const text = (await page.getByTestId('step-readout').innerText()).trim(); const [name, code] = text.split(' · '); seen.push({ name, code });
  }
  return seen;
}

test('curation defaults: stepped counts per floor and no circulation room', async ({ browser }) => {
  fs.rmSync(SETTINGS_STORE, { force: true });
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await context.newPage(); const errors = await open(page, { lowReach: true });
  const report: Record<string, unknown> = {};
  for (const [index, floor] of ['GF', '01', '02'].entries()) {
    const rooms = floorRooms(floor); const byCode = new Map(rooms.map(room => [room.code, room]));
    const expected = steppedByDefault(floor).length;
    await toMove(page);
    if (index > 0) await floorButton(page, index).click();
    await expect(floorButton(page, index)).toHaveAttribute('aria-pressed', 'true');
    const seen = await walk(page, expected);
    await page.getByTestId('step-next').click(); await expect.poll(async () => /(\d+) of/.exec(await live(page))?.[1]).toBe('1');
    const categories = seen.map(item => byCode.get(item.code)?.category ?? 'unknown');
    const circulation = categories.filter(category => category === 'circulation').length;
    report[floor] = { roomsOnFloor: rooms.length, steppedWithDefaults: seen.length, expected, circulationIncluded: circulation, categories: Object.fromEntries(DEFAULT_STEPPED.map(category => [category, categories.filter(item => item === category).length])) };
    expect(seen.length).toBe(expected); expect(circulation).toBe(0); expect(categories.every(category => DEFAULT_STEPPED.includes(category))).toBe(true);
    if (floor === 'GF') { await page.getByTestId('step-next').click(); await page.getByTestId('step-next').click(); await page.waitForTimeout(700); await shot(page, `${DIR}/kiosk-stepper-gf-defaults.png`); }
  }
  writeJson(`${DIR}/default-stepping-report.json`, report);
  // An empty curated floor is covered by the integration test; here the kiosk must show no errors.
  expect(errors).toEqual([]);
  await context.close();
});

test('curation publish path: exclude one GF office, include one GF service room; draft leaves the kiosk alone, publish changes the walk, search still finds the excluded room', async ({ browser }) => {
  fs.rmSync(SETTINGS_STORE, { force: true });
  const EXCLUDED = { id: 'B03-GF-G-15', code: 'G-15', search: 'Translation' }; const INCLUDED = { id: 'B03-GF-G-19', code: 'G-19' };
  const stepped = steppedByDefault('GF').length; const offices = floorRooms('GF').filter(room => room.category === 'office').length;
  const kiosk = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const kioskPage = await kiosk.newPage(); const errors = await open(kioskPage, { lowReach: true });
  const codesOnLap = async (page: Page, total: number) => { await toMove(page); const seen = await walk(page, total); await toFind(page); return seen.map(item => item.code); };
  const before = await codesOnLap(kioskPage, stepped);
  expect(before).toContain(EXCLUDED.code); expect(before).not.toContain(INCLUDED.code);

  const admin = await browser.newContext({ viewport: { width: 1440, height: 1500 }, extraHTTPHeaders: { Authorization: `Basic ${Buffer.from('test-admin:test-password').toString('base64')}` } });
  const cms = await admin.newPage(); const cmsErrors: string[] = []; cms.on('console', message => { if (message.type() === 'error' && !message.location().url.endsWith('/favicon.ico')) cmsErrors.push(message.text()); });
  await cms.goto('/cms?tab=kiosk', { waitUntil: 'domcontentloaded' });
  await cms.getByTestId('kiosk-row-rooms').click(); await expect(cms.getByTestId('lrr')).toBeVisible();
  await expect(cms.getByTestId('lrr-summary')).toContainText(`${stepped} rooms will be stepped on this floor`);
  await expect(cms.getByTestId('lrr-count-office')).toHaveText(String(offices));
  await cms.getByTestId('lrr').scrollIntoViewIfNeeded(); await shot(cms, `${DIR}/cms-section-en-defaults.png`);
  await cms.getByTestId(`lrr-${EXCLUDED.id}-exclude`).check(); await cms.getByTestId(`lrr-${INCLUDED.id}-include`).check();
  await expect(cms.getByTestId('lrr-summary')).toContainText(`${stepped} rooms`);
  await cms.getByTestId('lrr-search').fill('G-'); await cms.getByTestId('lrr-search').fill('');
  await cms.getByTestId('settings-save').click(); await expect(cms.getByTestId('settings-status')).toContainText('Draft saved');
  await cms.getByTestId('lrr').scrollIntoViewIfNeeded(); await shot(cms, `${DIR}/cms-section-en-draft-saved.png`);

  await kioskPage.reload({ waitUntil: 'networkidle' }); await expect(kioskPage.getByTestId('low-reach-strip')).toBeVisible();
  const afterDraft = await codesOnLap(kioskPage, stepped);
  expect(afterDraft, 'the draft does not change the kiosk').toEqual(before);

  await cms.getByTestId('settings-publish').click(); await expect(cms.getByTestId('settings-status')).toContainText('Published');
  await kioskPage.reload({ waitUntil: 'networkidle' }); await expect(kioskPage.getByTestId('low-reach-strip')).toBeVisible();
  const afterPublish = await codesOnLap(kioskPage, stepped);
  expect(afterPublish).not.toContain(EXCLUDED.code); expect(afterPublish).toContain(INCLUDED.code); expect(new Set(afterPublish).size).toBe(stepped);
  await toMove(kioskPage); await kioskPage.getByTestId('step-next').click(); await kioskPage.waitForTimeout(600);
  await shot(kioskPage, `${DIR}/kiosk-stepper-after-publish.png`);
  // Search still finds the excluded room and it can be opened.
  await toFind(kioskPage); await kioskPage.getByTestId('lr-search').fill(EXCLUDED.search);
  const hit = kioskPage.locator(`[data-testid="lr-room-list"] [data-room-id="${EXCLUDED.id}"]`); await expect(hit).toHaveCount(1);
  await hit.click(); await expect(kioskPage.getByTestId('lr-room-card')).toBeVisible(); await shot(kioskPage, `${DIR}/kiosk-excluded-room-found-by-search.png`);
  const stored = JSON.parse(fs.readFileSync(SETTINGS_STORE, 'utf8'));
  expect(stored.published.lowReachStepping.GF.overrides).toEqual({ [EXCLUDED.id]: 'exclude', [INCLUDED.id]: 'include' });
  writeJson(`${DIR}/publish-path.json`, { excluded: EXCLUDED.code, included: INCLUDED.code, lapBefore: before, lapAfterDraft: afterDraft, lapAfterPublish: afterPublish, excludedStillFoundBySearch: true, storedOverrides: stored.published.lowReachStepping.GF.overrides });
  expect(errors).toEqual([]); expect(cmsErrors).toEqual([]);
  await admin.close(); await kiosk.close();
  fs.rmSync(SETTINGS_STORE, { force: true });
});
