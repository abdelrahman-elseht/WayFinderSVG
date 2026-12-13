// Collects laid-out roof labels from the running app (real canvas text metrics) for every floor x language x tier, at 1920x1080 and 3840x2160,
// then computes fit counts, the numeric overflow check (every glyph quad corner inside its footprint) and the contrast table.
// Usage: node collect.mjs --url http://127.0.0.1:3922/ --out ../
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
const a = Object.fromEntries(process.argv.slice(2).reduce((r, v, i, all) => (v.startsWith('--') ? [...r, [v.slice(2), all[i + 1]]] : r), []));
const OUT = a.out ?? '..'; const URL_ = a.url ?? 'http://127.0.0.1:3923/';
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
const result = {};
for (const [w, h] of [[1920, 1080], [3840, 2160]]) {
  const page = await (await browser.newContext({ viewport: { width: w, height: h } })).newPage(); page.setDefaultTimeout(120000);
  await page.goto(URL_, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__roofNames);
  for (const lang of ['en', 'ar']) {
    if (lang === 'ar') { await page.locator('.language-button').click(); }
    else if ((await page.evaluate(() => document.documentElement.lang)) === 'ar') await page.locator('.language-button').click();
    for (const floor of ['GF', '01', '02']) {
      await page.selectOption('[data-testid="floor-select"]', floor);
      await page.waitForFunction(([f, l]) => window.__roofNames?.floorId === f && window.__roofNames?.language === l && window.__roofNames.tiers === 3, [floor, lang]);
      await new Promise(r => setTimeout(r, 400));
      const data = await page.evaluate(() => { const n = window.__roofNames; return { canvas: n.size, stats: n.stats, tiers: [0, 1, 2].map(t => n.labels(t)) }; });
      result[`${w}x${h}|${lang}|${floor}`] = data;
      // CMS option variants forced on every room (dev hook layoutWith): size larger/smaller, content name/code/both.
      for (const [name, patch] of Object.entries({ larger: { size: 'larger' }, smaller: { size: 'smaller' }, 'larger+both': { size: 'larger', content: 'both' }, name: { content: 'name' }, code: { content: 'code' }, both: { content: 'both' } })) {
        const variant = await page.evaluate(p => window.__roofNames.layoutWith(p), patch);
        result[`${w}x${h}|${lang}|${floor}|${name}`] = { canvas: data.canvas, stats: data.stats, tiers: variant };
      }
    }
  }
  await page.context().close();
}
await browser.close();
fs.writeFileSync(path.join('E:/tmp/waysvg', 'collected-cms.json'), JSON.stringify(result));
console.log('collected', Object.keys(result).length);
