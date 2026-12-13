import { open, startRoute, openPanel, shot, sleep } from './lib.mjs';
const s = await open({});
await shot(s.page, 'smoke-closed');
await openPanel(s.page); await sleep(300); await shot(s.page, 'smoke-open');
console.log('errors', s.errors);
await s.close();
