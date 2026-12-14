import { chromium } from 'playwright';
const browser = await chromium.launch({ channel: 'chrome', headless: false, args: [] });
const page = await (await browser.newContext()).newPage();
await page.goto('http://127.0.0.1:3945/', { waitUntil: 'load' });
console.log(await page.evaluate(async () => { try { const b = await (await fetch('/maps/B03/GF/master.svg')).blob(); const bm = await createImageBitmap(b); return `ok ${bm.width}x${bm.height}`; } catch (e) { return 'fail ' + e; } }));
await browser.close();
