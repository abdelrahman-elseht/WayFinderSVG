import { open, sleep } from './lib.mjs';
import { execFileSync } from 'node:child_process';
const { page, context, close } = await open();
await sleep(1500);
await page.screenshot({ path: 'E:/tmp/waysvg/cal-page.png' });
execFileSync('ffmpeg', ['-y', '-f', 'gdigrab', '-framerate', '1', '-draw_mouse', '0', '-i', 'desktop', '-frames:v', '1', 'E:/tmp/waysvg/cal-desktop.png'], { stdio: 'ignore' });
console.log(await page.evaluate(() => ({ sx: screenX, sy: screenY, ow: outerWidth, oh: outerHeight, iw: innerWidth, ih: innerHeight })));
await close();
