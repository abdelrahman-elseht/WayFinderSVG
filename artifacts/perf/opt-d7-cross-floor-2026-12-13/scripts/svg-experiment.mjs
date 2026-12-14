// Does a retained preloaded <img> make a later <svg><image href> of the same SVG free (with and without the cache disabled)? node svg-experiment.mjs <url> <cacheDisabled 0|1>
import { chromium } from 'playwright';
const url = process.argv[2]; const disable = process.argv[3] === '1';
const browser = await chromium.launch({ channel: 'chrome', headless: false, ignoreDefaultArgs: ['--enable-unsafe-swiftshader'], args: ['--use-angle=d3d11'] });
const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
const page = await ctx.newPage(); const cdp = await ctx.newCDPSession(page);
await cdp.send('Network.setCacheDisabled', { cacheDisabled: disable });
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 3 });
await page.goto(url, { waitUntil: 'load' });
await page.waitForSelector('[data-testid="floor-map"][data-drawing-ready="true"] canvas', { timeout: 120000 });
await page.waitForTimeout(3000);
const asset = await page.evaluate(() => new URL('/maps/B03/GF/master.svg', location.href).href);
const out = await page.evaluate(async asset => {
  const lt = []; new PerformanceObserver(l => l.getEntries().forEach(e => lt.push(Math.round(e.duration)))).observe({ type: 'longtask' });
  const t0 = performance.now(); const im = new Image(); im.src = asset; await new Promise(r => { im.onload = r; im.onerror = r; }); const preload = Math.round(performance.now() - t0);
  await new Promise(r => setTimeout(r, 800)); const ltPre = lt.splice(0);
  window.__keep = im;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('viewBox', '0 0 300 200'); svg.style.cssText = 'position:fixed;left:0;top:0;width:300px;height:200px';
  const image = document.createElementNS('http://www.w3.org/2000/svg', 'image'); image.setAttribute('width', '2000'); image.setAttribute('height', '1000');
  const t1 = performance.now(); const done = new Promise(r => { image.addEventListener('load', r); image.addEventListener('error', r); });
  image.setAttribute('href', asset); svg.appendChild(image); document.body.appendChild(svg); await done; const second = Math.round(performance.now() - t1);
  await new Promise(r => setTimeout(r, 800));
  return { preloadMs: preload, longtasksDuringPreload: ltPre, secondMs: second, longtasksSecond: lt.splice(0) };
}, asset);
console.log(JSON.stringify(out));
await browser.close();
