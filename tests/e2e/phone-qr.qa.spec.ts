// Phones and QR codes in a real browser (spec 004 feature 3 and 8.3): the code beside a route on a big screen, the same route on a phone, a sticker with "Continue", the CMS sheet, the phone ad.
// It publishes, so it needs its own server with throw-away stores: WAYFINDING_ADMIN_USER / WAYFINDING_ADMIN_PASSWORD, WAYFINDING_VENUE_STORE and WAYFINDING_MEDIA_STORE for the
// server; QA_ADMIN=user:password and QA_PORT (default 3000) for this file. QA_SHOTS=<folder> keeps screenshots. Every point and ad here says DEMO and exists only in that store.
// Chrome's own device sizes, not real phones: cameras, Safari and real networks are not covered (docs/KNOWN_ISSUES.md "Phones and QR codes").
import { expect, test, type Browser, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { openPlanning } from './main-screen';

const [username, password] = (process.env.QA_ADMIN ?? '').split(':'); const port = process.env.QA_PORT ?? '3000'; const shots = process.env.QA_SHOTS;
/** Same server, two kinds of page: `localhost` is a big screen, any other name is a visitor's own (D065). */
const SCREEN = `http://localhost:${port}`; const PHONE = `http://phone.localhost:${port}`; const BASE = 'https://demo.example.com';
const AUTH = `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}`;
test.skip(!username || !password, 'needs QA_ADMIN and a server with throw-away stores');
test.use({ httpCredentials: { username, password }, baseURL: SCREEN, trace: 'off' }); test.describe.configure({ mode: 'serial', timeout: 90_000 });
const shot = async (page: Page, name: string) => { if (shots) await page.screenshot({ path: `${shots}/${name}.png` }); };
const ready = (page: Page) => expect(page.getByTestId('floor-map')).toHaveAttribute('data-drawing-ready', 'true', { timeout: 45_000 });
const newPhone = async (browser: Browser, locale = 'en-GB') => (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale, reducedMotion: 'no-preference' }));
function spot(floor: string, index: number): [number, number] {
  const graph = JSON.parse(readFileSync(`data/buildings/B03/${floor}.graph.json`, 'utf8')) as { edges: { pathType: string; distance: number; geometry: [number, number][] }[] };
  const [a, b] = graph.edges.filter(edge => edge.pathType === 'corridor').sort((x, y) => y.distance - x.distance)[index].geometry;
  return [Math.round((a[0] + b[0]) / 2), Math.round((a[1] + b[1]) / 2)];
}
async function publish(page: Page, patch: { publicBaseUrl?: string | null; adsOnPhones?: boolean; ads?: unknown[] } = {}) {
  await page.goto('/admin'); const html = await (await page.request.get('/cms?tab=points', { headers: { Authorization: AUTH } })).text(); const revision = /\\"revision\\":\\"([a-f0-9]{64})\\",\\"closuresRevision/.exec(html)![1];
  const point = (id: string, floorId: string, at: [number, number], name: string, more = {}) => ({ id, floorId, point: at, link: null, name: { en: `DEMO ${name}`, ar: `تجريبي ${name}` }, qr: false, active: true, ...more });
  const { publicBaseUrl = BASE, adsOnPhones = false, ads = [] } = patch;
  const draft = { settings: { idleSeconds: 120, defaultLanguage: 'en', adsEnabled: false, adsOnPhones, publicBaseUrl, timeZone: 'Africa/Cairo', offersLabel: { en: 'Offers', ar: 'العروض' } }, retiredPointIds: [], places: [], roomTags: {}, offers: [], ads,
    points: [point('demoscreen', 'GF', spot('GF', 0), 'Screen', { screenId: 'demo' }), point('demoqr2a', 'GF', spot('GF', 3), 'Sticker hall', { qr: true }), point('demoqr3b', '01', spot('01', 1), 'Sticker first floor', { qr: true })] };
  const answer = await page.request.post('/api/admin/venue', { data: { action: 'publish', draft, revision }, headers: { Authorization: AUTH, 'X-CMS-Editor': '1', Origin: SCREEN } });
  expect(answer.status(), await answer.text()).toBe(200);
}
async function routeOnScreen(page: Page, destination: string, via?: string) {
  await page.goto('/?screen=demo'); await ready(page); await openPlanning(page); await page.getByTestId('destination-select').selectOption(destination);
  if (via) await page.getByTestId(`transition-choice-${via}`).click();
}
async function walk(page: Page): Promise<string[]> {
  const seen: string[] = [];
  for (let step = 0; step < 60; step += 1) {
    await expect(page.getByTestId('phone-step')).toHaveAttribute('data-step', String(step), { timeout: 30_000 }); seen.push(await page.getByTestId('phone-step-text').innerText());
    if (!await page.getByTestId('phone-next').count()) break;
    await page.getByTestId('phone-next').click();
  }
  return seen;
}

test('a route between floors moves to a phone and matches the screen step for step', async ({ page, browser }) => {
  await publish(page); await page.setViewportSize({ width: 1920, height: 1080 }); await routeOnScreen(page, 'B03-01-F-31', 'elevator');
  const code = page.getByTestId('qr-code'); await expect(code).toBeVisible({ timeout: 30_000 }); expect((await code.boundingBox())!.width).toBeGreaterThan(200); await page.waitForTimeout(800); await shot(page, 'screen-handoff');
  await page.getByTestId('route-all-steps').click(); // the written list is closed at first (D164)
  const steps = (await page.getByTestId('route-steps').locator('li').allInnerTexts()).map(text => text.split('\n')[0]); /* the arrival note is a second line, under the step */ const address = (await code.getAttribute('data-qr'))!; expect(address.startsWith(`${BASE}/r?`)).toBe(true); await page.close();
  const context = await newPhone(browser); const phone = await context.newPage(); const errors: string[] = []; phone.on('pageerror', error => errors.push(error.message));
  await phone.goto(address.replace(BASE, PHONE)); await ready(phone); expect(await walk(phone)).toEqual(steps); await phone.waitForTimeout(800); await shot(phone, 'phone-arrived');
  expect(await phone.evaluate(() => localStorage.getItem('wayfinding.route.v1'))).toBeNull(); expect(errors).toEqual([]); await context.close();
});

test('a second sticker offers to go on to the same place, in the language of the phone', async ({ browser }) => {
  const context = await newPhone(browser, 'ar-EG'); const first = await context.newPage(); await first.goto(`${PHONE}/r?f=B03-GF-G-01&t=B03-01-F-31&v=elevator&l=ar`); await expect(first.getByTestId('phone-next')).toBeVisible({ timeout: 30_000 });
  await first.getByTestId('phone-next').click(); const text = await first.getByTestId('phone-step-text').innerText();
  const second = await context.newPage(); await second.goto(`${PHONE}/q/demoqr3b`); await expect(second.locator('.wayfinding-app')).toHaveAttribute('dir', 'rtl'); await expect(second.getByTestId('phone-start')).toContainText('أنت هنا'); await ready(second); await second.waitForTimeout(800); await shot(second, 'phone-continue');
  await second.getByTestId('phone-resume-go').click(); await expect(second.getByTestId('phone-step')).toBeVisible({ timeout: 30_000 });
  // The first page has been left alone meanwhile, and nothing on it moved.
  await expect(first.getByTestId('phone-step-text')).toHaveText(text);
  await second.getByTestId('phone-end').click(); await expect(second.getByTestId('phone-home')).toBeVisible(); await second.reload(); await expect(second.getByTestId('phone-where')).toBeVisible(); await expect(second.getByTestId('phone-resume')).toHaveCount(0); await context.close();
});

test('old and altered addresses open the map with a notice', async ({ browser }) => {
  const context = await newPhone(browser); const page = await context.newPage();
  for (const path of ['/q/retired-one', '/q/..%2f..%2fadmin', '/q/demoscreen', '/r', '/r?f=%3Cscript%3E&t=../../x&v=y&l=zz&floor=99', '/r?f=B03-GF-G-01&t=B03-GF-G-01']) {
    const answer = await page.goto(PHONE + path); expect(answer!.status(), path).toBe(200); await expect(page.getByTestId('phone-notice'), path).toBeVisible({ timeout: 20_000 });
  }
  await context.close();
});

test('Low reach shows the code in its strip; without a public address there is none', async ({ page }) => {
  await publish(page); await page.setViewportSize({ width: 1080, height: 1920 }); await page.goto('/?screen=demo'); await ready(page); await page.getByTestId('low-reach-toggle').click();
  await page.locator('#lr-room-search').fill('G-24'); await page.locator('[data-room-id="B03-GF-G-24"]').click(); await page.locator('.lr-dock .rp-go').click();
  await expect(page.locator('.lr-strip').getByTestId('qr-code')).toBeVisible({ timeout: 30_000 }); await expect(page.getByTestId('handoff')).toHaveCount(1); await page.getByTestId('handoff').scrollIntoViewIfNeeded(); await page.waitForTimeout(800); await shot(page, 'low-reach-handoff');
  await page.evaluate(() => sessionStorage.clear()); await publish(page, { publicBaseUrl: null }); await routeOnScreen(page, 'B03-GF-G-24'); await expect(page.getByTestId('route-steps').locator('li').first()).toBeAttached({ timeout: 30_000 }); await page.waitForTimeout(1000); await expect(page.getByTestId('handoff')).toHaveCount(0);
});

test('staff get the code of a published point, as a file and as one sheet of A4 or A6', async ({ page }) => {
  await publish(page); await page.goto('/admin'); await page.goto('/cms?tab=points'); await page.getByTestId('points-list').getByRole('button', { name: /Sticker hall/ }).click();
  await expect(page.getByTestId('point-code').getByTestId('qr-code')).toHaveAttribute('data-qr', `${BASE}/q/demoqr2a`); await page.getByTestId('point-code').scrollIntoViewIfNeeded(); await shot(page, 'cms-code');
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByTestId('point-code-svg').click()]); expect(file.suggestedFilename()).toBe('qr-demoqr2a.svg'); expect(readFileSync((await file.path())!, 'utf8')).toContain(`${BASE}/q/demoqr2a`);
  await page.getByTestId('point-name-en').fill('DEMO other name'); await expect(page.getByTestId('point-code-blocked')).toHaveAttribute('data-block', 'unpublished-edit');
  page.on('dialog', dialog => void dialog.accept());
  for (const size of ['a4', 'a6']) {
    await page.goto(`/cms/print?point=demoqr2a&size=${size}`); await expect(page.getByTestId('print-sheet')).toContainText('أنت هنا'); await page.getByTestId('print-sheet').screenshot(shots ? { path: `${shots}/print-${size}.png` } : {});
    const pdf = (await page.pdf({ preferCSSPageSize: true })).toString('latin1'); expect(pdf.match(/\/Type \/Page\b/g), size).toHaveLength(1);
  }
  await page.goto('/cms/print?point=demoscreen'); await expect(page.getByTestId('print-blocked')).toBeVisible();
  await publish(page, { publicBaseUrl: null }); await page.goto('/cms/print?point=demoqr2a'); await expect(page.getByTestId('print-blocked')).toBeVisible();
  expect((await (await page.context().browser()!.newContext()).request.get(`${SCREEN}/cms/print?point=demoqr2a`, { maxRedirects: 0 })).status()).toBeGreaterThanOrEqual(300);
});

test('a phone shows one small ad only when staff switched it on, and never beside a route', async ({ page, browser }) => {
  await page.goto('/admin'); const picture = Buffer.from(await page.evaluate(() => { const canvas = document.createElement('canvas'); canvas.width = 960; canvas.height = 540; const c = canvas.getContext('2d')!; c.fillStyle = '#0b356f'; c.fillRect(0, 0, 960, 540); c.fillStyle = '#fff'; c.font = '700 90px sans-serif'; c.fillText('DEMO AD', 260, 300); return canvas.toDataURL('image/png').split(',')[1]; }), 'base64');
  await page.goto('/cms?tab=ads'); await page.getByTestId('ads-tab').locator('.ads-upload input[type=file]').setInputFiles({ name: 'demo.png', mimeType: 'image/png', buffer: picture }); const image = page.getByTestId('ads-list').locator('li img').first(); await expect(image).toBeVisible({ timeout: 60_000 });
  const url = (await image.getAttribute('src'))!; page.on('dialog', dialog => void dialog.accept()); const ads = [{ id: 'demoad1', name: 'DEMO ad', kind: 'image', url, poster: null, durationSeconds: 10, active: true }];
  const context = await newPhone(browser); const phone = await context.newPage();
  await publish(page, { ads }); const asked: string[] = []; phone.on('request', request => { if (request.url().includes('/api/media/')) asked.push(request.url()); });
  await phone.goto(`${PHONE}/q/demoqr2a`); await ready(phone); await phone.waitForTimeout(800); expect(asked).toEqual([]);
  await publish(page, { ads, adsOnPhones: true }); await phone.reload(); await expect(phone.getByTestId('phone-ad')).toBeVisible({ timeout: 45_000 }); await phone.waitForTimeout(500); await shot(phone, 'phone-ad');
  await phone.goto(`${PHONE}/r?f=B03-GF-G-01&t=B03-GF-G-24&l=en`); await expect(phone.getByTestId('phone-step')).toBeVisible({ timeout: 30_000 }); await ready(phone); await expect(phone.getByTestId('phone-ad')).toHaveCount(0);
  await phone.getByTestId('phone-end').click(); await phone.getByRole('button', { name: 'Close advertisement' }).click(); await phone.reload(); await ready(phone); await phone.waitForTimeout(500); await expect(phone.getByTestId('phone-ad')).toHaveCount(0); await context.close();
});
