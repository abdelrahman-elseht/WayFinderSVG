// A shop logo from a big PNG to the stored file, the room card's Pause / Continue / Rewind, and Pause / Play of a route, in a real browser.
// It uploads to the media store, so it needs its own `next dev` server (the playback test hook) on throw-away stores that hold the demo data: set WAYFINDING_VENUE_STORE and
// WAYFINDING_MEDIA_STORE to a new folder, run `npm run demo:seed`, then start the server with the same two and WAYFINDING_ADMIN_USER / WAYFINDING_ADMIN_PASSWORD. QA_ADMIN=user:password and QA_PORT (default 3000) for this file. QA_SHOTS=<folder> keeps screenshots.
import { expect, test, type Page } from '@playwright/test';

const [username, password] = (process.env.QA_ADMIN ?? '').split(':'); const port = process.env.QA_PORT ?? '3000'; const shots = process.env.QA_SHOTS;
test.skip(!username || !password, 'needs QA_ADMIN and a dev server with throw-away stores');
test.use({ httpCredentials: { username, password }, baseURL: `http://localhost:${port}`, trace: 'off', viewport: { width: 1920, height: 1080 } }); test.describe.configure({ mode: 'serial', timeout: 90_000 });
const shot = async (page: Page, name: string) => { if (shots) await page.screenshot({ path: `${shots}/${name}.png` }); };
const ready = (page: Page) => expect(page.getByTestId('floor-map')).toHaveAttribute('data-drawing-ready', 'true', { timeout: 60_000 });
const BOOKS = 'B03-GF-G-24', COFFEE = 'B03-GF-G-47', CAFETERIA = 'B03-GF-G-18';
const openDirectory = async (page: Page) => {
  await page.locator('.directory-toggle').click();
  if (await page.getByTestId('room-directory').count() === 0) await page.getByRole('button', { name: 'Browse', exact: true }).click();
};
const choose = (page: Page, id: string) => page.getByTestId('room-directory').locator(`[data-room-id="${id}"]`).click();

/** Invented pictures on transparent pixels, about 2000 px (the repository is public: no real brand). */
function drawSample(kind: 'script' | 'colours' | 'photo') {
  const c = document.createElement('canvas'); c.width = 2000; c.height = 1400; const g = c.getContext('2d')!;
  let seed = 7; const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  if (kind === 'script') {
    g.translate(420, 0); g.transform(1, 0, -0.3, 1, 0, 0); g.strokeStyle = '#c4122f'; g.lineWidth = 110; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(120, 1050);
    g.bezierCurveTo(300, 100, 620, 80, 470, 700); g.bezierCurveTo(400, 1100, 330, 1150, 480, 760); g.bezierCurveTo(640, 400, 820, 520, 700, 900);
    g.bezierCurveTo(640, 1150, 860, 1120, 960, 820); g.bezierCurveTo(1100, 380, 1420, 420, 1260, 780); g.bezierCurveTo(1100, 1150, 960, 900, 1180, 760); g.bezierCurveTo(1350, 650, 1400, 1100, 1650, 850);
    g.stroke(); g.lineWidth = 60; g.beginPath(); g.moveTo(200, 1230); g.bezierCurveTo(700, 1080, 1100, 1370, 1600, 1150); g.stroke();
  } else if (kind === 'colours') {
    ['#0b356f', '#087864', '#e0662b', '#ffd166'].forEach((colour, i) => { g.fillStyle = colour; g.beginPath(); g.arc(350 + i * 420, 430, 260, 0, 7); g.fill(); });
    const fill = g.createLinearGradient(100, 700, 1900, 1100); fill.addColorStop(0, '#5b2a86'); fill.addColorStop(0.5, '#d6336c'); fill.addColorStop(1, '#12b886');
    g.fillStyle = fill; g.fillRect(100, 750, 1800, 360);
    g.fillStyle = '#222'; g.textAlign = 'center'; g.font = 'bold 150px sans-serif'; g.fillText('SAMPLE STORE', 1000, 1250); g.font = '70px sans-serif'; g.fillText('invented mark for tests only', 1000, 1350);
  } else {
    const sky = g.createLinearGradient(0, 100, 0, 1300); sky.addColorStop(0, '#2f6fb5'); sky.addColorStop(0.6, '#f2c48d'); sky.addColorStop(1, '#2d4a24');
    g.fillStyle = sky; g.fillRect(100, 100, 1800, 1200); g.globalCompositeOperation = 'source-atop';
    for (let i = 0; i < 250; i++) { g.fillStyle = `hsla(${random() * 360}, 50%, ${20 + random() * 60}%, 0.55)`; g.beginPath(); g.arc(random() * 2000, random() * 1400, 10 + random() * 130, 0, 7); g.fill(); }
    for (let y = 100; y < 1300; y += 10) for (let x = 100; x < 1900; x += 10) { g.fillStyle = `rgba(${random() < 0.5 ? '0,0,0' : '255,255,255'},${random() * 0.35})`; g.fillRect(x, y, 10, 10); }
  }
  return c.toDataURL('image/png').split(',')[1];
}

test('the CMS: three big PNG logos are stored under 5001 bytes at 192 px', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto('/admin'); await page.goto('/cms?tab=shops'); await page.getByTestId('shops-tab').waitFor(); // the first page after signing in is always /admin
  await page.getByTestId(`shop-block-${BOOKS}`).click(); const field = page.getByTestId('shop-logo'); const picture = field.locator('img');
  for (const kind of ['script', 'colours', 'photo'] as const) {
    const png = await page.evaluate(drawSample, kind); const old = await picture.getAttribute('src');
    await field.locator('input[type=file]').setInputFiles({ name: `${kind}.png`, mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
    await expect.poll(() => picture.getAttribute('src'), { timeout: 60_000 }).not.toBe(old); const url = (await picture.getAttribute('src'))!;
    expect(url, kind).toContain('/api/media/'); await shot(page, `1-logo-${kind}`);
    const stored = await page.evaluate(async ({ url, png }) => {
      const response = await fetch(url); const blob = await response.blob();
      const file = await createImageBitmap(blob); const original = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob());
      const canvas = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
      const onWhite = (source: CanvasImageSource, x: number, y: number, w: number, h: number) => { const g = canvas(192, 192).getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, 192, 192); g.drawImage(source, x, y, w, h); return g.getImageData(0, 0, 192, 192).data; };
      // The original fitted whole and centred, halved step by step like the uploader does, so the difference is the file's and not the scaler's.
      const scale = 192 / Math.max(original.width, original.height); const w = Math.round(original.width * scale), h = Math.round(original.height * scale);
      let source: ImageBitmap | HTMLCanvasElement = original;
      while (source.width > w * 2 || source.height > h * 2) { const next: HTMLCanvasElement = canvas(Math.max(w, Math.ceil(source.width / 2)), Math.max(h, Math.ceil(source.height / 2))); next.getContext('2d')!.drawImage(source, 0, 0, next.width, next.height); source = next; }
      const a = onWhite(source, Math.floor((192 - w) / 2), Math.floor((192 - h) / 2), w, h); const b = onWhite(file, 0, 0, file.width, file.height);
      let sum = 0, ink = 0; for (let i = 0; i < a.length; i++) if (i % 4 !== 3) { sum += Math.abs(a[i] - b[i]); ink += 255 - a[i]; }
      const channels = 192 * 192 * 3;
      return { status: response.status, type: response.headers.get('content-type'), bytes: blob.size, width: file.width, height: file.height, difference: sum / channels, ink: ink / channels };
    }, { url, png });
    console.log(kind, JSON.stringify(stored));
    expect(stored.status, kind).toBe(200); expect(stored.bytes, kind).toBeLessThan(5001); expect(stored.type, kind).toMatch(/^image\/(avif|webp)$/); expect([stored.width, stored.height], kind).toEqual([192, 192]);
    if (kind === 'script') {
      // 3 levels of 255 (about 1%) on the mean is under what the eye sees at card size, while a lost or shifted mark costs many times that (the ink check keeps it so).
      expect(stored.ink).toBeGreaterThan(9); expect(stored.difference).toBeLessThan(3);
    }
  }
});

type Spoken = { text: string; lang: string };
/** A speech engine that says nothing: it records what it is given, fires start and word boundaries by timer, and reports a cancelled utterance's end late. */
function fakeSpeech() {
  const spoken: Spoken[] = []; let timers: number[] = []; let current: Record<string, ((event?: unknown) => void) | undefined> | null = null;
  const clear = () => { timers.forEach(id => window.clearTimeout(id)); timers = []; };
  class Utterance { lang = ''; rate = 1; voice = null; onstart = undefined; onboundary = undefined; onend = undefined; onerror = undefined; constructor(public text: string) {} }
  const engine = {
    speaking: false, pending: false, paused: false, getVoices: () => [], addEventListener() {}, removeEventListener() {}, pause() {}, resume() {},
    speak(utterance: any) {
      clear(); current = utterance; spoken.push({ text: utterance.text, lang: utterance.lang });
      const words = [...String(utterance.text).matchAll(/\S+/g)];
      timers.push(window.setTimeout(() => utterance.onstart?.(), 20));
      words.forEach((word, i) => timers.push(window.setTimeout(() => utterance.onboundary?.({ name: 'word', charIndex: word.index }), 40 + i * 500)));
      timers.push(window.setTimeout(() => { current = null; utterance.onend?.(); }, 40 + words.length * 500));
    },
    cancel() { clear(); const ended = current; current = null; if (ended) window.setTimeout(() => ended.onend?.(), 150); },
  };
  Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: engine });
  Object.defineProperty(window, 'SpeechSynthesisUtterance', { configurable: true, value: Utterance });
  (window as unknown as { __spoken: Spoken[] }).__spoken = spoken;
}
const spokenList = (page: Page) => page.evaluate(() => (window as unknown as { __spoken: Spoken[] }).__spoken);
const lastSpoken = async (page: Page) => (await spokenList(page)).at(-1)?.text ?? '';

test('the card: Pause keeps the word, Continue speaks from it, Rewind goes a sentence back, Arabic labels and icon', async ({ page }) => {
  await page.addInitScript(fakeSpeech); await page.goto('/?screen=demo'); await ready(page); await openDirectory(page); await choose(page, BOOKS);
  const card = page.locator('.room-popup [data-testid="room-details"]'); const toggle = card.getByTestId('tts-toggle'); const current = card.locator('[data-testid="tts-word"][data-current]');
  await expect.poll(() => lastSpoken(page)).toContain('DEMO Book Shop'); const full = await lastSpoken(page);
  const later = full.indexOf('Not a real shop'); expect(later, 'the sample description is spoken').toBeGreaterThan(0);
  const offset = async () => await current.count() ? Number(await current.first().getAttribute('data-start')) : -1;
  await expect.poll(offset, { timeout: 30_000, intervals: [100] }).toBeGreaterThanOrEqual(later);

  await expect(toggle).toHaveAttribute('aria-label', 'Pause'); await toggle.click();
  await expect(card).toHaveAttribute('data-tts-state', 'paused'); const kept = await offset(); const count = (await spokenList(page)).length;
  await page.waitForTimeout(1200); // past the late end of the cancelled utterance
  await expect(card).toHaveAttribute('data-tts-state', 'paused'); expect(await offset()).toBe(kept); expect((await spokenList(page)).length).toBe(count); await shot(page, '2-paused');

  await expect(toggle).toHaveAttribute('aria-label', 'Continue'); await toggle.click();
  await expect.poll(async () => (await spokenList(page)).length).toBe(count + 1); expect(await lastSpoken(page)).toBe(full.slice(kept)); await expect(card).toHaveAttribute('data-tts-state', 'playing');

  await toggle.click(); await expect(card).toHaveAttribute('data-tts-state', 'paused'); const at = await offset();
  await card.getByTestId('tts-rewind').click();
  await expect.poll(async () => (await spokenList(page)).length).toBe(count + 2); const rewound = await lastSpoken(page); const from = full.length - rewound.length;
  expect(full.endsWith(rewound)).toBe(true); expect(from).toBeLessThan(at);
  if (from > 0) expect(full.slice(0, from), 'starts a sentence').toMatch(/[.!?؟۔…]["')\]»”’]*\s+$/);
  expect(full.slice(from, at), 'an earlier sentence, not the current one').toMatch(/[.!?؟۔…]["')\]»”’]*\s+/);
  await expect(card).toHaveAttribute('data-tts-state', 'playing');

  await toggle.click(); await expect(card).toHaveAttribute('data-tts-state', 'paused');
  await choose(page, COFFEE);
  await expect.poll(() => lastSpoken(page)).toMatch(/^DEMO Coffee\. /); await expect(card).toHaveAttribute('data-tts-state', 'playing');

  await page.getByTestId('language-toggle').click();
  await expect.poll(async () => (await spokenList(page)).at(-1)?.lang).toBe('ar');
  await expect(toggle).toHaveAttribute('aria-label', 'إيقاف مؤقت'); await expect(card.getByTestId('tts-rewind')).toHaveAttribute('aria-label', 'ترجيع');
  const icon = card.getByTestId('tts-rewind').locator('svg'); await expect(icon).toHaveClass(/lucide-rotate-ccw/); await expect(icon).toHaveCSS('transform', 'none');
  const mirrored = await icon.evaluate(svg => {
    for (let element: Element | null = svg; element; element = element.parentElement) {
      const style = getComputedStyle(element); const m = new DOMMatrixReadOnly(style.transform === 'none' ? undefined : style.transform);
      if (m.a < 0 || m.d < 0 || style.scale.split(' ').some(value => value.startsWith('-'))) return element.className.toString();
    }
    return null;
  });
  expect(mirrored).toBeNull();
  await toggle.click(); await expect(toggle).toHaveAttribute('aria-label', 'متابعة'); await shot(page, '3-arabic');
});

type Playback = { progress(): number; phase(): string; duration(): number };
test('the route: Pause on the route bar holds the progress, Continue goes on from there', async ({ page }) => {
  // The config asks for reduced motion, which completes a route at once.
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.addInitScript(fakeSpeech); await page.goto('/?screen=demo'); await ready(page); await openDirectory(page); await choose(page, CAFETERIA); // far enough to press Pause in time
  await page.locator('.directory-toggle').click(); // the route is started from the map with the side panel closed
  await expect(page.getByTestId('room-directory')).toBeHidden();
  await page.locator('.room-popup .rp-go').click();
  const progress = () => page.evaluate(() => (window as unknown as { __playback: Playback }).__playback.progress());
  const phase = () => page.evaluate(() => (window as unknown as { __playback: Playback }).__playback.phase());
  await expect.poll(phase, { timeout: 30_000 }).toBe('playing');
  await page.waitForFunction(() => (window as unknown as { __playback: Playback }).__playback.progress() > 0.1, null, { polling: 50 });
  const toggle = page.getByTestId('route-toggle'); await expect(toggle).toHaveAccessibleName('Pause route playback'); const width = (await toggle.boundingBox())!.width;
  await toggle.click({ timeout: 10_000 });
  await expect(toggle).toHaveAccessibleName('Continue route playback'); expect((await toggle.boundingBox())!.width, 'the bar does not shift').toBe(width);
  await expect.poll(phase).toBe('paused'); const kept = await progress(); expect(kept).toBeGreaterThan(0.1); expect(kept, 'paused before arriving').toBeLessThan(1);
  await page.waitForTimeout(2000); expect(await progress()).toBe(kept); expect(await phase()).toBe('paused'); await shot(page, '4-route-paused');
  // Every frame from the press on is recorded, so a drop to 0 cannot hide between two looks.
  await page.evaluate(() => {
    const store = window as unknown as { __playback: Playback; __samples: number[] }; store.__samples = [];
    const sample = () => { store.__samples.push(store.__playback.progress()); if (store.__samples.length < 600) requestAnimationFrame(sample); }; sample();
  });
  await toggle.click();
  await expect.poll(progress, { timeout: 30_000 }).toBeGreaterThan(kept);
  await page.waitForTimeout(500);
  const samples = await page.evaluate(() => (window as unknown as { __samples: number[] }).__samples);
  expect(Math.min(...samples)).toBeGreaterThanOrEqual(kept - 0.001);
  samples.forEach((value, i) => { if (i) expect(value).toBeGreaterThanOrEqual(samples[i - 1] - 0.001); });
});
