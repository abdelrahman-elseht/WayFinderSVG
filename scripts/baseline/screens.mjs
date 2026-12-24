// Baseline pictures of each floor on the kiosk, wide and phone sizes (U001). NOT RUN YET: the computer the baseline was made on had no browser.
// Before using it: npm ci, npx playwright install chromium, npm run build, npm start (port 3000).
// Usage: node scripts/baseline/screens.mjs <output folder> [port]
// Writes <size>-<floor>.png. Run it twice into two folders: the pictures should be identical.
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const [out, port = '3000'] = process.argv.slice(2);
if (!out) { console.error('Usage: node scripts/baseline/screens.mjs <output folder> [port]'); process.exit(1); }
mkdirSync(out, { recursive: true });
// A big screen is a page opened on localhost; a phone is the same server under another name (apps/web/lib/page-role.ts).
const SIZES = {
  kiosk: { viewport: { width: 1080, height: 1920 }, host: 'localhost' },
  wide: { viewport: { width: 1920, height: 1080 }, host: 'localhost' },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, host: 'wayfinder.test' },
};
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--host-resolver-rules=MAP wayfinder.test 127.0.0.1'] });
try {
  for (const [size, { host, ...options }] of Object.entries(SIZES)) {
    for (const floor of ['GF', '01', '02']) {
      const context = await browser.newContext({ ...options, reducedMotion: 'reduce', locale: 'en-GB', timezoneId: 'Africa/Cairo' });
      const page = await context.newPage();
      await page.goto(`http://${host}:${port}/?floor=${floor}`);
      await page.locator('[data-testid="floor-map"][data-drawing-ready="true"]').waitFor({ timeout: 120_000 });
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(5000); // decorations are added when the page is idle
      await page.screenshot({ path: path.join(out, `${size}-${floor}.png`), animations: 'disabled' });
      await context.close();
      console.log(`${size}-${floor}.png`);
    }
  }
} finally { await browser.close(); }
