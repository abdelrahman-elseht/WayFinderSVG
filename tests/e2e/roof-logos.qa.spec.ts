// Logos on roofs in a real browser (D130): one draw call, a touch on a logo selects its block, forced colours, a phone loads only its floor, a file that is missing, and the CMS from upload to map.
// It publishes, so it needs its own `next dev` server (the map's test hooks) on throw-away stores that hold the demo data: set WAYFINDING_VENUE_STORE and WAYFINDING_MEDIA_STORE to a new folder,
// run `npm run demo:seed`, then start the server with the same two and WAYFINDING_ADMIN_USER / WAYFINDING_ADMIN_PASSWORD. QA_ADMIN=user:password and QA_PORT (default 3000) for this file. QA_SHOTS=<folder> keeps screenshots.
import { expect, test, type Page } from '@playwright/test';
import { switchLanguage } from './main-screen';

const [username, password] = (process.env.QA_ADMIN ?? '').split(':'); const port = process.env.QA_PORT ?? '3000'; const shots = process.env.QA_SHOTS;
test.skip(!username || !password, 'needs QA_ADMIN and a dev server with throw-away stores');
test.use({ httpCredentials: { username, password }, baseURL: `http://localhost:${port}`, trace: 'off', viewport: { width: 1920, height: 1080 } }); test.describe.configure({ mode: 'serial', timeout: 90_000 });
const shot = async (page: Page, name: string) => { if (shots) await page.screenshot({ path: `${shots}/${name}.png` }); };
const ready = (page: Page) => expect(page.getByTestId('floor-map')).toHaveAttribute('data-drawing-ready', 'true', { timeout: 60_000 });
type Hooks = { __roofLogos?: { shown(): number; drawCalls(): number; layouts(tier?: number): { id: string; logo?: { url: string }; lines: { text: string }[] }[] }; __roofNames?: { project(id: string): { x: number; y: number } } };
const shown = (page: Page) => page.evaluate(() => (window as unknown as Hooks).__roofLogos?.shown() ?? 0);
const layout = (page: Page, id: string) => page.evaluate(roomId => (window as unknown as Hooks).__roofLogos?.layouts().find(item => item.id === roomId), id);
const BOOKS = 'B03-GF-G-24', LOUNGE = 'B03-GF-G-29', SOON = 'B03-GF-G-46';

test('the screen: shop logos and a place\'s own logo, in one draw call; a touch on a logo opens its block', async ({ page }) => {
  await page.goto('/?screen=demo'); await ready(page); await expect.poll(() => shown(page), { timeout: 30_000 }).toBe(4);
  expect(await page.evaluate(() => (window as unknown as Hooks).__roofLogos!.drawCalls())).toBe(1);
  expect((await layout(page, SOON))!.lines.map(line => line.text).join(' ')).toContain('Coming soon'); await shot(page, '1-screen');
  const at = await page.evaluate(id => (window as unknown as Hooks).__roofNames!.project(id), BOOKS); await page.mouse.click(at.x, at.y - 30);
  await expect(page.locator('.room-popup').first()).toContainText('DEMO Book Shop'); await page.waitForTimeout(800); await shot(page, '2-selected'); expect(await shown(page)).toBe(4);
});
test('Arabic, and forced colours', async ({ page }) => {
  await page.goto('/?screen=demo'); await ready(page); await switchLanguage(page); await expect.poll(() => shown(page), { timeout: 30_000 }).toBe(4); await page.waitForTimeout(500); await shot(page, '3-arabic');
  await page.emulateMedia({ forcedColors: 'active' }); await expect.poll(() => shown(page)).toBe(4);
});
test('a phone downloads the logos of its floor only', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); const page = await context.newPage(); const files = new Set<string>();
  page.on('request', request => { if (request.url().includes('/api/media/') && request.url().endsWith('.webp')) files.add(request.url()); });
  await page.goto(`http://phone.localhost:${port}/`); await ready(page); await page.waitForTimeout(1500);
  for (let i = 0; i < 4; i++) { await page.locator('.map-control-stack button').first().tap(); await page.waitForTimeout(400); }
  await expect.poll(() => shown(page), { timeout: 30_000 }).toBeGreaterThan(2); await page.waitForTimeout(600); await shot(page, '4-phone'); expect(files.size).toBe(4); await context.close();
});
test('a logo whose file is missing gives the roof back to the name', async ({ page }) => {
  await page.goto('/?screen=demo'); await ready(page); await expect.poll(() => shown(page), { timeout: 30_000 }).toBe(4); const url = (await layout(page, LOUNGE))!.logo!.url;
  await page.route(`**${url}`, route => route.fulfill({ status: 404 })); await page.reload(); await ready(page);
  await expect.poll(() => shown(page), { timeout: 30_000 }).toBe(3); const lounge = await layout(page, LOUNGE); expect(lounge!.logo).toBeUndefined(); expect(lounge!.lines.length).toBeGreaterThan(0);
});
test('the CMS: switch one off, replace another, publish, and the map follows', async ({ page }) => {
  await page.goto('/admin'); await page.goto('/cms?tab=shops'); await page.getByTestId('shops-tab').waitFor(); // the first page after signing in is always /admin
  await page.getByTestId(`shop-block-${BOOKS}`).click(); await page.getByTestId('shop-row-logo').click(); await page.getByTestId('roof-logo-shown').click(); await shot(page, '5-cms-shop');
  // A block without a shop is behind "Add a new shop"; its logo is on one line.
  await page.getByTestId('shop-new').click(); await page.getByTestId(`shop-block-${LOUNGE}`).click(); await page.getByTestId('shop-row-logo').click(); const picture = page.getByTestId('roof-logo').locator('img'); const old = await picture.getAttribute('src');
  const png = await page.evaluate(async () => { const c = document.createElement('canvas'); c.width = 400; c.height = 160; const g = c.getContext('2d')!; g.fillStyle = '#b3123a'; g.fillRect(20, 60, 360, 40); g.beginPath(); g.arc(200, 80, 60, 0, 7); g.fill(); return c.toDataURL('image/png').split(',')[1]; });
  await page.getByTestId('roof-logo').locator('input[type=file]').setInputFiles({ name: 'sample.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await expect.poll(() => picture.getAttribute('src'), { timeout: 30_000 }).not.toBe(old); await shot(page, '6-cms-place'); const next = await picture.getAttribute('src');
  const published = page.waitForResponse(response => response.url().endsWith('/api/admin/venue') && response.request().method() === 'POST'); await page.getByTestId('venue-publish').click(); expect((await published).status()).toBe(200);
  await page.goto('/?screen=demo'); await ready(page); await expect.poll(() => shown(page), { timeout: 30_000 }).toBe(3);
  expect((await layout(page, BOOKS))!.logo).toBeUndefined(); expect((await layout(page, LOUNGE))!.logo!.url).toBe(next); await shot(page, '7-after-publish');
});
