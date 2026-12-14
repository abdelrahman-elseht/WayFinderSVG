import { chromium } from 'playwright';
const browser = await chromium.launch({ channel: 'chrome', headless: false, ignoreDefaultArgs: ['--enable-unsafe-swiftshader'], args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
await page.goto(process.argv[2]); await page.waitForSelector('[data-drawing-ready="true"] canvas');
const cross = process.argv[3] === 'cross';
if (cross) { await page.selectOption('[data-testid="floor-select"]', '01'); await page.waitForTimeout(3000); }
await page.getByRole('button', { name: 'Browse' }).first().click();
if (!cross) { const s = page.locator('#room-search'); await s.click(); await s.pressSequentially('Audit', { delay: 40 }); }
const t = cross ? page.locator('[data-room-id^="B03-01-"]').nth(5) : page.locator('[data-room-id]').first();
await t.waitFor();
console.log('item', JSON.stringify(await t.boundingBox()));
console.log(await page.evaluate(() => { let e=document.querySelector('[data-room-id]'); const out=[]; while(e){ if(e.scrollHeight>e.clientHeight+2) out.push(e.className+' '+e.scrollHeight+'/'+e.clientHeight+' '+JSON.stringify(e.getBoundingClientRect())); e=e.parentElement;} return out; }));
await t.click({ force: true }); await page.waitForTimeout(1500);
const go = page.getByRole('button', { name: 'Go here' });
console.log('go', await go.count(), JSON.stringify(await go.first().boundingBox()), await page.evaluate(()=>scrollY));
await page.screenshot({ path: 'E:/tmp/waysvg/probe-ui.png' });
await browser.close();
