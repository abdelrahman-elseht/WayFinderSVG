import { open } from './lib.mjs';
const { page, close } = await open();
console.log(await page.evaluate(() => ({ s: [screen.width, screen.height], dpr: devicePixelRatio, inner: [innerWidth, innerHeight], outer: [outerWidth, outerHeight], pos: [screenX, screenY] })));
await close();
