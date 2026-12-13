import { chromium } from 'playwright';
const b = await chromium.launch(); const p = await b.newPage();
await p.goto('http://127.0.0.1:3927/', { waitUntil: 'load' });
await p.getByRole('button', { name: 'Navigate' }).first().click();
console.log((await p.$$eval('#destination-room option', os => os.map(o => o.textContent).filter(t => /First Floor/.test(t)))).join('\n'));
await b.close();
