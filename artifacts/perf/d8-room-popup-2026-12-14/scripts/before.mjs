import { open, selectRoom, shot, ROOMS, sleep } from './lib.mjs';
const { page, errors, close } = await open();
console.log(await page.evaluate(() => [innerWidth, innerHeight]));
for (const [k, code] of Object.entries(ROOMS)) { await selectRoom(page, code); await shot(page, `before-${k}`); await page.locator('[data-testid="room-details"] button[aria-label="Close"]').click(); await sleep(300); }
console.log(errors);
await close();
