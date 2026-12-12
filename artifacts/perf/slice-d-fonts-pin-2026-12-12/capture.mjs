// Usage: node capture.mjs <before|after>. Records font requests + 1920x1080 screenshots (en, ar, route) from dev server on :3912.
import { chromium } from 'playwright';
import fs from 'node:fs';
const label = process.argv[2];
const dir = new URL('.', import.meta.url).pathname.replace(/^\/(\w:)/, '$1');
const browser = await chromium.launch();
const out = { label, url: 'http://127.0.0.1:3912/', languages: {} };
for (const lang of ['en', 'ar']) {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const fonts = [];
  page.on('response', async r => {
    const u = r.url(); const type = r.request().resourceType();
    if (type === 'font' || /\.(woff2?|ttf|otf)(\?|$)/.test(u)) { const b = await r.body().catch(() => Buffer.alloc(0)); fonts.push({ url: u, status: r.status(), bytes: b.length }); }
  });
  await page.goto(out.url, { waitUntil: 'networkidle' });
  if (lang === 'ar') { await page.getByTestId('language-toggle').click(); }
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${dir}screenshots/${label}-${lang}.png` });
  if (lang === 'en') {
    await page.getByRole('button', { name: /navigate/i }).first().click().catch(() => {});
    const dest = page.getByTestId('destination-select');
    const opts = await dest.locator('option').evaluateAll(o => o.map(x => x.value).filter(Boolean)).catch(() => []);
    if (opts.length) { await dest.selectOption(opts[Math.min(5, opts.length - 1)]); await page.waitForTimeout(3500); await page.screenshot({ path: `${dir}screenshots/${label}-en-route.png` }); }
  }
  out.languages[lang] = { fontRequests: fonts.length, fontBytes: fonts.reduce((s, f) => s + f.bytes, 0), fonts };
  await page.close();
}
await browser.close();
fs.writeFileSync(`${dir}fonts-network-${label}.json`, JSON.stringify(out, null, 1));
console.log(label, Object.fromEntries(Object.entries(out.languages).map(([k, v]) => [k, [v.fontRequests, v.fontBytes]])));
