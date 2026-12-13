// CMS smoke: the room block preview renders a WebGL canvas (screenshot). Needs a server started with WAYFINDING_ADMIN_USER/PASSWORD test values in env.
import { chromium } from 'playwright';
const auth = 'Basic ' + Buffer.from(`${process.env.WAYFINDING_ADMIN_USER}:${process.env.WAYFINDING_ADMIN_PASSWORD}`).toString('base64');
const b = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 }, extraHTTPHeaders: { Authorization: auth } });
const p = await ctx.newPage(); p.setDefaultTimeout(90000);
const errs = []; p.on('pageerror', e => errs.push(String(e))); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
const chunks = []; p.on('response', r => { if (r.url().endsWith('.js')) chunks.push(r.url().split('/').pop()); });
await p.goto('http://127.0.0.1:3926/cms');
await p.getByText('G-05').first().waitFor(); await p.locator('li, tr, article, div').filter({ hasText: 'G-05' }).getByRole('button', { name: 'Edit' }).last().click();
await p.locator('.cms-block-preview canvas').waitFor();
await p.waitForTimeout(2500);
const info = await p.locator('.cms-block-preview').evaluate(el => { const c = el.querySelector('canvas'); const g = document.createElement('canvas'); return { w: c.width, h: c.height, fallback: !!el.querySelector('.cms-block-fallback') }; });
await p.locator('.cms-block-preview').screenshot({ path: 'cms-preview.png' });
console.log(JSON.stringify({ ...info, errors: errs, jsChunks: chunks.length }));
await b.close();
