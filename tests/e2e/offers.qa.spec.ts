// Offers in a real browser (spec 004 feature 8): the tab on a big screen, Low reach, a phone in Arabic, the CMS tab, and a shop switched off by a publish.
// It publishes, so it needs its own server on throw-away stores that hold the demo data: set WAYFINDING_VENUE_STORE and WAYFINDING_MEDIA_STORE to a new folder, run `npm run demo:seed`,
// then start the server with the same two and WAYFINDING_ADMIN_USER / WAYFINDING_ADMIN_PASSWORD. QA_ADMIN=user:password and QA_PORT (default 3000) for this file. QA_SHOTS=<folder> keeps screenshots.
// Chrome's own device sizes, not real phones or touch screens. The end of a day is in tests/integration/offers-visitor.test.tsx.
import { expect, test, type Page } from '@playwright/test';
import { openOffers, openPlaces, panelFloor, placeTile } from './main-screen';

const [username, password] = (process.env.QA_ADMIN ?? '').split(':'); const port = process.env.QA_PORT ?? '3000'; const shots = process.env.QA_SHOTS;
const SCREEN = `http://localhost:${port}`; const PHONE = `http://phone.localhost:${port}`;
test.skip(!username || !password, 'needs QA_ADMIN and a server with throw-away stores');
test.use({ httpCredentials: { username, password }, baseURL: SCREEN, trace: 'off', viewport: { width: 1920, height: 1080 } }); test.describe.configure({ mode: 'serial', timeout: 90_000 });
const shot = async (page: Page, name: string) => { if (shots) await page.screenshot({ path: `${shots}/${name}.png` }); };
const ready = (page: Page) => expect(page.getByTestId('floor-map')).toHaveAttribute('data-drawing-ready', 'true', { timeout: 45_000 });
const loaded = (page: Page) => expect.poll(() => page.locator('.offer-picture').evaluateAll(list => list.length > 0 && list.every(item => (item as HTMLImageElement).naturalWidth > 0))).toBe(true);

test('a screen: the tab, its pictures only when it opens, one touch to the shop', async ({ page }) => {
  const media: string[] = []; page.on('request', request => { if (request.url().includes('/api/media/')) media.push(request.url()); });
  // `/` on localhost is a screen; without ?screen=demo its ads' files do not mix with the pictures counted here.
  await page.goto('/?screen=demo'); await ready(page); await openPlaces(page); await panelFloor(page, 'GF'); await page.waitForTimeout(1500);
  const pictures = async () => page.locator('.offer-picture').evaluateAll(list => list.map(item => (item as HTMLImageElement).src));
  await expect(page.locator('.directory-room .offer-mark')).toHaveCount(2); await placeTile(page, (await page.locator('.directory-room:has(.offer-mark)').first().getAttribute('data-room-id'))!); await shot(page, '2-marks');
  const before = [...media]; await openOffers(page); await expect(page.getByTestId('offer')).toHaveCount(3); await loaded(page);
  for (const url of await pictures()) { expect(before).not.toContain(url); expect(media).toContain(url); }
  await shot(page, '1-screen');
  await page.getByTestId('offer').first().click(); await expect(page.getByTestId('route-status')).toHaveClass(/ok/); await shot(page, '3-route');
});

/** Every size and text scale the row supports: nothing cut off, nothing over another control. */
test('the button in the bottom row fits every screen, in both languages', async ({ page }) => {
  test.setTimeout(150_000);
  for (const [width, height] of [[1920, 1080], [1080, 1920], [3840, 2160], [1366, 768], [1024, 768], [780, 1024]]) {
    await page.setViewportSize({ width, height }); await page.goto('/?screen=demo'); await ready(page);
    for (const language of ['en', 'ar']) {
      if (language === 'ar') await page.locator('[data-testid="language-switch"] button[aria-pressed="false"]:visible').click();
      const row = page.locator('.quick-places:visible'); await expect(row.getByTestId('quick-offers')).toHaveText(language === 'ar' ? 'العروض' : 'Offers'); await page.waitForTimeout(300);
      const bad = await row.evaluate(node => {
        const buttons = [...node.querySelectorAll('button')]; const box = (item: Element) => item.getBoundingClientRect(); const out: string[] = [];
        for (const button of buttons) { const b = box(button); const name = button.dataset.testid; if (b.left < 0 || b.right > innerWidth || b.bottom > innerHeight) out.push(`${name} off screen`); if (button.scrollWidth > button.clientWidth + 1) out.push(`${name} text cut`); if (b.height < 44 || b.width < 44) out.push(`${name} too small`);
          for (const other of document.querySelectorAll('.lr-toggle,.qa-button,.map-floor-switch,.map-control-stack')) { const o = box(other); if (o.width && b.left < o.right && o.left < b.right && b.top < o.bottom && o.top < b.bottom) out.push(`${name} over ${other.className}`); }
          const hit = document.elementFromPoint((b.left + b.right) / 2, (b.top + b.bottom) / 2); if (!button.contains(hit)) out.push(`${name} covered`); }
        return out;
      });
      expect(bad, `${width}x${height} ${language}`).toEqual([]); await shot(page, `row-${width}-${language}`);
    }
    await page.locator('.quick-places:visible').getByTestId('quick-offers').click(); await expect(page.getByTestId('offer').first()).toBeVisible(); await loaded(page); await shot(page, `opened-${width}-ar`);
  }
});

test('another floor asks for lift or escalator first', async ({ page }) => {
  await page.goto('/?screen=demo'); await ready(page); await openOffers(page);
  await page.getByTestId('offer').filter({ hasText: 'screen protector' }).click(); await page.getByTestId('way-elevator').click(); await expect(page.getByTestId('route-status')).toHaveClass(/ok/);
});

test('Low reach', async ({ page }) => {
  await page.goto('/?screen=demo'); await ready(page); await page.getByTestId('low-reach-toggle').click(); await page.getByTestId('low-reach-strip').getByTestId('quick-offers').click(); await loaded(page); await shot(page, '6-low-reach');
  expect(await page.locator('.lr-view').evaluate(pane => pane.scrollWidth - pane.clientWidth)).toBeLessThanOrEqual(1);
  await page.getByTestId('offer').first().click(); await expect(page.getByTestId('low-reach-strip')).toHaveAttribute('data-view', /way|place/);
  // The bottom row must not squeeze its buttons, also on an upright screen and in Arabic.
  for (const language of ['en', 'ar']) for (const [width, height] of [[1080, 1920], [1920, 1080], [3840, 2160]]) {
    if (language === 'ar' && width === 1080) await page.locator('[data-testid="language-switch"] button[aria-pressed="false"]:visible').click();
    await page.setViewportSize({ width, height }); await page.waitForTimeout(300);
    expect(await page.locator('.lr-foot button').evaluateAll(list => list.filter(item => item.scrollWidth > item.clientWidth + 1 || item.getBoundingClientRect().right > innerWidth || item.getBoundingClientRect().left < 0).map(item => item.textContent)), `${width} ${language}`).toEqual([]);
    await shot(page, `lr-${width}-${language}`);
  }
});

test('a phone, in Arabic', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: 'no-preference' }); const page = await context.newPage();
  await page.goto(PHONE); await ready(page); await page.locator('[data-testid="language-switch"] button[aria-pressed="false"]:visible').click(); await shot(page, '5-phone-home');
  await page.getByTestId('phone-offers-open').tap(); await loaded(page); await shot(page, '4-phone-arabic');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.getByTestId('offer').first().tap(); await expect(page.getByTestId('phone-step')).toBeVisible({ timeout: 30_000 }); await shot(page, '7-phone-route'); await context.close();
});

test('the CMS lists what shows and why not; a shop switched off leaves the screens', async ({ page, context }) => {
  await page.goto('/admin'); await page.goto('/cms?tab=offers'); await page.getByTestId('offers-tab').waitFor();
  await expect(page.getByTestId('offers-live').getByRole('button')).toHaveCount(5); await expect(page.getByTestId('offer-row-demo-offer-soon')).toContainText('Coming soon'); await expect(page.getByTestId('offer-row-demo-offer-off')).toContainText('may not show offers');
  await page.getByTestId('offer-row-demo-offer-books').click(); await shot(page, '8-cms'); await page.getByTestId('offer-preview').scrollIntoViewIfNeeded(); await loaded(page); await shot(page, '9-cms-preview');
  const screen = await context.newPage(); await screen.goto('/?screen=demo'); await ready(screen); await openOffers(screen); await expect(screen.getByTestId('offer')).toHaveCount(3);
  await page.bringToFront(); await page.getByTestId('offers-allowed').click(); await page.getByTestId('venue-publish').click(); await expect(page.getByTestId('venue-status')).toContainText('Published');
  await expect(screen.getByTestId('offer')).toHaveCount(2); await expect(screen.getByText('20% off')).toHaveCount(0);
});

test('an unchanged answer (304) still brings the server\'s clock', async ({ page }) => {
  await page.goto('/?screen=demo'); await ready(page);
  const dates = await page.evaluate(async () => { const ask = async () => (await fetch('/api/venue?screen=demo', { cache: 'no-cache' })).headers.get('date'); const first = await ask(); await new Promise(done => setTimeout(done, 2100)); return [first, await ask()].map(text => Date.parse(text!)); });
  expect(dates[1] - dates[0]).toBeGreaterThanOrEqual(2000);
});
