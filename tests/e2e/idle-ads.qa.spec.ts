// A big screen left alone, in a real browser (spec 004 feature 1 and 8.2): publish sample ads through the CMS, arrive, wait, ads, wake.
// Needs its own server with throw-away stores, because it publishes: WAYFINDING_ADMIN_USER / WAYFINDING_ADMIN_PASSWORD, WAYFINDING_VENUE_STORE and WAYFINDING_MEDIA_STORE set for
// the server, QA_BASE_URL and QA_ADMIN=user:password for this file. The ads are made here, say SAMPLE on them, and are never committed. QA_SHOTS=<folder> keeps screenshots.
import { expect, test, type Page } from '@playwright/test';
import { switchLanguage } from './main-screen';

const [username, password] = (process.env.QA_ADMIN ?? '').split(':');
const shots = process.env.QA_SHOTS;
test.skip(!username || !password, 'needs QA_ADMIN and a server with throw-away stores');
test.use({ httpCredentials: { username, password }, viewport: { width: 1920, height: 1080 }, reducedMotion: 'no-preference', hasTouch: true });
test.describe.configure({ mode: 'serial', timeout: 170_000 });
const shot = async (page: Page, name: string) => { if (shots) await page.screenshot({ path: `${shots}/${name}.png` }); };

/** A picture and a short video that say what they are, drawn by the browser. */
async function samples(page: Page) {
  return page.evaluate(async () => {
    const canvas = document.createElement('canvas'); canvas.width = 1920; canvas.height = 1080; const c = canvas.getContext('2d')!;
    const paint = (from: string, to: string, text: string, x: number) => {
      const fill = c.createLinearGradient(0, 0, 1920, 1080); fill.addColorStop(0, from); fill.addColorStop(1, to); c.fillStyle = fill; c.fillRect(0, 0, 1920, 1080);
      c.fillStyle = '#ffffff33'; c.beginPath(); c.arc(300 + x, 800, 180, 0, 7); c.fill(); c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = '700 150px sans-serif'; c.fillText(text, 960, 500); c.font = '60px sans-serif'; c.fillText('Not a real advertisement / إعلان تجريبي', 960, 640);
    };
    const base64 = async (blob: Blob) => { const bytes = new Uint8Array(await blob.arrayBuffer()); let out = ''; for (let i = 0; i < bytes.length; i += 8192) out += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(out); };
    paint('#0b356f', '#087864', 'SAMPLE PICTURE', 0);
    const picture = await base64(await new Promise<Blob>(resolve => canvas.toBlob(blob => resolve(blob!), 'image/png')));
    canvas.width = 640; canvas.height = 360; c.scale(1 / 3, 1 / 3);
    const recorder = new MediaRecorder(canvas.captureStream(25), { mimeType: 'video/webm' }); const parts: Blob[] = []; recorder.ondataavailable = event => parts.push(event.data);
    // Recording starts with the first new frame, so paint until 4 s after that.
    let begin = 0; recorder.onstart = () => { begin = performance.now(); }; recorder.start(); const opened = performance.now();
    await new Promise<void>(resolve => { const tick = () => { const now = performance.now(); paint('#65493d', '#765300', 'SAMPLE VIDEO', (now - opened) / 3); if ((begin && now - begin > 4000) || now - opened > 15_000) resolve(); else setTimeout(tick, 40); }; tick(); });
    const stopped = new Promise(resolve => { recorder.onstop = resolve; }); recorder.stop(); await stopped;
    return { picture, video: await base64(new Blob(parts, { type: 'video/webm' })) };
  });
}
const layer = (page: Page) => page.locator('.ad-layer[data-covering]');
const ready = async (page: Page, address: string) => { await page.goto(address); await expect(page.getByTestId('floor-map')).toHaveAttribute('data-drawing-ready', 'true', { timeout: 60_000 }); };
/** Opens a route and moves it to its end, so the wait is counted from arrival. */
async function arrive(page: Page) {
  if (await page.getByRole('button', { name: 'Expand directory' }).count()) await page.getByRole('button', { name: 'Expand directory' }).click();
  await page.getByTestId('destination-select').selectOption('B03-GF-G-24');
  const slider = page.locator('.route-scrubber [role=slider]'); await expect(slider).toBeVisible({ timeout: 30_000 }); await slider.focus(); await page.keyboard.press('End');
  await expect(slider).toHaveAttribute('aria-valuenow', '100'); return Date.now();
}

test('staff upload, order and publish ads', async ({ page }) => {
  await page.goto('/admin'); await page.goto('/cms?tab=ads'); const files = await samples(page);
  const upload = page.getByTestId('ads-add'); const rows = page.getByTestId('ads-list').locator('li');
  await upload.setInputFiles({ name: 'sample_picture.png', mimeType: 'image/png', buffer: Buffer.from(files.picture, 'base64') }); await expect(rows).toHaveCount(1, { timeout: 90_000 });
  console.log('picture:', await page.locator('.ads-upload .st-status').textContent());
  await upload.setInputFiles({ name: 'sample_video.webm', mimeType: 'video/webm', buffer: Buffer.from(files.video, 'base64') }); await expect(rows).toHaveCount(2, { timeout: 60_000 });
  console.log('video:', await page.locator('.ads-upload .st-status').textContent(), 'length:', await page.getByTestId('ads-preview').locator('video').evaluate((video: HTMLVideoElement) => video.duration));
  const picture = rows.nth(0).locator('button[data-testid^=ad-row-]'); await picture.click(); await rows.nth(0).getByLabel(/Shows for/).fill('4');
  await rows.nth(1).locator('button[data-testid^=ad-handle-]').press('ArrowUp'); await expect(rows.nth(0)).toContainText('Phones skip it'); await rows.nth(0).locator('button[data-testid^=ad-handle-]').press('ArrowDown');
  await shot(page, 'cms-ads');
  await page.getByTestId('venue-publish').click(); await expect(page.getByTestId('venue-status')).toContainText('Published');
  const venue = await (await page.request.get('/api/venue')).json(); expect(venue.venue.ads.map((ad: { kind: string }) => ad.kind)).toEqual(['image', 'video']);
  const part = await page.request.get(venue.venue.ads[1].url, { headers: { Range: 'bytes=0-1' } }); expect(part.status()).toBe(206); expect((await part.body()).length).toBe(2);
});

test('ads start 20 s after arrival, loop, and a touch opens a clean map without pressing it', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => { const draws = { n: 0 }; (window as unknown as { __draws: typeof draws }).__draws = draws; for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced'] as const) { const real = WebGL2RenderingContext.prototype[name] as (...args: unknown[]) => void; (WebGL2RenderingContext.prototype as unknown as Record<string, unknown>)[name] = function (this: unknown, ...args: unknown[]) { draws.n += 1; return real.apply(this, args); }; } });
  await ready(page, '/?screen=qa'); await switchLanguage(page); await switchLanguage(page);
  await arrive(page);
  await page.waitForTimeout(12_000); await expect(page.getByTestId('idle-notice')).toHaveCount(0);
  await expect(page.getByTestId('idle-notice')).toBeVisible({ timeout: 5000 }); await shot(page, 'notice');
  await page.waitForTimeout(2500); await page.keyboard.press('Shift'); const last = Date.now(); await expect(page.getByTestId('idle-notice')).toHaveCount(0); // a late touch gives a whole new wait
  await page.waitForTimeout(18_000); await expect(layer(page)).toHaveCount(0);
  await expect(layer(page)).toBeVisible({ timeout: 6000 }); const waited = (Date.now() - last) / 1000; console.log('ads after', waited, 's'); expect(waited).toBeGreaterThan(19); expect(waited).toBeLessThan(21.5);
  await page.waitForTimeout(700); await shot(page, 'ad-picture');
  await expect(page.locator('video.ad-item.is-shown')).toBeVisible({ timeout: 8000 }); await page.waitForTimeout(1200);
  expect(await page.locator('video.ad-item.is-shown').evaluate(async (video: HTMLVideoElement) => { const seen = new Set<number>(); for (let i = 0; i < 8; i += 1) { seen.add(video.currentTime); await new Promise(resolve => setTimeout(resolve, 50)); } return { moving: seen.size > 2, paused: video.paused, muted: video.muted }; })).toEqual({ moving: true, paused: false, muted: true }); await shot(page, 'ad-video');
  const draws = () => page.evaluate(() => (window as unknown as { __draws: { n: number } }).__draws.n);
  const before = await draws(); await page.waitForTimeout(4000); expect(await draws()).toBe(before); expect(before).toBeGreaterThan(0); // rule 11
  await expect(page.locator('img.ad-item.is-shown')).toBeVisible({ timeout: 8000 }); // the loop came round
  // Touch right over a room: the ads go, nothing is selected.
  await page.evaluate(() => { const store = window as unknown as { __woke?: number }; window.addEventListener('pointerdown', () => { const at = performance.now(); const look = () => { if (document.querySelector('.ad-item')) requestAnimationFrame(look); else requestAnimationFrame(() => { store.__woke = performance.now() - at; }); }; look(); }, { capture: true, once: true }); });
  await page.touchscreen.tap(860, 470); await expect(page.locator('.ad-item')).toHaveCount(0); await page.waitForTimeout(800);
  console.log('touch to map (ms):', await page.evaluate(() => Math.round((window as unknown as { __woke: number }).__woke)));
  await expect(page.getByTestId('ad-layer')).toHaveCount(0); await expect(page.getByTestId('room-details')).toHaveCount(0); await expect(page.locator('.room-popup')).toHaveCount(0);
  expect(await page.evaluate(() => (document.querySelector('[data-testid="destination-select"]') as HTMLSelectElement | null)?.value ?? '')).toBe(''); await shot(page, 'after-touch');
  await page.touchscreen.tap(860, 470); await expect(page.getByRole('button', { name: 'Go there' })).toBeVisible({ timeout: 5000 }); // the same touch on the awake page does open a card
  expect(errors).toEqual([]);
});

test('without a network the ads go on, and any key wakes the page', async ({ page, context }) => {
  await ready(page, '/?screen=qa'); await page.waitForTimeout(4000); await context.setOffline(true);
  await expect(layer(page)).toBeVisible({ timeout: 25_000 }); await expect(page.locator('video.ad-item.is-shown')).toBeVisible({ timeout: 8000 }); await expect(page.locator('img.ad-item.is-shown')).toBeVisible({ timeout: 9000 });
  await page.evaluate(() => { const store = window as unknown as { __keys: number }; store.__keys = 0; document.addEventListener('keydown', () => { store.__keys += 1; }); });
  await page.keyboard.press('Enter'); await expect(page.getByTestId('ad-layer')).toHaveCount(0); await expect(page.locator('.skip-link').first()).toBeFocused();
  expect(await page.evaluate(() => (window as unknown as { __keys: number }).__keys)).toBe(0);
});

test('a visitor page never shows ads', async ({ page }) => {
  const address = process.env.QA_VISITOR_URL; test.skip(!address, 'needs QA_VISITOR_URL: the same server by an address other than localhost');
  await ready(page, address!); await page.waitForTimeout(24_000); await expect(page.getByTestId('ad-layer')).toHaveCount(0);
});
