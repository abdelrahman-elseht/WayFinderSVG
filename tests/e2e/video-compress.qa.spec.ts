// Video compression from the CMS to the stored files, in a real browser with its real encoders. Needs the same throw-away dev server as
// card-gallery.qa.spec.ts (see there), and VIDEO_FILES=<a folder of .mov/.mp4 test films> (none are in the repository). Writes what it stored to
// <folder>/results.json so the quality can be measured again with another tool.
import { readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { choosePlace } from './main-screen';

const [username, password] = (process.env.QA_ADMIN ?? '').split(':'); const port = process.env.QA_PORT ?? '3000'; const folder = process.env.VIDEO_FILES;
test.skip(!username || !password || !folder, 'needs QA_ADMIN, VIDEO_FILES and a dev server with throw-away stores');
test.use({ httpCredentials: { username, password }, baseURL: `http://localhost:${port}`, trace: 'off', viewport: { width: 1600, height: 1000 } }); test.describe.configure({ mode: 'serial', timeout: 900_000 });
const results: Record<string, unknown>[] = [];
const openShop = async (page: import('@playwright/test').Page) => {
  await page.goto('/admin'); await page.goto('/cms?tab=shops'); await page.getByTestId('shops-tab').waitFor({ timeout: 90_000 });
  await page.getByTestId('shop-new').click(); await page.getByTestId('shop-block-B03-GF-G-43').click(); await page.getByTestId('shop-add').click();
};

test('cancelling stops the compressor and adds nothing', async ({ page }) => {
  const file = readdirSync(folder!).find(name => name.endsWith('.mov'))!;
  await openShop(page);
  const shop = page.getByTestId('shop-photo');
  await shop.getByTestId('media-add').setInputFiles(path.join(folder!, file));
  await expect(shop.locator('.media-status')).toContainText(/Analysing|Encoding/, { timeout: 90_000 });
  await shop.getByTestId('upload-cancel').click();
  await expect(shop.locator('.media-status')).toContainText('Cancelled');
  await expect(shop.getByTestId('media-item')).toHaveCount(0);
  await expect(shop.getByTestId('media-add')).toBeEnabled();
});

for (const file of readdirSync(folder ?? '.').filter(name => folder && /\.(mov|mp4)$/.test(name)).sort()) {
  test(`compresses ${file}`, async ({ page }) => {
    const uploads: { url: string; type: string }[] = [];
    page.on('response', async response => { if (response.url().endsWith('/api/admin/content/upload') && response.ok()) { const stored = await response.json().catch(() => null); if (stored) uploads.push(stored); /* a large upload: the browser no longer holds the answer */ } });
    page.on('console', message => { if (message.type() === 'error' || message.type() === 'warning' || message.text().startsWith('DBG')) console.log('console:', message.text()); });
    await openShop(page);
    const shop = page.getByTestId('shop-photo'); const status = shop.locator('.media-status');
    const started = Date.now(); const seen = new Set<string>();
    await shop.getByTestId('media-add').setInputFiles(path.join(folder!, file));
    // The page keeps drawing while the worker works: the longest wait between two frames, and a tab change that answers.
    await page.evaluate(() => { let last = performance.now(); const probe = window as unknown as { gap: number }; probe.gap = 0; const step = (now: number) => { probe.gap = Math.max(probe.gap, now - last); last = now; requestAnimationFrame(step); }; requestAnimationFrame(step); });
    await expect.poll(async () => { const text = await status.innerText(); const phase = /(Analysing|Encoding)… \d+%( \(about [^)]+\))?/.exec(text)?.[0]; if (phase) seen.add(phase); return /Uploaded|failed/.test(text) && await shop.getByTestId('media-item').count() > 0 || /failed/.test(text); }, { timeout: 800_000, intervals: [1000] }).toBe(true);
    const text = await status.innerText(); const seconds = (Date.now() - started) / 1000;
    console.log(file, 'longest frame gap', Math.round(await page.evaluate(() => (window as unknown as { gap: number }).gap)), 'ms');
    console.log(file, seconds.toFixed(0), 's |', text, '|', [...seen].slice(-4).join(' ; '));
    results.push({ file, seconds, text, uploads });
    writeFileSync(path.join(folder!, 'results.json'), JSON.stringify(results, null, 2));
    expect(text).not.toContain('failed');
  });
}

test('a stored video publishes, and the card plays the newer copy on this computer', async ({ page }) => {
  await openShop(page);
  await page.getByTestId('shop-name-en').fill('Video Sample'); await page.getByTestId('shop-name-ar').fill('فيديو تجريبي');
  const shop = page.getByTestId('shop-photo');
  await shop.getByTestId('media-add').setInputFiles(path.join(folder!, readdirSync(folder!).find(name => name === 'a.mov')!));
  await expect(shop.getByTestId('media-item')).toHaveCount(1, { timeout: 600_000 });
  await page.getByTestId('venue-publish').click();
  await expect(page.getByTestId('venue-status')).toContainText('Published', { timeout: 30_000 });
  const venue = await (await page.request.get('/api/venue')).json();
  const item = (venue.data ?? venue.venue ?? venue).places.find((place: { roomId: string }) => place.roomId === 'B03-GF-G-43').media[0];
  expect(item.sources).toEqual([{ type: expect.stringMatching(/^video\/webm; codecs="av01\./), url: expect.stringMatching(/\.webm$/) }]);
  await page.goto('/?screen=demo'); await expect(page.getByTestId('floor-map')).toHaveAttribute('data-drawing-ready', 'true', { timeout: 90_000 });
  await choosePlace(page, 'B03-GF-G-43');
  const video = page.getByTestId('media-viewer').locator('video'); // the card's play button opens the viewer, which plays
  await page.getByTestId('card-video-play').click();
  await expect.poll(() => video.evaluate((node: HTMLVideoElement) => node.currentTime > .3 && node.currentSrc.includes('.webm')), { timeout: 30_000 }).toBe(true);
});

test('a sign-language video is stored at 720p', async ({ page }) => {
  const uploads: { url: string; type: string }[] = [];
  page.on('response', async response => { if (response.url().endsWith('/api/admin/content/upload') && response.ok()) { const stored = await response.json().catch(() => null); if (stored) uploads.push(stored); /* a large upload: the browser no longer holds the answer */ } });
  await page.goto('/admin'); await page.goto('/cms?tab=rooms');
  // The video of a room is one line of the room chosen in step 1.
  await page.locator('[data-testid^=room-G-]').first().click(); await page.getByTestId('room-row-sign').click();
  const section = page.getByTestId('cms-media-video');
  await section.locator('input[type="file"]').first().setInputFiles(path.join(folder!, 'a.mov'));
  await expect(section).toContainText("Uploaded:", { timeout: 200_000 });
  await expect(section).toContainText('1280×720');
  expect(uploads.some(upload => upload.type === 'video/mp4')).toBe(true);
});
