// Several pictures and a video on a shop, from the CMS to the card and its large view, and More keeping the card where it is, in a real browser.
// It uploads and publishes, so it needs its own `next dev` server on throw-away stores that hold the demo data: set WAYFINDING_VENUE_STORE,
// WAYFINDING_MEDIA_STORE, WAYFINDING_CONTENT_STORE, WAYFINDING_SETTINGS_STORE and WAYFINDING_ANALYTICS_STORE to a new folder, run `npm run demo:seed`,
// then start the server with the same and WAYFINDING_ADMIN_USER / WAYFINDING_ADMIN_PASSWORD. QA_ADMIN=user:password and QA_PORT (default 3000) for this
// file. QA_SHOTS=<folder> keeps screenshots.
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { choosePlace } from './main-screen';

const [username, password] = (process.env.QA_ADMIN ?? '').split(':'); const port = process.env.QA_PORT ?? '3000'; const shots = process.env.QA_SHOTS;
test.skip(!username || !password, 'needs QA_ADMIN and a dev server with throw-away stores');
test.use({ httpCredentials: { username, password }, baseURL: `http://localhost:${port}`, trace: 'off', viewport: { width: 1920, height: 1080 } }); test.describe.configure({ mode: 'serial', timeout: 180_000 });
const shot = async (page: Page, name: string) => { if (shots) await page.screenshot({ path: `${shots}/gallery-${name}.png` }); };
const ready = (page: Page) => expect(page.getByTestId('floor-map')).toHaveAttribute('data-drawing-ready', 'true', { timeout: 90_000 });
const SHOP = 'B03-GF-G-43', BOOKS = 'B03-GF-G-24', COFFEE = 'B03-GF-G-47';
const LONG = { en: 'A made-up shop used to try the card. '.repeat(14), ar: 'محل مختلق لتجربة البطاقة. '.repeat(14) };
const card = (page: Page) => page.locator('[data-testid="room-details"]');
const gallery = (page: Page) => card(page).getByTestId('card-gallery');
const viewer = (page: Page) => page.getByTestId('media-viewer');
async function choose(page: Page, id: string) {
  await choosePlace(page, id);
}
/** The card's box once the camera and the card have stopped moving. */
async function settledBox(page: Page) {
  let last = ''; let box = { x: 0, y: 0, width: 0, height: 0 };
  await expect.poll(async () => { box = (await card(page).boundingBox())!; const now = JSON.stringify(box); const same = now === last; last = now; return same; }, { intervals: [500] }).toBe(true);
  return box;
}
const picture = (page: Page, colour: string) => page.evaluate(colour => {
  const canvas = document.createElement('canvas'); canvas.width = 1200; canvas.height = 750; const g = canvas.getContext('2d')!;
  g.fillStyle = colour; g.fillRect(0, 0, 1200, 750); g.fillStyle = '#fff'; g.font = 'bold 90px sans-serif'; g.textAlign = 'center'; g.fillText('INVENTED PICTURE', 600, 400);
  return canvas.toDataURL('image/png').split(',')[1];
}, colour);
/** No button, title or logo of the photo slot lies over another. */
async function expectApart(page: Page) {
  const boxes = await card(page).locator('.rp-hero .rp-round, .rp-bars button, .rp-head .rp-logo, .rp-head h2, .rp-head .offer-mark').evaluateAll(nodes => nodes.map(node => { const r = node.getBoundingClientRect(); return { name: node.className.toString(), l: r.left, t: r.top, r: r.right, b: r.bottom }; }));
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i], b = boxes[j];
    expect(a.l < b.r - 1 && b.l < a.r - 1 && a.t < b.b - 1 && b.t < a.b - 1, `${a.name} over ${b.name}`).toBe(false);
  }
}
async function drag(page: Page, from: { x: number; y: number }, dx: number) {
  await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(from.x + dx, from.y, { steps: 8 }); await page.mouse.up();
}

test('the CMS: several files at once, their order, and publishing', async ({ page }) => {
  await page.goto('/admin'); await page.goto('/cms?tab=shops'); await page.getByTestId('shops-tab').waitFor({ timeout: 90_000 });
  await page.getByTestId('shop-new').click(); await page.getByTestId(`shop-block-${SHOP}`).click(); await page.getByTestId('shop-add').click();
  await page.getByTestId('shop-name-en').fill('Gallery Sample'); await page.getByTestId('shop-name-ar').fill('معرض تجريبي');
  await page.getByTestId('shop-about-en').fill(LONG.en); await page.getByTestId('shop-about-ar').fill(LONG.ar);
  const files = [
    { name: 'red.png', mimeType: 'image/png', buffer: Buffer.from(await picture(page, '#8a2b3a'), 'base64') },
    path.resolve('scripts/demo/demo-clip.webm'),
    { name: 'green.png', mimeType: 'image/png', buffer: Buffer.from(await picture(page, '#1d6b4f'), 'base64') },
  ];
  const input = page.getByTestId('shop-photo').getByTestId('media-add');
  await input.setInputFiles([files[0] as { name: string; mimeType: string; buffer: Buffer }, files[2] as { name: string; mimeType: string; buffer: Buffer }]);
  await expect(page.getByTestId('shop-photo').getByTestId('media-item')).toHaveCount(2, { timeout: 90_000 });
  await input.setInputFiles(files[1] as string);
  await expect(page.getByTestId('shop-photo').getByTestId('media-item')).toHaveCount(3, { timeout: 120_000 });
  // The order is changed on the tiles themselves: the third (the video) is dragged onto the second with the mouse; the arrow keys move it back and forth.
  const tiles = page.getByTestId('shop-photo').getByTestId('media-item');
  await tiles.first().scrollIntoViewIfNeeded();
  const from = (await tiles.nth(2).boundingBox())!; const to = (await tiles.nth(1).boundingBox())!;
  await drag(page, { x: from.x + from.width / 2, y: from.y + 40 }, to.x - from.x - 30); // past the middle of the other tile
  await expect.poll(() => tiles.evaluateAll(items => items.map(item => (item as HTMLElement).dataset.kind))).toEqual(['image', 'video', 'image']);
  await tiles.nth(1).locator('.media-thumb').press('ArrowRight'); await expect(page.getByTestId('media-moved')).toHaveText('Moved to position 3 of 3.');
  await tiles.nth(2).locator('.media-thumb').press('ArrowLeft'); await expect(page.getByTestId('media-moved')).toHaveText('Moved to position 2 of 3.');
  await expect.poll(() => page.getByTestId('shop-photo').getByTestId('media-item').evaluateAll(items => items.map(item => (item as HTMLElement).dataset.kind))).toEqual(['image', 'video', 'image']);
  // The video got a still picture of its own, taken here.
  await expect(page.getByTestId('shop-photo').getByTestId('media-item').nth(1).locator('.media-thumb img')).toHaveAttribute('src', /\/api\/media\/[a-f0-9]{64}\.(avif|webp|png)$/);
  await page.getByTestId('shop-photo').getByTestId('media-item').first().scrollIntoViewIfNeeded(); await shot(page, 'cms-list');
  await page.getByTestId('venue-publish').click();
  await expect(page.getByTestId('venue-status')).toContainText('Published', { timeout: 30_000 });
});

test('the card: More opens in the same place, in both languages', async ({ page }) => {
  await page.goto('/?screen=demo'); await ready(page); await choose(page, SHOP);
  for (const language of ['en', 'ar']) {
    if (language === 'ar') await page.locator('[data-testid="language-switch"] button[aria-pressed="false"]:visible').click();
    const closed = await settledBox(page);
    await card(page).locator('.rp-more').click();
    const open = await settledBox(page);
    expect(open.height, language).toBeGreaterThan(closed.height);
    expect(Math.abs(open.x - closed.x), language).toBeLessThan(1);
    // Down only; up just when the screen's bottom asks for it.
    if (open.y + open.height < 1080 - 140) expect(Math.abs(open.y - closed.y), language).toBeLessThan(1); else expect(open.y, language).toBeLessThanOrEqual(closed.y + 1);
    await shot(page, `more-${language}`);
    await card(page).locator('.rp-more').click();
    const again = await settledBox(page);
    expect([Math.round(again.x), Math.round(again.y), Math.round(again.height)], language).toEqual([Math.round(closed.x), Math.round(closed.y), Math.round(closed.height)]);
  }
});

test('the card and the viewer: swipe, open, close outside, play and pause', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const requested: string[] = []; page.on('request', request => { if (/\/api\/media\/.*\.(webm|mp4)/.test(request.url())) requested.push(request.url()); });
  await page.goto('/?screen=demo'); await ready(page); await choose(page, SHOP); await settledBox(page);
  await expect(gallery(page)).toHaveAttribute('data-index', '0'); await shot(page, 'card-en');
  const box = (await gallery(page).boundingBox())!; const middle = { x: box.x + box.width * .6, y: box.y + box.height * .42 };
  const mapBefore = await settledBox(page);
  await drag(page, middle, -140); await expect(gallery(page)).toHaveAttribute('data-index', '1');
  expect((await settledBox(page)).x, 'the swipe does not pan the map').toBeCloseTo(mapBefore.x, 0);
  await page.waitForTimeout(1000); expect(requested, 'no video before it is played').toEqual([]); await shot(page, 'card-video');
  // Nothing plays inside the card: its play button opens the viewer, which starts the video.
  await card(page).getByTestId('card-video-play').click();
  const large = viewer(page).locator('video'); await expect(viewer(page)).toBeVisible();
  await expect.poll(() => large.evaluate((node: HTMLVideoElement) => !node.paused && node.currentTime > .3)).toBe(true);
  expect(await large.evaluate((node: HTMLVideoElement) => node.muted)).toBe(false);
  await page.waitForTimeout(400); await shot(page, 'viewer-video');
  const playing = (await page.getByTestId('viewer-frame').boundingBox())!;
  await page.mouse.click(playing.x + playing.width / 2, playing.y + playing.height / 2); await expect.poll(() => large.evaluate((node: HTMLVideoElement) => node.paused)).toBe(true);
  // A swipe on the dimmed area changes the item; a tap there closes.
  await drag(page, { x: 1500, y: 80 }, -200); await expect(viewer(page).locator('[role=status]')).toHaveText('3 / 3');
  await page.waitForTimeout(400); await shot(page, 'viewer-en');
  const frame = (await page.getByTestId('viewer-frame').boundingBox())!;
  expect(frame.width).toBeLessThanOrEqual(1920 * .6 + 1); expect(frame.height).toBeLessThanOrEqual(1080 * .7 + 1);
  await page.mouse.click(frame.x + frame.width / 2, frame.y + frame.height / 2); await expect(viewer(page)).toBeVisible();
  await page.mouse.click(30, 500); await expect(viewer(page)).toHaveCount(0);
  await expect(gallery(page)).toHaveAttribute('data-index', '2'); await expect(card(page)).toBeVisible();
  // Open on the picture, and close in the middle of opening.
  await card(page).locator('.rp-media-tap').click(); await page.keyboard.press('Escape'); await expect(viewer(page)).toHaveCount(0);
  await card(page).locator('.rp-media-tap').click(); await viewer(page).getByRole('button', { name: 'Close' }).click(); await expect(viewer(page)).toHaveCount(0);

  await page.locator('[data-testid="language-switch"] button[aria-pressed="false"]:visible').click(); await settledBox(page);
  await shot(page, 'card-ar');
  const ar = (await gallery(page).boundingBox())!;
  const before = Number(await gallery(page).getAttribute('data-index'));
  await drag(page, { x: ar.x + ar.width * .4, y: ar.y + ar.height * .42 }, -140); // towards the past in Arabic
  await expect(gallery(page)).toHaveAttribute('data-index', String(before - 1));
  await card(page).locator('.rp-media-tap').click(); await page.waitForTimeout(500); await shot(page, 'viewer-ar');
  await page.keyboard.press('ArrowLeft'); await expect(viewer(page).locator('[role=status]')).toHaveText(`${before + 1} / 3`);
  await page.keyboard.press('Escape'); await expect(viewer(page)).toHaveCount(0);
});

for (const [name, viewport] of [['4k', { width: 3840, height: 2160 }], ['phone', { width: 390, height: 844 }]] as const) {
  test(`${name}: the demo galleries, and the controls do not collide`, async ({ browser }) => {
    const context = await browser.newContext({ viewport, hasTouch: name === 'phone', baseURL: `http://localhost:${port}`, reducedMotion: 'reduce' });
    const page = await context.newPage();
    // Any host name but localhost is a visitor's own page (lib/page-role.ts).
    await page.goto(name === 'phone' ? `http://phone.localhost:${port}/` : '/?screen=demo'); await ready(page);
    if (name === 'phone') {
      await page.getByTestId('phone-where').click(); await page.locator('#phone-search-input').fill('DEMO Book');
      await page.getByTestId('phone-search').getByRole('button', { name: /DEMO Book Shop/ }).first().click();
    } else await choose(page, BOOKS);
    await expect(gallery(page)).toBeVisible(); await page.waitForTimeout(1500); await shot(page, `card-${name}`);
    await expectApart(page);
    await card(page).getByTestId('card-picture').click(); await page.waitForTimeout(500); await shot(page, `viewer-${name}`);
    const frame = (await page.getByTestId('viewer-frame').boundingBox())!;
    expect(frame.x).toBeGreaterThanOrEqual(0); expect(frame.x + frame.width).toBeLessThanOrEqual(viewport.width);
    await context.close();
  });
}

test('low reach: the card in the strip swipes, and every control of the viewer is within reach', async ({ page }) => {
  await page.goto('/?screen=demo'); await ready(page);
  await page.getByRole('button', { name: 'Low reach' }).click();
  await page.locator(`[data-room-id="${BOOKS}"]:visible`).first().click();
  await expect(gallery(page)).toBeVisible(); await page.waitForTimeout(800); await shot(page, 'card-low-reach');
  await expectApart(page);
  await card(page).getByTestId('card-picture').click(); await page.waitForTimeout(500); await shot(page, 'viewer-low-reach');
  // The strip is the lower 45% of the screen.
  for (const name of ['Previous picture or video', 'Next picture or video', 'Close']) {
    const box = (await viewer(page).getByRole('button', { name }).boundingBox())!;
    expect(box.y, name).toBeGreaterThan(1080 * .55);
  }
});
