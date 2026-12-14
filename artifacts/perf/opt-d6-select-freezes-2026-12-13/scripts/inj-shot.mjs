import { chromium } from 'playwright';
const browser = await chromium.launch({ channel: 'chrome', headless: false, ignoreDefaultArgs: ['--enable-unsafe-swiftshader'], args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
await page.goto('http://127.0.0.1:3945/'); await page.waitForSelector('[data-drawing-ready="true"] canvas'); await page.waitForTimeout(2000);
await page.getByRole('button', { name: 'Browse' }).first().click(); await page.waitForTimeout(1000);
await page.evaluate(() => { const href = performance.getEntriesByType('resource').map(e => e.name).find(n => /master\.svg/.test(n)); console.log(href); const d = document.createElement('div'); d.style.cssText = 'position:fixed;left:0;top:0;width:278px;height:126px;overflow:hidden;z-index:99;background:#fff'; d.innerHTML = `<svg viewBox="1090 1225 220 100" style="width:100%;height:100%"><image href="${href}" x="650" y="500" width="3100" height="1550"/></svg>`; document.body.appendChild(d); window.__h = href; });
await page.waitForTimeout(1500); console.log(await page.evaluate(() => window.__h));
await page.screenshot({ path: 'E:/tmp/waysvg/inj.png', clip: { x: 0, y: 0, width: 400, height: 200 } });
await browser.close();
