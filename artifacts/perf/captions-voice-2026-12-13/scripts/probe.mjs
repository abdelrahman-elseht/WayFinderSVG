import { open } from './lib.mjs';
const s = await open({ out: 'E:/tmp/waysvg/probe', name: 'probe' });
await s.page.locator('.mode-tabs button').nth(1).click();
console.log(await s.page.$$eval('#destination-room option', os => os.filter(o => /LIBRARY/i.test(o.textContent)).map(o => o.value + ' | ' + o.textContent)));
await s.close();
