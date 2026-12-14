// Heap of the route worker via the DevTools protocol (raw websocket to the worker target; Playwright cannot attach to workers). node worker-memory.mjs <url>
import { chromium } from 'playwright';
const url = process.argv[2];
const browser = await chromium.launch({ channel: 'chrome', headless: false, ignoreDefaultArgs: ['--enable-unsafe-swiftshader'], args: ['--use-angle=d3d11', '--remote-debugging-port=9337'] });
const page = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
await page.goto(url, { waitUntil: 'load' });
await page.waitForSelector('[data-testid="floor-map"][data-drawing-ready="true"] canvas', { timeout: 120000 });
await page.waitForTimeout(5000);
async function heap(label) {
  const targets = await (await fetch('http://127.0.0.1:9337/json/list')).json();
  const worker = targets.find(t => t.type === 'worker' && /turbopack-worker/.test(t.url));
  if (!worker) { console.log(label, 'no worker target', targets.map(t => t.type + ' ' + t.url.slice(0, 60))); return; }
  const ws = new WebSocket(worker.webSocketDebuggerUrl);
  await new Promise(r => ws.addEventListener('open', r));
  const ask = (id, method) => new Promise(resolve => { const on = e => { const m = JSON.parse(e.data); if (m.id === id) { ws.removeEventListener('message', on); resolve(m.result); } }; ws.addEventListener('message', on); ws.send(JSON.stringify({ id, method })); });
  await ask(1, 'HeapProfiler.collectGarbage');
  const usage = await ask(2, 'Runtime.getHeapUsage');
  console.log(label, JSON.stringify({ usedMB: +(usage.usedSize / 1048576).toFixed(1), totalMB: +(usage.totalSize / 1048576).toFixed(1) }));
  ws.close();
}
await heap('after load (3 graphs + 3 smoothers)');
await page.getByRole('button', { name: 'Browse' }).first().click();
const search = page.locator('#room-search'); await search.click(); await search.pressSequentially('Audit', { delay: 60 });
await page.locator('[data-room-id]').first().click(); await page.waitForTimeout(2500);
await heap('after one same-floor job');
await page.goto(url, { waitUntil: 'load' }); await page.waitForSelector('[data-testid="floor-map"][data-drawing-ready="true"] canvas'); await page.waitForTimeout(4000);
await page.selectOption('[data-testid="floor-select"]', '01'); await page.waitForTimeout(2500);
await page.getByRole('button', { name: 'Browse' }).first().click(); await page.waitForTimeout(500);
await page.locator('[data-room-id^="B03-01-"]').nth(5).click(); await page.waitForTimeout(3000);
await heap('after one cross-floor job');
console.log(JSON.stringify(await page.evaluate(() => window.__routeWorkerStats)));
await browser.close();
